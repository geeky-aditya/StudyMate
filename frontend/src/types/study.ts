export type NavSection = 'dashboard' | 'chat' | 'summaries' | 'quiz';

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

export interface AgentTraceStep {
  node: string;
  detail: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  selectedTool?: string;
  routingReason?: string;
  trace?: AgentTraceStep[];
  summary?: StudySummary;
  quiz?: StudyQuiz;
  isError?: boolean;
}
