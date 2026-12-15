import { createConnectedMcpSession } from '../mcp_server/server.js';
import { documentStore } from '../tools/pdfReader.js';
import {
  discoverToolsNode,
  executeMcpToolNode,
  routeIntentNode,
  synthesizeResponseNode,
} from './nodes.js';
import type {
  AgentTraceStep,
  McpToolName,
  StudyAgentState,
} from './state.js';

export interface RunStudyAgentInput {
  message: string;
  docId?: string;
  secondaryDocId?: string;
  history?: Array<{ role: string; content: string }>;
  preferredTool?: McpToolName;
  toolOptions?: StudyAgentState['toolOptions'];
  onTrace?: (step: AgentTraceStep) => void;
}

export interface RunStudyAgentResult {
  reply: string;
  selectedTool: McpToolName;
  executedTools: McpToolName[];
  routingReason: string;
  discoveredTools: StudyAgentState['discoveredTools'];
  summary?: StudyAgentState['structuredSummary'];
  quiz?: StudyAgentState['structuredQuiz'];
  studyPlan?: StudyAgentState['structuredPlan'];
  comparison?: StudyAgentState['structuredComparison'];
  followUpSuggestions: string[];
  rawOutput?: Record<string, unknown>;
  trace: StudyAgentState['trace'];
}

/**
 * Executes the StudyMate AI state graph:
 * discover_mcp_tools -> route_intent -> execute_mcp_tool (1..N steps) -> synthesize_response
 */
export async function runStudyAgent(
  input: RunStudyAgentInput,
): Promise<RunStudyAgentResult> {
  const { client, close } = await createConnectedMcpSession();

  try {
    let state: StudyAgentState = {
      userMessage: input.message,
      docId: input.docId,
      secondaryDocId: input.secondaryDocId,
      availableDocsCount: documentStore.list().length,
      history: input.history ?? [],
      preferredTool: input.preferredTool,
      toolOptions: input.toolOptions,
      discoveredTools: [],
      plannedSteps: [],
      executedSteps: [],
      toolArguments: {},
      finalReply: '',
      followUpSuggestions: [],
      trace: [],
    };

    // Node 1: Discover available tools via MCP Client protocol
    state = await discoverToolsNode(state, client, input.onTrace);

    // Node 2: Plan 1-2 MCP tool steps matching the student's request
    state = await routeIntentNode(state, input.onTrace);

    // Node 3: Invoke the planned MCP tool(s) over the MCP transport
    state = await executeMcpToolNode(state, client, input.onTrace);

    // Node 4: Process tool output(s) into structured frontend response
    state = await synthesizeResponseNode(state, input.onTrace);

    return {
      reply: state.finalReply,
      selectedTool: state.selectedTool ?? 'answer_from_notes',
      executedTools: state.executedSteps.map((s) => s.toolName),
      routingReason: state.routingReason ?? '',
      discoveredTools: state.discoveredTools,
      summary: state.structuredSummary,
      quiz: state.structuredQuiz,
      studyPlan: state.structuredPlan,
      comparison: state.structuredComparison,
      followUpSuggestions: state.followUpSuggestions,
      rawOutput: state.rawToolOutput,
      trace: state.trace,
    };
  } finally {
    await close();
  }
}
