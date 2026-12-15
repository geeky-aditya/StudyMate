export type NavSection = 'dashboard' | 'chat' | 'summaries' | 'quiz' | 'planner';

export interface UploadedDocument {
  docId: string;
  filename: string;
  sizeBytes: number;
  pageCount: number;
  wordCount: number;
  charCount: number;
  preview: string;
  uploadedAt: string;
}

export interface DocumentListItem {
  id: string;
  filename: string;
  sizeBytes: number;
  pageCount: number;
  wordCount: number;
  charCount: number;
  preview: string;
  uploadedAt: string;
}

export type SummaryFocus = 'comprehensive' | 'exam_cram' | 'key_concepts';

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

export type QuizDifficulty = 'foundational' | 'exam_level';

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
  difficulty: QuizDifficulty;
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

export interface McpToolInfo {
  name: string;
  description: string;
}

export interface AgentTraceStep {
  node: string;
  detail: string;
  toolName?: string;
  durationMs?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  selectedTool?: string;
  executedTools?: string[];
  routingReason?: string;
  trace?: AgentTraceStep[];
  summary?: StudySummary;
  quiz?: StudyQuiz;
  studyPlan?: StudyPlan;
  comparison?: DocumentComparison;
  followUpSuggestions?: string[];
  isError?: boolean;
}
