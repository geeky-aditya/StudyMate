import { GoogleGenAI, Type } from '@google/genai';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import axios from 'axios';
import type { McpToolName, StudyAgentState } from './state.js';

const ROUTER_MODEL = 'gemini-4-hydrogen';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

function getRouterAiClient(): GoogleGenAI {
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

export async function discoverToolsNode(
  state: StudyAgentState,
  mcpClient: Client,
): Promise<StudyAgentState> {
  const { tools } = await mcpClient.listTools();
  const discoveredTools = tools.map((tool) => ({
    name: tool.name,
    description: tool.description ?? '',
  }));

  return {
    ...state,
    discoveredTools,
    trace: [
      ...state.trace,
      {
        node: 'discover_mcp_tools',
        detail: `Discovered ${discoveredTools.length} MCP tools: ${discoveredTools.map((t) => t.name).join(', ')}`,
      },
    ],
  };
}

export async function routeIntentNode(
  state: StudyAgentState,
): Promise<StudyAgentState> {
  if (state.preferredTool) {
    const toolArguments: Record<string, unknown> = { docId: state.docId };
    if (state.preferredTool === 'generate_summary') {
      toolArguments.focus = state.toolOptions?.focus ?? 'comprehensive';
    } else if (state.preferredTool === 'generate_quiz') {
      toolArguments.numQuestions = state.toolOptions?.numQuestions ?? 5;
      toolArguments.difficulty = state.toolOptions?.difficulty ?? 'foundational';
    } else if (state.preferredTool === 'answer_from_notes') {
      toolArguments.question = state.userMessage;
      toolArguments.history = state.history;
    }

    return {
      ...state,
      selectedTool: state.preferredTool,
      routingReason: `Explicit workflow requested tool "${state.preferredTool}".`,
      toolArguments,
      trace: [
        ...state.trace,
        {
          node: 'route_intent',
          detail: `Selected MCP tool "${state.preferredTool}" for structured request.`,
        },
      ],
    };
  }

  const toolsCatalog = state.discoveredTools
    .map((t) => `- ${t.name}: ${t.description}`)
    .join('\n');

  const systemInstruction =
    'You are the routing node of a LangGraph study agent. Inspect the student request and choose the single best MCP tool from the available list: "read_pdf" (only if the user explicitly asks to inspect raw PDF text, page count, or file metadata), "generate_summary" (if the user asks for a summary, overview, study guide, or key takeaways), "generate_quiz" (if the user asks for practice questions, MCQs, or a quiz), or "answer_from_notes" (for any specific question, explanation, definition, or clarification about the notes).';
  const userPrompt = `Available MCP Tools:\n${toolsCatalog}\n\nStudent Request: "${state.userMessage}"`;

  const validNames: McpToolName[] = [
    'read_pdf',
    'generate_summary',
    'generate_quiz',
    'answer_from_notes',
  ];

  let selectedTool: McpToolName = 'answer_from_notes';
  let routingReason = 'Defaulted to answering from notes.';
  let parsed: {
    toolName?: string;
    reasoning?: string;
    numQuestions?: number;
    quizDifficulty?: string;
    summaryFocus?: string;
  } = {};

  const openAiKey = process.env.OPENAI_API_KEY?.trim();

  if (openAiKey) {
    const res = await axios.post<{
      choices?: Array<{ message?: { content?: string } }>;
    }>(
      'https://api.openai.com/v1/chat/completions',
      {
        model: OPENAI_MODEL,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `${systemInstruction} Return JSON: {"toolName": string, "reasoning": string, "numQuestions": number, "quizDifficulty": string, "summaryFocus": string}`,
          },
          { role: 'user', content: userPrompt },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      },
    );
    try {
      parsed = JSON.parse(
        (res.data.choices?.[0]?.message?.content ?? '{}').trim(),
      );
      if (parsed.toolName && validNames.includes(parsed.toolName as McpToolName)) {
        selectedTool = parsed.toolName as McpToolName;
      }
      if (parsed.reasoning) {
        routingReason = parsed.reasoning;
      }
    } catch {
      selectedTool = 'answer_from_notes';
    }
  } else {
    const ai = getRouterAiClient();
    const response = await ai.models.generateContent({
      model: ROUTER_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            toolName: {
              type: Type.STRING,
              description:
                'One of: read_pdf, generate_summary, generate_quiz, answer_from_notes',
            },
            reasoning: { type: Type.STRING },
            numQuestions: { type: Type.INTEGER },
            quizDifficulty: { type: Type.STRING },
            summaryFocus: { type: Type.STRING },
          },
          required: ['toolName', 'reasoning'],
        },
      },
    });

    try {
      parsed = JSON.parse((response.text ?? '{}').trim());
      if (parsed.toolName && validNames.includes(parsed.toolName as McpToolName)) {
        selectedTool = parsed.toolName as McpToolName;
      }
      if (parsed.reasoning) {
        routingReason = parsed.reasoning;
      }
    } catch {
      selectedTool = 'answer_from_notes';
    }
  }

  const toolArguments: Record<string, unknown> = {
    docId: state.docId,
  };

  if (selectedTool === 'answer_from_notes') {
    toolArguments.question = state.userMessage;
    toolArguments.history = state.history;
  } else if (selectedTool === 'generate_quiz') {
    toolArguments.numQuestions = parsed.numQuestions
      ? Math.min(10, Math.max(3, parsed.numQuestions))
      : 5;
    toolArguments.difficulty =
      parsed.quizDifficulty === 'exam_level' ? 'exam_level' : 'foundational';
  } else if (selectedTool === 'generate_summary') {
    toolArguments.focus =
      parsed.summaryFocus === 'exam_cram' || parsed.summaryFocus === 'key_concepts'
        ? parsed.summaryFocus
        : 'comprehensive';
  }

  return {
    ...state,
    selectedTool,
    routingReason,
    toolArguments,
    trace: [
      ...state.trace,
      {
        node: 'route_intent',
        detail: `Selected "${selectedTool}" (${routingReason})`,
      },
    ],
  };
}

