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

export interface StudyPlanSession {
  id: string;
  dayLabel: string;
  topic: string;
  durationMinutes: number;
  activities: string[];
  checkpointQuestion: string;
  checkpointAnswer: string;
}

export interface StudyPlan {
  title: string;
  goal: string;
  timeframeDays: number;
  totalHours: number;
  sessions: StudyPlanSession[];
}

export interface DocumentComparison {
  title: string;
  docAName: string;
  docBName: string;
  overview: string;
  sharedThemes: string[];
  keyDifferences: Array<{
    aspect: string;
    docAPoint: string;
    docBPoint: string;
  }>;
  studyRecommendation: string;
}

export interface NoteSearchResult {
  query: string;
  matches: Array<{
    chunkIndex: number;
    score: number;
    excerpt: string;
  }>;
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

export function searchNotesPassages(
  notesText: string,
  query: string,
  maxMatches = 4,
): NoteSearchResult {
  const normalized = notesText.trim();
  if (!normalized) {
    return { query, matches: [] };
  }

  // Split into ~700-char overlapping chunks on paragraph/sentence boundaries
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = '';
  for (const para of paragraphs) {
    if (buffer.length + para.length + 2 <= 750) {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    } else {
      if (buffer) chunks.push(buffer);
      if (para.length > 750) {
        for (let i = 0; i < para.length; i += 650) {
          chunks.push(para.slice(i, i + 750));
        }
        buffer = '';
      } else {
        buffer = para;
      }
    }
  }
  if (buffer) chunks.push(buffer);

  const stopWords = new Set([
    'what', 'when', 'where', 'which', 'who', 'why', 'how', 'the', 'and', 'for',
    'that', 'this', 'with', 'from', 'about', 'into', 'your', 'these', 'those',
    'explain', 'describe', 'tell', 'notes', 'summary', 'summarize', 'quiz',
    'please', 'could', 'would', 'should', 'can', 'are', 'was', 'were',
  ]);

  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));

  const scored = chunks.map((chunk, idx) => {
    const lower = chunk.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (lower.includes(token)) {
        const occurrences = lower.split(token).length - 1;
        score += 1 + Math.min(3, occurrences * 0.5);
      }
    }
    return { chunkIndex: idx + 1, score: Number(score.toFixed(2)), excerpt: chunk };
  });

  const ranked = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxMatches);

  if (ranked.length === 0) {
    return {
      query,
      matches: chunks.slice(0, Math.min(2, maxMatches)).map((excerpt, i) => ({
        chunkIndex: i + 1,
        score: 0.1,
        excerpt,
      })),
    };
  }

  return { query, matches: ranked };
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

export async function generateStudyPlanFromNotes(
  notesText: string,
  filename: string,
  options: { timeframeDays?: number; weakTopics?: string[] } = {},
): Promise<StudyPlan> {
  const timeframeDays = Math.min(14, Math.max(1, options.timeframeDays ?? 3));
  const weakTopics = (options.weakTopics ?? []).filter((t) => t.trim().length > 0);
  const sessionTarget = timeframeDays === 1 ? 4 : Math.min(7, Math.max(3, timeframeDays));

  const weakInstruction =
    weakTopics.length > 0
      ? `The student struggled with these topics and needs extra reinforcement on them first: ${weakTopics.join(', ')}.`
      : 'Sequence topics logically from foundational principles to synthesis and exam practice.';

  const systemInstruction = `You are an expert academic study coach. Create a realistic, actionable ${timeframeDays}-day study plan (${sessionTarget} focused study sessions) strictly grounded in the uploaded PDF notes. ${weakInstruction} Include concrete study activities (active recall, self-testing, concept mapping) and one self-check checkpoint question + concise answer per session.`;
  const userPrompt = `Filename: ${filename}\nTimeframe: ${timeframeDays} day(s)\nWeak Topics: ${weakTopics.length > 0 ? weakTopics.join(', ') : 'None specified'}\n\nNotes Content:\n"""\n${truncateNotesForContext(notesText)}\n"""\n\nGenerate a structured study plan.`;

  let parsed: StudyPlan;

  if (hasOpenAiKey()) {
    const raw = await callOpenAiChat({
      systemInstruction: `${systemInstruction} Return valid JSON matching: {"title": string, "goal": string, "timeframeDays": number, "totalHours": number, "sessions": [{"id": string, "dayLabel": string, "topic": string, "durationMinutes": number, "activities": [string], "checkpointQuestion": string, "checkpointAnswer": string}]}`,
      userPrompt,
      jsonMode: true,
    });
    parsed = parseJsonResponse<StudyPlan>(raw, 'study plan');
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
            goal: { type: Type.STRING },
            timeframeDays: { type: Type.INTEGER },
            totalHours: { type: Type.NUMBER },
            sessions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  dayLabel: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  durationMinutes: { type: Type.INTEGER },
                  activities: { type: Type.ARRAY, items: { type: Type.STRING } },
                  checkpointQuestion: { type: Type.STRING },
                  checkpointAnswer: { type: Type.STRING },
                },
                required: [
                  'id',
                  'dayLabel',
                  'topic',
                  'durationMinutes',
                  'activities',
                  'checkpointQuestion',
                  'checkpointAnswer',
                ],
              },
            },
          },
          required: ['title', 'goal', 'timeframeDays', 'totalHours', 'sessions'],
        },
      },
    });
    parsed = parseJsonResponse<StudyPlan>(response.text ?? '', 'study plan');
  }

  parsed.timeframeDays = timeframeDays;
  parsed.sessions = (parsed.sessions ?? []).map((s, idx) => ({
    ...s,
    id: s.id || `session-${idx + 1}`,
    durationMinutes: Math.max(15, Number(s.durationMinutes) || 35),
    activities: Array.isArray(s.activities) ? s.activities : [],
  }));
  if (!parsed.totalHours || parsed.totalHours <= 0) {
    const totalMins = parsed.sessions.reduce((sum, s) => sum + s.durationMinutes, 0);
    parsed.totalHours = Number((totalMins / 60).toFixed(1));
  }

  return parsed;
}

