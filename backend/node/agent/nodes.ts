import { GoogleGenAI, Type } from '@google/genai';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import axios from 'axios';
import type {
  AgentTraceStep,
  McpToolName,
  PlannedToolStep,
  StudyAgentState,
} from './state.js';

const ROUTER_MODEL = 'gemini-4-hydrogen';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

const VALID_TOOLS: McpToolName[] = [
  'read_pdf',
  'search_notes',
  'generate_summary',
  'generate_quiz',
  'generate_study_plan',
  'compare_documents',
  'answer_from_notes',
];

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

function appendTrace(
  state: StudyAgentState,
  step: AgentTraceStep,
  onTrace?: (step: AgentTraceStep) => void,
): AgentTraceStep[] {
  onTrace?.(step);
  return [...state.trace, step];
}

export async function discoverToolsNode(
  state: StudyAgentState,
  mcpClient: Client,
  onTrace?: (step: AgentTraceStep) => void,
): Promise<StudyAgentState> {
  const start = Date.now();
  const { tools } = await mcpClient.listTools();
  const discoveredTools = tools.map((tool) => ({
    name: tool.name,
    description: tool.description ?? '',
  }));

  return {
    ...state,
    discoveredTools,
    trace: appendTrace(
      state,
      {
        node: 'discover_mcp_tools',
        detail: `Discovered ${discoveredTools.length} MCP tools: ${discoveredTools.map((t) => t.name).join(', ')}`,
        durationMs: Date.now() - start,
      },
      onTrace,
    ),
  };
}

