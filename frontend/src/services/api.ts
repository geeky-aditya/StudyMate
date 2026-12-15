import axios from 'axios';
import type {
  AgentTraceStep,
  DocumentComparison,
  DocumentListItem,
  McpToolInfo,
  QuizDifficulty,
  StudyPlan,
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

export interface HealthResponse {
  status: string;
  provider?: string;
  mcpTools?: McpToolInfo[];
  documentsLoaded?: number;
}

export async function fetchAgentHealth(): Promise<HealthResponse> {
  try {
    const response = await api.get<HealthResponse>('/api/health');
    return response.data;
  } catch {
    return { status: 'unknown', mcpTools: [] };
  }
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
  executedTools?: string[];
  routingReason: string;
  discoveredTools?: McpToolInfo[];
  summary?: StudySummary;
  quiz?: StudyQuiz;
  studyPlan?: StudyPlan;
  comparison?: DocumentComparison;
  followUpSuggestions?: string[];
  trace: AgentTraceStep[];
}

export async function sendAgentChatMessage(payload: {
  message: string;
  docId?: string;
  secondaryDocId?: string;
  weakTopics?: string[];
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<AgentChatResponse> {
  try {
    const response = await api.post<AgentChatResponse>('/api/agent/chat', payload);
    return response.data;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Unable to get a response from StudyMate AI.'));
  }
}

export async function streamAgentChatMessage(
  payload: {
    message: string;
    docId?: string;
    secondaryDocId?: string;
    weakTopics?: string[];
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
  },
  onTrace: (step: AgentTraceStep) => void,
): Promise<AgentChatResponse> {
  const baseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/api/agent/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    let errText = 'Unable to get a response from StudyMate AI.';
    try {
      const json = (await response.json()) as { error?: string; detail?: string };
      errText = json.error || json.detail || errText;
    } catch {
      // ignore non-json body
    }
    throw new Error(errText);
  }

  if (!response.body) {
    return sendAgentChatMessage(payload);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: AgentChatResponse | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventName = 'message';
      let dataStr = '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
      }

      if (!dataStr) continue;
      const parsed = JSON.parse(dataStr) as Record<string, unknown>;

      if (eventName === 'trace') {
        onTrace(parsed as unknown as AgentTraceStep);
      } else if (eventName === 'result') {
        finalResult = parsed as unknown as AgentChatResponse;
      } else if (eventName === 'error') {
        throw new Error(String(parsed.error || 'Agent streaming failed.'));
      }
    }
  }

  if (!finalResult) {
    throw new Error('The AI agent stream ended without returning a final answer.');
  }

  return finalResult;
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

export interface StudyPlanApiResponse {
  docId: string;
  filename: string;
  studyPlan: StudyPlan;
  selectedTool: string;
  trace: AgentTraceStep[];
}

export async function requestStudyPlan(payload: {
  docId?: string;
  timeframeDays: number;
  weakTopics?: string[];
}): Promise<StudyPlanApiResponse> {
  try {
    const response = await api.post<StudyPlanApiResponse>('/api/study-plan', payload);
    return response.data;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Failed to generate study plan.'));
  }
}

export interface CompareApiResponse {
  docId: string;
  comparison: DocumentComparison;
  selectedTool: string;
  trace: AgentTraceStep[];
}

export async function requestDocumentComparison(payload: {
  docId?: string;
  secondaryDocId?: string;
}): Promise<CompareApiResponse> {
  try {
    const response = await api.post<CompareApiResponse>('/api/compare', payload);
    return response.data;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Failed to compare uploaded PDFs.'));
  }
}
