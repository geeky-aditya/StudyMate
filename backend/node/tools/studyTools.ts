import { GoogleGenAI, Type } from '@google/genai';
import axios from 'axios';

const GEMINI_MODEL = 'gemini-4-hydrogen';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

function hasOpenAiKey(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

async function callOpenAiChat(options: {
  systemInstruction: string;
  userPrompt: string;
  jsonMode?: boolean;
  history?: Array<{ role: string; content: string }>;
}): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not configured.');
  }

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: options.systemInstruction },
  ];

  for (const turn of (options.history ?? []).slice(-6)) {
    messages.push({
      role: turn.role === 'user' ? 'user' : 'assistant',
      content: turn.content,
    });
  }

  messages.push({ role: 'user', content: options.userPrompt });

  try {
    const response = await axios.post<{
      choices?: Array<{ message?: { content?: string } }>;
    }>(
      'https://api.openai.com/v1/chat/completions',
      {
        model: OPENAI_MODEL,
        messages,
        ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 60000,
      },
    );

    const text = (response.data.choices?.[0]?.message?.content ?? '').trim();
    if (!text) {
      throw new Error('OpenAI returned an empty response.');
    }
    return text;
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const apiMsg =
        (err.response?.data as { error?: { message?: string } } | undefined)?.error
          ?.message || err.message;
      throw new Error(`OpenAI API error: ${apiMsg}`);
    }
    throw err;
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'No AI API key is configured. Set OPENAI_API_KEY or GEMINI_API_KEY in your environment variables.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function truncateNotesForContext(text: string, maxChars = 65000): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n\n[Note: Document truncated to fit context window.]`;
}

export interface StudySummary {
  title: string;
  overview: string;
  keyConcepts: Array<{
    term: string;
    explanation: string;
  }>;
  sections: Array<{
    heading: string;
    points: string[];
  }>;
  takeaways: string[];
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topicTag: string;
}

export interface StudyQuiz {
  title: string;
  difficulty: 'foundational' | 'exam_level';
  questions: QuizQuestion[];
}

export type SummaryFocus = 'comprehensive' | 'exam_cram' | 'key_concepts';

function parseJsonResponse<T>(raw: string, label: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error(`The AI model returned an empty ${label}.`);
  }
  return JSON.parse(cleaned) as T;
}

export async function generateSummaryFromNotes(
  notesText: string,
  filename: string,
  focus: SummaryFocus = 'comprehensive',
): Promise<StudySummary> {
  const focusDirective =
    focus === 'exam_cram'
      ? 'Prioritize high-yield formulas, definitions, distinctions, and likely exam topics.'
      : focus === 'key_concepts'
        ? 'Focus heavily on core terminology, mental models, and conceptual relationships.'
        : 'Provide a thorough, balanced breakdown covering every major section of the study notes.';

  const systemInstruction = `You are an expert academic tutor creating clear, structured study summaries strictly from the student's uploaded PDF notes. ${focusDirective} Keep explanations accessible, accurate, and grounded only in the provided text.`;
  const userPrompt = `Study Material Filename: ${filename}\n\nNotes Content:\n"""\n${truncateNotesForContext(notesText)}\n"""\n\nGenerate a structured, student-friendly study summary.`;

  if (hasOpenAiKey()) {
    const raw = await callOpenAiChat({
      systemInstruction: `${systemInstruction} Return valid JSON matching: {"title": string, "overview": string, "keyConcepts": [{"term": string, "explanation": string}], "sections": [{"heading": string, "points": string[]}], "takeaways": string[]}`,
      userPrompt,
      jsonMode: true,
    });
    return parseJsonResponse<StudySummary>(raw, 'summary');
  }

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Clear title for the summary.' },
          overview: {
            type: Type.STRING,
            description: 'Concise 2-4 sentence executive overview of the material.',
          },
          keyConcepts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                term: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: ['term', 'explanation'],
            },
          },
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                heading: { type: Type.STRING },
                points: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['heading', 'points'],
            },
          },
          takeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['title', 'overview', 'keyConcepts', 'sections', 'takeaways'],
      },
    },
  });

  return parseJsonResponse<StudySummary>(response.text ?? '', 'summary');
}