export async function compareTwoDocuments(
  docA: { filename: string; text: string },
  docB: { filename: string; text: string },
): Promise<DocumentComparison> {
  const systemInstruction =
    'You are a scholarly synthesis tutor. Compare the two uploaded PDF study documents accurately and concisely. Highlight shared themes, concrete differences across aspects/methods/definitions, and how a student should study them together. Stay strictly grounded in the text of both documents.';
  const userPrompt = `Document A (${docA.filename}):\n"""\n${truncateNotesForContext(docA.text, 30000)}\n"""\n\nDocument B (${docB.filename}):\n"""\n${truncateNotesForContext(docB.text, 30000)}\n"""\n\nCompare Document A and Document B.`;

  let parsed: DocumentComparison;

  if (hasOpenAiKey()) {
    const raw = await callOpenAiChat({
      systemInstruction: `${systemInstruction} Return valid JSON matching: {"title": string, "docAName": string, "docBName": string, "overview": string, "sharedThemes": [string], "keyDifferences": [{"aspect": string, "docAPoint": string, "docBPoint": string}], "studyRecommendation": string}`,
      userPrompt,
      jsonMode: true,
    });
    parsed = parseJsonResponse<DocumentComparison>(raw, 'document comparison');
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
            docAName: { type: Type.STRING },
            docBName: { type: Type.STRING },
            overview: { type: Type.STRING },
            sharedThemes: { type: Type.ARRAY, items: { type: Type.STRING } },
            keyDifferences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  aspect: { type: Type.STRING },
                  docAPoint: { type: Type.STRING },
                  docBPoint: { type: Type.STRING },
                },
                required: ['aspect', 'docAPoint', 'docBPoint'],
              },
            },
            studyRecommendation: { type: Type.STRING },
          },
          required: [
            'title',
            'docAName',
            'docBName',
            'overview',
            'sharedThemes',
            'keyDifferences',
            'studyRecommendation',
          ],
        },
      },
    });
    parsed = parseJsonResponse<DocumentComparison>(response.text ?? '', 'document comparison');
  }

  parsed.docAName = docA.filename;
  parsed.docBName = docB.filename;
  return parsed;
}

export async function answerFromNotes(
  notesText: string,
  filename: string,
  question: string,
  history: Array<{ role: string; content: string }> = [],
  retrievedContext?: string,
): Promise<string> {
  const systemInstruction =
    'You are StudyMate AI, a patient and precise academic tutor. Answer the student’s question primarily and faithfully using the uploaded PDF notes. Use clear headings, concise bullet points, and bold key terms where helpful. When relevant evidence excerpts are provided, anchor your explanation directly to them. If the notes do not contain enough information to fully answer part of the question, state clearly what is missing from the notes before offering brief general academic context.';

  const evidenceSection = retrievedContext
    ? `\nMost Relevant Note Excerpts Found by Search:\n"""\n${retrievedContext}\n"""\n`
    : '';

  if (hasOpenAiKey()) {
    return callOpenAiChat({
      systemInstruction,
      history,
      userPrompt: `Uploaded Notes (${filename}):\n"""\n${truncateNotesForContext(notesText)}\n"""${evidenceSection}\nStudent Question: ${question}`,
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
    evidenceSection,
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