export async function routeIntentNode(
  state: StudyAgentState,
  onTrace?: (step: AgentTraceStep) => void,
): Promise<StudyAgentState> {
  const start = Date.now();

  if (state.preferredTool) {
    const toolArguments: Record<string, unknown> = { docId: state.docId };
    if (state.preferredTool === 'generate_summary') {
      toolArguments.focus = state.toolOptions?.focus ?? 'comprehensive';
    } else if (state.preferredTool === 'generate_quiz') {
      toolArguments.numQuestions = state.toolOptions?.numQuestions ?? 5;
      toolArguments.difficulty = state.toolOptions?.difficulty ?? 'foundational';
    } else if (state.preferredTool === 'generate_study_plan') {
      toolArguments.timeframeDays = state.toolOptions?.timeframeDays ?? 3;
      toolArguments.weakTopics = state.toolOptions?.weakTopics ?? [];
    } else if (state.preferredTool === 'compare_documents') {
      toolArguments.secondaryDocId =
        state.toolOptions?.secondaryDocId ?? state.secondaryDocId;
    } else if (state.preferredTool === 'answer_from_notes') {
      toolArguments.question = state.userMessage;
      toolArguments.history = state.history;
    } else if (state.preferredTool === 'search_notes') {
      toolArguments.query = state.userMessage;
    }

    const reason = `Direct workflow invoked "${state.preferredTool}".`;
    const plannedSteps: PlannedToolStep[] = [
      {
        toolName: state.preferredTool,
        reason,
        arguments: toolArguments,
      },
    ];

    return {
      ...state,
      selectedTool: state.preferredTool,
      routingReason: reason,
      plannedSteps,
      toolArguments,
      trace: appendTrace(
        state,
        {
          node: 'route_intent',
          toolName: state.preferredTool,
          detail: `Selected MCP tool "${state.preferredTool}" for structured request.`,
          durationMs: Date.now() - start,
        },
        onTrace,
      ),
    };
  }

  const toolsCatalog = state.discoveredTools
    .map((t) => `- ${t.name}: ${t.description}`)
    .join('\n');

  const multiDocNote =
    (state.availableDocsCount ?? 1) >= 2
      ? `The workspace currently has ${state.availableDocsCount} uploaded PDFs available for comparison if asked.`
      : 'Only 1 PDF is currently loaded, so avoid compare_documents unless comparing two files.';

  const systemInstruction = `You are the multi-step planner & router node of the StudyMate AI LangGraph agent.
Inspect the student's request and build an execution plan of 1 or 2 MCP tools from the discovered catalog.
Guidelines:
- For specific factual questions, definitions, or "explain X" requests: plan 2 steps: first "search_notes" (to extract verbatim citations), then "answer_from_notes".
- If the student asks for multiple outputs at once (e.g., "summarize and quiz me" or "make a study plan and quiz me"): chain the 2 requested tools in order!
- For summary/overview requests alone: ["generate_summary"].
- For quiz/practice question requests alone: ["generate_quiz"].
- For study schedule, revision roadmap, or cram plan requests: ["generate_study_plan"].
- For comparing two PDFs/documents: ["compare_documents"].
- Only use "read_pdf" if the student asks to inspect raw PDF text, page count, or file metadata.
${multiDocNote}`;

  const userPrompt = `Available MCP Tools:\n${toolsCatalog}\n\nStudent Request: "${state.userMessage}"`;

  interface RouterOutput {
    steps?: Array<{ toolName?: string; reason?: string }>;
    reasoning?: string;
    numQuestions?: number;
    quizDifficulty?: string;
    summaryFocus?: string;
    timeframeDays?: number;
  }

  let parsed: RouterOutput = {};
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
            content: `${systemInstruction}
Return valid JSON matching:
{"reasoning": string, "steps": [{"toolName": string, "reason": string}], "numQuestions": number, "quizDifficulty": "foundational"|"exam_level", "summaryFocus": "comprehensive"|"exam_cram"|"key_concepts", "timeframeDays": number}`,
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
      ) as RouterOutput;
    } catch {
      parsed = {};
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
            reasoning: { type: Type.STRING },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  toolName: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['toolName', 'reason'],
              },
            },
            numQuestions: { type: Type.INTEGER },
            quizDifficulty: { type: Type.STRING },
            summaryFocus: { type: Type.STRING },
            timeframeDays: { type: Type.INTEGER },
          },
          required: ['reasoning', 'steps'],
        },
      },
    });

    try {
      parsed = JSON.parse((response.text ?? '{}').trim()) as RouterOutput;
    } catch {
      parsed = {};
    }
  }

  const rawSteps = Array.isArray(parsed.steps) ? parsed.steps.slice(0, 2) : [];
  const validSteps = rawSteps.filter(
    (s): s is { toolName: McpToolName; reason?: string } =>
      Boolean(s.toolName && VALID_TOOLS.includes(s.toolName as McpToolName)),
  );

  const finalStepSpecs: Array<{ toolName: McpToolName; reason: string }> =
    validSteps.length > 0
      ? validSteps.map((s) => ({
          toolName: s.toolName,
          reason: s.reason || parsed.reasoning || `Run ${s.toolName}`,
        }))
      : [
          {
            toolName: 'search_notes',
            reason: 'Retrieve relevant passages from the uploaded PDF.',
          },
          {
            toolName: 'answer_from_notes',
            reason: 'Synthesize a grounded answer from the notes and retrieved evidence.',
          },
        ];

  const buildArgsForTool = (toolName: McpToolName): Record<string, unknown> => {
    const args: Record<string, unknown> = { docId: state.docId };
    if (toolName === 'search_notes') {
      args.query = state.userMessage;
      args.maxMatches = 4;
    } else if (toolName === 'answer_from_notes') {
      args.question = state.userMessage;
      args.history = state.history;
    } else if (toolName === 'generate_quiz') {
      args.numQuestions = parsed.numQuestions
        ? Math.min(10, Math.max(3, parsed.numQuestions))
        : 5;
      args.difficulty =
        parsed.quizDifficulty === 'exam_level' ? 'exam_level' : 'foundational';
    } else if (toolName === 'generate_summary') {
      args.focus =
        parsed.summaryFocus === 'exam_cram' ||
        parsed.summaryFocus === 'key_concepts'
          ? parsed.summaryFocus
          : 'comprehensive';
    } else if (toolName === 'generate_study_plan') {
      args.timeframeDays = parsed.timeframeDays
        ? Math.min(14, Math.max(1, parsed.timeframeDays))
        : 3;
      args.weakTopics = state.toolOptions?.weakTopics ?? [];
    } else if (toolName === 'compare_documents') {
      args.secondaryDocId = state.secondaryDocId;
    }
    return args;
  };

  const plannedSteps: PlannedToolStep[] = finalStepSpecs.map((spec) => ({
    toolName: spec.toolName,
    reason: spec.reason,
    arguments: buildArgsForTool(spec.toolName),
  }));

  const primaryStep = plannedSteps[plannedSteps.length - 1];
  const routingReason =
    parsed.reasoning ||
    plannedSteps.map((s) => s.toolName).join(' -> ');

  return {
    ...state,
    plannedSteps,
    selectedTool: primaryStep.toolName,
    routingReason,
    toolArguments: primaryStep.arguments,
    trace: appendTrace(
      state,
      {
        node: 'route_intent',
        toolName: plannedSteps.map((s) => s.toolName).join(' -> '),
        detail:
          plannedSteps.length > 1
            ? `Planned ${plannedSteps.length}-step chain: ${plannedSteps.map((s) => s.toolName).join(' -> ')} (${routingReason})`
            : `Selected "${primaryStep.toolName}" (${routingReason})`,
        durationMs: Date.now() - start,
      },
      onTrace,
    ),
  };
}

