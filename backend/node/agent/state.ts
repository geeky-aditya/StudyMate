import type {
  DocumentComparison,
  StudyPlan,
  StudyQuiz,
  StudySummary,
} from '../tools/studyTools.js';

export type McpToolName =
  | 'read_pdf'
  | 'search_notes'
  | 'generate_summary'
  | 'generate_quiz'
  | 'generate_study_plan'
  | 'compare_documents'
  | 'answer_from_notes';

export interface DiscoveredMcpTool {
  name: string;
  description: string;
}

export interface AgentTraceStep {
  node: string;
  detail: string;
  toolName?: string;
  durationMs?: number;
}

export interface PlannedToolStep {
  toolName: McpToolName;
  reason: string;
  arguments: Record<string, unknown>;
}

export interface ExecutedToolStep {
  toolName: McpToolName;
  durationMs: number;
  output: Record<string, unknown>;
}

export interface StudyAgentState {
  userMessage: string;
  docId?: string;
  secondaryDocId?: string;
  availableDocsCount?: number;
  history: Array<{ role: string; content: string }>;
  preferredTool?: McpToolName;
  toolOptions?: {
    focus?: 'comprehensive' | 'exam_cram' | 'key_concepts';
    numQuestions?: number;
    difficulty?: 'foundational' | 'exam_level';
    timeframeDays?: number;
    weakTopics?: string[];
    secondaryDocId?: string;
  };
  discoveredTools: DiscoveredMcpTool[];
  plannedSteps: PlannedToolStep[];
  executedSteps: ExecutedToolStep[];
  selectedTool?: McpToolName;
  routingReason?: string;
  toolArguments: Record<string, unknown>;
  rawToolOutput?: Record<string, unknown>;
  finalReply: string;
  structuredSummary?: StudySummary;
  structuredQuiz?: StudyQuiz;
  structuredPlan?: StudyPlan;
  structuredComparison?: DocumentComparison;
  followUpSuggestions: string[];
  trace: AgentTraceStep[];
}
