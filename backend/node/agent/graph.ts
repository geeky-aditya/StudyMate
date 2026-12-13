import { createConnectedMcpSession } from '../mcp_server/server.js';
import {
  discoverToolsNode,
  executeMcpToolNode,
  routeIntentNode,
  synthesizeResponseNode,
} from './nodes.js';
import type { McpToolName, StudyAgentState } from './state.js';

export interface RunStudyAgentInput {
  message: string;
  docId?: string;
  history?: Array<{ role: string; content: string }>;
  preferredTool?: McpToolName;
  toolOptions?: StudyAgentState['toolOptions'];
}

export interface RunStudyAgentResult {
  reply: string;
  selectedTool: McpToolName;
  routingReason: string;
  discoveredTools: StudyAgentState['discoveredTools'];
  summary?: StudyAgentState['structuredSummary'];
  quiz?: StudyAgentState['structuredQuiz'];
  rawOutput?: Record<string, unknown>;
  trace: StudyAgentState['trace'];
}

/**
 * Executes the StudyMate AI state graph:
 * discover_mcp_tools -> route_intent -> execute_mcp_tool -> synthesize_response
 */
export async function runStudyAgent(
  input: RunStudyAgentInput,
): Promise<RunStudyAgentResult> {
  const { client, close } = await createConnectedMcpSession();

  try {
    let state: StudyAgentState = {
      userMessage: input.message,
      docId: input.docId,
      history: input.history ?? [],
      preferredTool: input.preferredTool,
      toolOptions: input.toolOptions,
      discoveredTools: [],
      toolArguments: {},
      finalReply: '',
      trace: [],
    };

    // Node 1: Discover available tools via MCP Client protocol
    state = await discoverToolsNode(state, client);

    // Node 2: Decide which MCP tool matches the user's request
    state = await routeIntentNode(state);

    // Node 3: Invoke the chosen MCP tool over the MCP transport
    state = await executeMcpToolNode(state, client);

    // Node 4: Process tool output into structured frontend response
    state = await synthesizeResponseNode(state);

    return {
      reply: state.finalReply,
      selectedTool: state.selectedTool ?? 'answer_from_notes',
      routingReason: state.routingReason ?? '',
      discoveredTools: state.discoveredTools,
      summary: state.structuredSummary,
      quiz: state.structuredQuiz,
      rawOutput: state.rawToolOutput,
      trace: state.trace,
    };
  } finally {
    await close();
  }
}