export async function executeMcpToolNode(
  state: StudyAgentState,
  mcpClient: Client,
  onTrace?: (step: AgentTraceStep) => void,
): Promise<StudyAgentState> {
  if (!state.plannedSteps || state.plannedSteps.length === 0) {
    throw new Error('No MCP tool steps were planned by the agent.');
  }

  let currentState = { ...state };
  let retrievedContext: string | undefined;
  const executedSteps = [...state.executedSteps];

  for (let i = 0; i < state.plannedSteps.length; i += 1) {
    const step = state.plannedSteps[i];
    const stepStart = Date.now();
    const callArgs = { ...step.arguments };

    if (step.toolName === 'answer_from_notes' && retrievedContext) {
      callArgs.retrievedContext = retrievedContext;
    }

    const result = await mcpClient.callTool({
      name: step.toolName,
      arguments: callArgs,
    });

    if (result.isError) {
      const errText = Array.isArray(result.content)
        ? result.content
            .filter((c) => c.type === 'text')
            .map((c) => ('text' in c ? c.text : ''))
            .join('\n')
        : 'MCP tool execution failed.';
      throw new Error(errText || `Tool ${step.toolName} returned an error.`);
    }

    const textBlock = Array.isArray(result.content)
      ? result.content.find((c) => c.type === 'text')
      : undefined;
    const rawString =
      textBlock && 'text' in textBlock ? String(textBlock.text) : '{}';
    const parsedOutput = JSON.parse(rawString) as Record<string, unknown>;
    const durationMs = Date.now() - stepStart;

    if (step.toolName === 'search_notes' && Array.isArray(parsedOutput.matches)) {
      const matches = parsedOutput.matches as Array<{
        chunkIndex?: number;
        excerpt?: string;
      }>;
      if (matches.length > 0) {
        retrievedContext = matches
          .map(
            (m) =>
              `[Excerpt #${m.chunkIndex ?? '?'}]\n${m.excerpt ?? ''}`,
          )
          .join('\n\n');
      }
    }

    executedSteps.push({
      toolName: step.toolName,
      durationMs,
      output: parsedOutput,
    });

    currentState = {
      ...currentState,
      executedSteps,
      rawToolOutput: parsedOutput,
      trace: appendTrace(
        currentState,
        {
          node: 'execute_mcp_tool',
          toolName: step.toolName,
          durationMs,
          detail:
            step.toolName === 'search_notes' && Array.isArray(parsedOutput.matches)
              ? `Executed "search_notes" (${parsedOutput.matches.length} relevant passages found).`
              : `Executed MCP tool "${step.toolName}" successfully.`,
        },
        onTrace,
      ),
    };
  }

  return currentState;
}