export async function generateQuizFromNotes(
  notesText: string,
  filename: string,
  numQuestions = 5,
  difficulty: 'foundational' | 'exam_level' = 'foundational',
): Promise<StudyQuiz> {
  const clampedCount = Math.min(10, Math.max(3, numQuestions));

  const difficultyInstruction =
    difficulty === 'exam_level'
      ? 'Write analytical, application-based, and conceptual discrimination questions suitable for a university exam.'
      : 'Write clear foundational comprehension and recall questions to help a student master the core material.';

  const systemInstruction = `You are an academic assessment designer. Generate exactly ${clampedCount} multiple-choice questions strictly grounded in the provided study notes. ${difficultyInstruction} Every question MUST have exactly 4 distinct options, a valid 0-based correctIndex (0, 1, 2, or 3), and a clear explanation referencing why the correct option is right and why distractors are wrong.`;
  const userPrompt = `Study Material Filename: ${filename}\nRequested Questions: ${clampedCount}\nDifficulty: ${difficulty}\n\nNotes Content:\n"""\n${truncateNotesForContext(notesText)}\n"""\n\nGenerate ${clampedCount} multiple-choice questions strictly based on these notes.`;

  let parsed: StudyQuiz;

  if (hasOpenAiKey()) {
    const raw = await callOpenAiChat({
      systemInstruction: `${systemInstruction} Return valid JSON matching: {"title": string, "difficulty": string, "questions": [{"id": string, "question": string, "options": [string, string, string, string], "correctIndex": number, "explanation": string, "topicTag": string}]}`,
      userPrompt,
      jsonMode: true,
    });
    parsed = parseJsonResponse<StudyQuiz>(raw, 'quiz');
  } else {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            difficulty: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                  topicTag: { type: Type.STRING },
                },
                required: ['id', 'question', 'options', 'correctIndex', 'explanation', 'topicTag'],
              },
            },
          },
          required: ['title', 'difficulty', 'questions'],
        },
      },
    });

    parsed = parseJsonResponse<StudyQuiz>(response.text ?? '', 'quiz');
  }

  parsed.difficulty = difficulty;
  parsed.questions = parsed.questions.slice(0, clampedCount).map((q, idx) => ({
    ...q,
    id: q.id || `q-${idx + 1}`,
    options: Array.isArray(q.options) ? q.options.slice(0, 4) : [],
    correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
  }));

  return parsed;
}

export async function answerFromNotes(
  notesText: string,
  filename: string,
  question: string,
  history: Array<{ role: string; content: string }> = [],
): Promise<string> {
  const systemInstruction =
    'You are StudyMate AI, a patient and precise academic tutor. Answer the student’s question primarily and faithfully using the uploaded PDF notes. Use clear headings, concise bullet points, and bold key terms where helpful. If the notes do not contain enough information to fully answer part of the question, state clearly what is missing from the notes before offering brief general academic context.';

  if (hasOpenAiKey()) {
    return callOpenAiChat({
      systemInstruction,
      history,
      userPrompt: `Uploaded Notes (${filename}):\n"""\n${truncateNotesForContext(notesText)}\n"""\n\nStudent Question: ${question}`,
    });
  }

  const ai = getAiClient();

  const recentHistory = history
    .slice(-6)
    .map((turn) => `${turn.role === 'user' ? 'Student' : 'StudyMate'}: ${turn.content}`)
    .join('\n\n');

  const prompt = [
    `Uploaded Notes (${filename}):`,
    '"""',
    truncateNotesForContext(notesText),
    '"""',
    recentHistory ? `\nRecent Conversation:\n${recentHistory}` : '',
    `\nStudent Question: ${question}`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction,
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('The AI model returned an empty answer.');
  }
  return text;
}
