import axios from 'axios';
import type {
  AgentTraceStep,
  DocumentListItem,
  QuizDifficulty,
  StudyQuiz,
  StudySummary,
  SummaryFocus,
  UploadedDocument,
} from '../types/study';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 90000,
});

function extractErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string; detail?: string } | undefined;
    if (data?.error) return data.error;
    if (data?.detail) return data.detail;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export async function uploadPdfFile(file: File): Promise<UploadedDocument> {
  const formData = new FormData();
  formData.append('file', file);

  try {
    const response = await api.post<UploadedDocument>('/api/upload-pdf', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Failed to upload and extract PDF.'));
  }
}

export async function fetchDocuments(): Promise<DocumentListItem[]> {
  try {
    const response = await api.get<{ documents: DocumentListItem[] }>('/api/documents');
    return response.data.documents ?? [];
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Failed to fetch uploaded documents.'));
  }
}

export async function deleteDocument(docId: string): Promise<DocumentListItem[]> {
  try {
    const response = await api.delete<{ documents: DocumentListItem[] }>(
      `/api/documents/${encodeURIComponent(docId)}`,
    );
    return response.data.documents ?? [];
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Failed to remove document.'));
  }
}

export interface AgentChatResponse {
  docId: string;
  filename: string;
  reply: string;
  selectedTool: string;
  routingReason: string;
  summary?: StudySummary;
  quiz?: StudyQuiz;
  trace: AgentTraceStep[];
}

export async function sendAgentChatMessage(payload: {
  message: string;
  docId?: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<AgentChatResponse> {
  try {
    const response = await api.post<AgentChatResponse>('/api/agent/chat', payload);
    return response.data;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Unable to get a response from StudyMate AI.'));
  }
}

export interface SummaryApiResponse {
  docId: string;
  filename: string;
  focus: SummaryFocus;
  summary: StudySummary;
  selectedTool: string;
  trace: AgentTraceStep[];
}

export async function requestStudySummary(payload: {
  docId?: string;
  focus: SummaryFocus;
}): Promise<SummaryApiResponse> {
  try {
    const response = await api.post<SummaryApiResponse>('/api/summary', payload);
    return response.data;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Failed to generate study summary.'));
  }
}

export interface QuizApiResponse {
  docId: string;
  filename: string;
  quiz: StudyQuiz;
  selectedTool: string;
  trace: AgentTraceStep[];
}

export async function requestStudyQuiz(payload: {
  docId?: string;
  numQuestions: number;
  difficulty: QuizDifficulty;
}): Promise<QuizApiResponse> {
  try {
    const response = await api.post<QuizApiResponse>('/api/quiz', payload);
    return response.data;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Failed to generate practice quiz.'));
  }
}