export async function synthesizeResponseNode(
  state: StudyAgentState,
  onTrace?: (step: AgentTraceStep) => void,
): Promise<StudyAgentState> {
  const start = Date.now();
  const replyParts: string[] = [];
  let structuredSummary = state.structuredSummary;
  let structuredQuiz = state.structuredQuiz;
  let structuredPlan = state.structuredPlan;
  let structuredComparison = state.structuredComparison;
  const executedTools = state.executedSteps.map((s) => s.toolName);

  for (const exec of state.executedSteps) {
    const output = exec.output;
    if (exec.toolName === 'answer_from_notes') {
      const ans = String(output.answer ?? '').trim();
      if (ans) replyParts.push(ans);
    } else if (exec.toolName === 'generate_summary') {
      const summary = output.summary as StudyAgentState['structuredSummary'];
      if (summary) {
        structuredSummary = summary;
        const conceptLines = summary.keyConcepts
          .slice(0, 6)
          .map((c) => `- **${c.term}**: ${c.explanation}`)
          .join('\n');
        const takeawayLines = summary.takeaways.map((t) => `- ${t}`).join('\n');
        replyParts.push(
          `### ${summary.title}\n\n${summary.overview}\n\n**Key Concepts**\n${conceptLines}\n\n**Key Takeaways**\n${takeawayLines}`,
        );
      }
    } else if (exec.toolName === 'generate_quiz') {
      const quiz = output.quiz as StudyAgentState['structuredQuiz'];
      if (quiz) {
        structuredQuiz = quiz;
        replyParts.push(
          `Generated a **${quiz.questions.length}-question ${quiz.difficulty === 'exam_level' ? 'Exam Level' : 'Foundational'} Quiz** titled **${quiz.title}** based on your uploaded notes. Open **Quiz Generator** to test yourself interactively.`,
        );
      }
    } else if (exec.toolName === 'generate_study_plan') {
      const plan = output.studyPlan as StudyAgentState['structuredPlan'];
      if (plan) {
        structuredPlan = plan;
        const sessionList = plan.sessions
          .map(
            (s) =>
              `- **${s.dayLabel} — ${s.topic}** (${s.durationMinutes} min): ${s.activities[0] ?? 'Focused review'}`,
          )
          .join('\n');
        replyParts.push(
          `### ${plan.title}\n\n${plan.goal} (**${plan.timeframeDays} days · ${plan.totalHours} hrs total**)\n\n${sessionList}`,
        );
      }
    } else if (exec.toolName === 'compare_documents') {
      const comp = output.comparison as StudyAgentState['structuredComparison'];
      if (comp) {
        structuredComparison = comp;
        const themes = comp.sharedThemes.map((t) => `- ${t}`).join('\n');
        replyParts.push(
          `### ${comp.title}\n\n${comp.overview}\n\n**Shared Themes (${comp.docAName} & ${comp.docBName})**\n${themes}\n\n**Study Strategy:** ${comp.studyRecommendation}`,
        );
      }
    } else if (exec.toolName === 'read_pdf') {
      replyParts.push(
        `Loaded **${output.filename}** (${output.pageCount} pages, ${output.wordCount} words).\n\n**Document Excerpt:**\n${String(output.excerpt ?? '').slice(0, 1200)}`,
      );
    } else if (
      exec.toolName === 'search_notes' &&
      state.executedSteps.length === 1
    ) {
      const matches = Array.isArray(output.matches)
        ? (output.matches as Array<{ chunkIndex?: number; excerpt?: string }>)
        : [];
      replyParts.push(
        matches.length > 0
          ? matches
              .map((m) => `**Passage #${m.chunkIndex ?? '?'}**\n${m.excerpt}`)
              .join('\n\n')
          : 'No exact matching passages were found.',
      );
    }
  }

  const finalReply = replyParts.join('\n\n---\n\n');

  const followUpSuggestions: string[] = [];
  if (!executedTools.includes('generate_quiz')) {
    followUpSuggestions.push('Generate a 5-question exam-level quiz on this');
  }
  if (!executedTools.includes('generate_study_plan')) {
    followUpSuggestions.push('Build a 3-day study plan from these notes');
  }
  if (!executedTools.includes('generate_summary')) {
    followUpSuggestions.push('Create an exam-cram summary of key concepts');
  }
  if ((state.availableDocsCount ?? 1) >= 2 && !executedTools.includes('compare_documents')) {
    followUpSuggestions.push('Compare this PDF with my other uploaded notes');
  }
  if (followUpSuggestions.length < 3) {
    followUpSuggestions.push('What are the hardest concepts students miss here?');
  }

  const primarySelected =
    executedTools[executedTools.length - 1] ?? state.selectedTool;

  return {
    ...state,
    selectedTool: primarySelected,
    finalReply,
    structuredSummary,
    structuredQuiz,
    structuredPlan,
    structuredComparison,
    followUpSuggestions: followUpSuggestions.slice(0, 3),
    trace: appendTrace(
      state,
      {
        node: 'synthesize_response',
        detail:
          executedTools.length > 1
            ? `Synthesized ${executedTools.length}-tool output (${executedTools.join(' + ')}).`
            : 'Formatted final structured response for frontend.',
        durationMs: Date.now() - start,
      },
      onTrace,
    ),
  };
}
