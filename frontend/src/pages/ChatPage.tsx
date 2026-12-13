import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { MarkdownContent } from '../components/MarkdownContent';
import type { ChatMessage, NavSection, UploadedDocument } from '../types/study';

interface ChatPageProps {
  activeDoc: UploadedDocument | null;
  messages: ChatMessage[];
  isSending: boolean;
  onSendMessage: (message: string) => Promise<void>;
  onClearChat: () => void;
  onNavigate: (section: NavSection) => void;
  onTriggerUpload: () => void;
}

const STARTER_PROMPTS = [
  {
    title: 'Explain core concepts',
    prompt: 'Explain the main concepts in these notes in simple terms.',
  },
  {
    title: 'High-yield exam review',
    prompt: 'Summarize the most important points I should remember for an exam.',
  },
  {
    title: 'Quick self-test',
    prompt: 'Generate a 5-question multiple-choice quiz from these notes.',
  },
];

export function ChatPage({
  activeDoc,
  messages,
  isSending,
  onSendMessage,
  onClearChat,
  onNavigate,
  onTriggerUpload,
}: ChatPageProps) {
  const [input, setInput] = useState('');
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending || !activeDoc) return;
    setInput('');
    await onSendMessage(trimmed);
  };

  const handleCopyMessage = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const toggleTrace = (id: string) => {
    setExpandedTraces((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!activeDoc) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl bg-white border border-slate-200/90 shadow-xs p-10 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <BookOpen className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900">
          Upload study notes to start chatting
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          StudyMate AI answers your questions directly from your PDF material using its MCP tools and agent orchestration.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-blue-700 transition-colors"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload PDF Notes</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-8.5rem)] max-w-4xl flex-col rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 bg-slate-50/70">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">AI Study Assistant</h2>
          <p className="text-xs text-slate-500 truncate">
            Grounded in <span className="font-medium text-slate-700">{activeDoc.filename}</span> ·{' '}
            <span className="font-mono tabular-nums">
              {activeDoc.pageCount}p · {activeDoc.wordCount.toLocaleString()} words
            </span>
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            disabled={isSending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-600 hover:border-red-200 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Chat</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {messages.length === 0 ? (
          <div className="py-10 text-center space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                Ask anything about {activeDoc.filename}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 max-w-lg mx-auto">
                The study agent automatically selects the right MCP tool to answer questions, build summaries, or generate practice quizzes.
              </p>
            </div>
            <div className="mx-auto max-w-2xl grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => void onSendMessage(item.prompt)}
                  disabled={isSending}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-all duration-150"
                >
                  <div>
                    <p className="text-xs font-semibold text-blue-700 mb-1">
                      {item.title}
                    </p>
                    <p className="text-sm text-slate-700 leading-snug">
                      {item.prompt}
                    </p>
                  </div>
                  <div className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 group-hover:text-blue-700">
                    <span>Ask now</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const traceOpen = Boolean(expandedTraces[msg.id]);

            return (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div
                    className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-xs font-bold text-white mt-0.5"
                    aria-hidden="true"
                  >
                    SM
                  </div>
                )}

                <div
                  className={`max-w-[90%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 ${
                    isUser
                      ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs'
                      : msg.isError
                        ? 'border border-red-200 bg-red-50 text-red-900'
                        : 'border border-slate-200/90 bg-slate-50/70 text-slate-900'
                  }`}
                >
                  {isUser ? (
                    <p className="text-[15px] leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </p>
                  ) : msg.isError ? (
                    <div className="flex items-start gap-2 text-sm">
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                      <span>{msg.content}</span>
                    </div>
                  ) : (
                    <>
                      <MarkdownContent content={msg.content} />

                      {(msg.summary || msg.quiz) && (
                        <div className="mt-3 pt-3 border-t border-slate-200/80 flex flex-wrap gap-2">
                          {msg.summary && (
                            <button
                              type="button"
                              onClick={() => onNavigate('summaries')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
                            >
                              <span>View Full Summary</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {msg.quiz && (
                            <button
                              type="button"
                              onClick={() => onNavigate('quiz')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-700 transition-colors"
                            >
                              <span>Take Interactive Quiz</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="mt-3 pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          {msg.selectedTool ? (
                            <>
                              MCP Tool:{' '}
                              <span className="font-mono text-slate-700">
                                {msg.selectedTool}
                              </span>
                            </>
                          ) : (
                            'StudyMate AI'
                          )}
                        </span>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void handleCopyMessage(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          {msg.trace && msg.trace.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleTrace(msg.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                            >
                              <span>{traceOpen ? 'Hide Trace' : 'Agent Trace'}</span>
                              {traceOpen ? (
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {traceOpen && msg.trace && (
                        <ol className="mt-2.5 space-y-1 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl p-2.5">
                          {msg.trace.map((step, index) => (
                            <li key={`${step.node}-${index}`} className="leading-relaxed">
                              <span className="font-mono text-slate-800">{step.node}</span>
                              <span className="mx-1.5 text-slate-400">·</span>
                              <span>{step.detail}</span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex items-start gap-3 justify-start">
            <div
              className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-xs font-bold text-white mt-0.5"
              aria-hidden="true"
            >
              SM
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <span>Analyzing your notes</span>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-600 typing-dot-1" />
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-600 typing-dot-2" />
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-600 typing-dot-3" />
                </span>
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="border-t border-slate-200 bg-white p-3.5"
      >
        <div className="flex items-end gap-2.5">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
            placeholder={`Ask a question about ${activeDoc.filename} (Enter to send, Shift+Enter for newline)...`}
            disabled={isSending}
            className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          <button
            type="submit"
            disabled={!input.trim() || isSending}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <span>Send</span>
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