export async function executeMcpToolNode(
  state: StudyAgentState,
  mcpClient: Client,
): Promise<StudyAgentState> {
  if (!state.selectedTool) {
    throw new Error('No MCP tool was selected by the agent.');
  }

  const result = await mcpClient.callTool({
    name: state.selectedTool,
    arguments: state.toolArguments,
  });

  if (result.isError) {
    const errText = Array.isArray(result.content)
      ? result.content
          .filter((c) => c.type === 'text')
          .map((c) => ('text' in c ? c.text : ''))
          .join('\n')
      : 'MCP tool execution failed.';
    throw new Error(errText || `Tool ${state.selectedTool} returned an error.`);
  }

  const textBlock = Array.isArray(result.content)
    ? result.content.find((c) => c.type === 'text')
    : undefined;
  const rawString =
    textBlock && 'text' in textBlock ? String(textBlock.text) : '{}';
  const parsedOutput = JSON.parse(rawString) as Record<string, unknown>;

  return {
    ...state,
    rawToolOutput: parsedOutput,
    trace: [
      ...state.trace,
      {
        node: 'execute_mcp_tool',
        detail: `Executed MCP tool "${state.selectedTool}" successfully.`,
      },
    ],
  };
}

export async function synthesizeResponseNode(
  state: StudyAgentState,
): Promise<StudyAgentState> {
  const output = state.rawToolOutput ?? {};
  let finalReply = '';
  let structuredSummary = state.structuredSummary;
  let structuredQuiz = state.structuredQuiz;

  if (state.selectedTool === 'answer_from_notes') {
    finalReply = String(output.answer ?? '');
  } else if (state.selectedTool === 'generate_summary') {
    const summary = output.summary as StudyAgentState['structuredSummary'];
    structuredSummary = summary;
    if (summary) {
      const conceptLines = summary.keyConcepts
        .slice(0, 6)
        .map((c) => `- **${c.term}**: ${c.explanation}`)
        .join('\n');
      const takeawayLines = summary.takeaways.map((t) => `- ${t}`).join('\n');
      finalReply = `### ${summary.title}\n\n${summary.overview}\n\n**Key Concepts**\n${conceptLines}\n\n**Key Takeaways**\n${takeawayLines}`;
    }
  } else if (state.selectedTool === 'generate_quiz') {
    const quiz = output.quiz as StudyAgentState['structuredQuiz'];
    structuredQuiz = quiz;
    if (quiz) {
      finalReply = `Generated a **${quiz.questions.length}-question ${quiz.difficulty === 'exam_level' ? 'Exam Level' : 'Foundational'} Quiz** titled **${quiz.title}** based on your uploaded notes. Open the **Quiz Generator** tab or review the questions below.`;
    }
  } else if (state.selectedTool === 'read_pdf') {
    finalReply = `Loaded **${output.filename}** (${output.pageCount} pages, ${output.wordCount} words).\n\n**Document Excerpt:**\n${String(output.excerpt ?? '').slice(0, 1200)}`;
  }

  return {
    ...state,
    finalReply,
    structuredSummary,
    structuredQuiz,
    trace: [
      ...state.trace,
      {
        node: 'synthesize_response',
        detail: 'Formatted final structured response for frontend.',
      },
    ],
  };
}
