import {
  ArrowRight,
  BookOpenCheck,
  Calendar,
  FileText,
  HelpCircle,
  MessageSquare,
} from 'lucide-react';
import { PdfUploadCard } from '../components/PdfUploadCard';
import type {
  DocumentListItem,
  NavSection,
  UploadedDocument,
} from '../types/study';

interface DashboardPageProps {
  activeDoc: UploadedDocument | null;
  documents: DocumentListItem[];
  hasSummary: boolean;
  hasQuiz: boolean;
  chatCount: number;
  isUploading: boolean;
  uploadError: string | null;
  onUploadFile: (file: File) => Promise<void>;
  onSelectDocument: (doc: DocumentListItem) => void;
  onDeleteDocument: (docId: string) => Promise<void>;
  onClearError: () => void;
  onNavigate: (section: NavSection) => void;
  onQuickSummarize: () => void;
  onQuickQuiz: () => void;
}

export function DashboardPage({
  activeDoc,
  documents,
  hasSummary,
  hasQuiz,
  chatCount,
  isUploading,
  uploadError,
  onUploadFile,
  onSelectDocument,
  onDeleteDocument,
  onClearError,
  onNavigate,
  onQuickSummarize,
  onQuickQuiz,
}: DashboardPageProps) {
  const totalWords = documents.reduce((acc, d) => acc + d.wordCount, 0);
  const totalPages = documents.reduce((acc, d) => acc + d.pageCount, 0);

  const quickActions = [
    {
      id: 'summarize',
      title: 'Summarize Notes',
      description:
        'Convert lecture slides and chapters into structured outlines, key concepts, and flip-style study flashcards.',
      actionLabel: hasSummary ? 'View Study Summary' : 'Generate Summary',
      icon: FileText,
      iconBg: 'from-blue-600 to-blue-700',
      onClick: onQuickSummarize,
    },
    {
      id: 'ask-ai',
      title: 'Ask AI Assistant',
      description:
        'Ask targeted follow-up questions grounded directly in your uploaded material with step-by-step explanations.',
      actionLabel: chatCount > 0 ? 'Continue AI Chat' : 'Open AI Chat',
      icon: MessageSquare,
      iconBg: 'from-violet-600 to-purple-700',
      onClick: () => onNavigate('chat'),
    },
    {
      id: 'quiz',
      title: 'Generate Quiz',
      description:
        'Build custom multiple-choice practice exams with instant accuracy grading and concept explanations.',
      actionLabel: hasQuiz ? 'Open Practice Quiz' : 'Create Practice Quiz',
      icon: HelpCircle,
      iconBg: 'from-indigo-600 to-violet-600',
      onClick: onQuickQuiz,
    },
    {
      id: 'planner',
      title: 'Study Planner & Compare',
      description:
        'Generate day-by-day revision schedules with self-check checkpoints or compare two uploaded PDFs side by side.',
      actionLabel: 'Open Study Planner',
      icon: Calendar,
      iconBg: 'from-emerald-600 to-teal-700',
      onClick: () => onNavigate('planner'),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <section className="rounded-2xl border border-slate-200/90 bg-white study-surface-grid shadow-xs p-6 sm:p-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700">
              <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
              <span>AI Study Workspace</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Turn dense PDF notes into clear summaries, answers, and quizzes
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              Upload your lecture material once, then switch seamlessly between grounded Q&amp;A, structured study guides, flashcards, and timed practice tests.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700">1. Upload PDF</span>
              <span aria-hidden="true">→</span>
              <span className="font-medium text-slate-700">2. Summarize &amp; Flashcards</span>
              <span aria-hidden="true">→</span>
              <span className="font-medium text-slate-700">3. Quiz Yourself</span>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3 border-t lg:border-t-0 lg:border-l border-slate-200/80 pt-5 lg:pt-0 lg:pl-6">
            <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-3.5">
              <p className="text-xs text-slate-500">Uploaded PDFs</p>
              <p className="mt-1 text-xl font-bold text-slate-900 font-mono tabular-nums">
                {documents.length}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-3.5">
              <p className="text-xs text-slate-500">Total Pages</p>
              <p className="mt-1 text-xl font-bold text-slate-900 font-mono tabular-nums">
                {totalPages}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-3.5">
              <p className="text-xs text-slate-500">Words Indexed</p>
              <p className="mt-1 text-xl font-bold text-slate-900 font-mono tabular-nums">
                {totalWords.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-3.5">
              <p className="text-xs text-slate-500">Chat Turns</p>
              <p className="mt-1 text-xl font-bold text-slate-900 font-mono tabular-nums">
                {chatCount}
              </p>
            </div>
          </div>
        </div>
      </section>

      <PdfUploadCard
        activeDoc={activeDoc}
        documents={documents}
        isUploading={isUploading}
        uploadError={uploadError}
        onUploadFile={onUploadFile}
        onSelectDocument={onSelectDocument}
        onDeleteDocument={onDeleteDocument}
        onClearError={onClearError}
      />

      <section aria-label="Quick study actions">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">Study Workflows</h2>
          <span className="text-xs text-slate-500">
            {activeDoc
              ? `Active material: ${activeDoc.filename}`
              : 'Upload a PDF above to unlock study workflows'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {quickActions.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                className="group flex flex-col justify-between rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm"
              >
                <div>
                  <div
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${card.iconBg} text-white shadow-xs mb-4`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                    {card.description}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={card.onClick}
                    disabled={!activeDoc}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    <span>{card.actionLabel}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
