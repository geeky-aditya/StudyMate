import type { StudyQuiz, StudySummary } from '../tools/studyTools.js';

export type McpToolName =
  | 'read_pdf'
  | 'generate_summary'
  | 'generate_quiz'
  | 'answer_from_notes';

export interface DiscoveredMcpTool {
  name: string;
  description: string;
}

export interface AgentTraceStep {
  node: string;
  detail: string;
}

export interface StudyAgentState {
  userMessage: string;
  docId?: string;
  history: Array<{ role: string; content: string }>;
  preferredTool?: McpToolName;
  toolOptions?: {
    focus?: 'comprehensive' | 'exam_cram' | 'key_concepts';
    numQuestions?: number;
    difficulty?: 'foundational' | 'exam_level';
  };
  discoveredTools: DiscoveredMcpTool[];
  selectedTool?: McpToolName;
  routingReason?: string;
  toolArguments: Record<string, unknown>;
  rawToolOutput?: Record<string, unknown>;
  finalReply: string;
  structuredSummary?: StudySummary;
  structuredQuiz?: StudyQuiz;
  trace: AgentTraceStep[];
}
