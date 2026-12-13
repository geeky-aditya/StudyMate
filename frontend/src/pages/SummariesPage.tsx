import { useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Layers,
  Loader2,
  RefreshCw,
  RotateCw,
  Upload,
} from 'lucide-react';
import type {
  StudySummary,
  SummaryFocus,
  UploadedDocument,
} from '../types/study';

interface SummariesPageProps {
  activeDoc: UploadedDocument | null;
  summary: StudySummary | null;
  focus: SummaryFocus;
  isLoading: boolean;
  error: string | null;
  onChangeFocus: (focus: SummaryFocus) => void;
  onGenerateSummary: (focus: SummaryFocus) => Promise<void>;
  onTriggerUpload: () => void;
}

const FOCUS_OPTIONS: Array<{ id: SummaryFocus; label: string }> = [
  { id: 'comprehensive', label: 'Comprehensive' },
  { id: 'exam_cram', label: 'Exam Cram' },
  { id: 'key_concepts', label: 'Key Concepts' },
];

function summaryToMarkdown(summary: StudySummary): string {
  const lines: string[] = [`# ${summary.title}`, '', summary.overview, '', '## Key Concepts'];
  for (const concept of summary.keyConcepts) {
    lines.push(`- **${concept.term}**: ${concept.explanation}`);
  }
  for (const section of summary.sections) {
    lines.push('', `## ${section.heading}`);
    for (const point of section.points) {
      lines.push(`- ${point}`);
    }
  }
  lines.push('', '## Key Takeaways');
  for (const takeaway of summary.takeaways) {
    lines.push(`- ${takeaway}`);
  }
  return lines.join('\n');
}

export function SummariesPage({
  activeDoc,
  summary,
  focus,
  isLoading,
  error,
  onChangeFocus,
  onGenerateSummary,
  onTriggerUpload,
}: SummariesPageProps) {
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'guide' | 'flashcards'>('guide');
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const handleCopy = async () => {
    if (!summary) return;
    await navigator.clipboard.writeText(summaryToMarkdown(summary));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!summary || !activeDoc) return;
    const blob = new Blob([summaryToMarkdown(summary)], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const baseName = activeDoc.filename.replace(/\.pdf$/i, '');
    link.href = url;
    link.download = `${baseName}-summary.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (!activeDoc) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl bg-white border border-slate-200/90 shadow-xs p-10 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <FileText className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900">
          Upload study notes to generate a summary
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Once a PDF is uploaded, StudyMate AI builds a structured study guide, exportable notes, and interactive concept flashcards.
        </p>
        <button
          type="button"
          onClick={onTriggerUpload}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-blue-700 transition-colors"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>Upload PDF Notes</span>
        </button>
      </div>
    );
  }

  const concepts = summary?.keyConcepts ?? [];
  const safeCardIndex = concepts.length > 0 ? cardIndex % concepts.length : 0;
  const activeConcept = concepts[safeCardIndex];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">AI Summary &amp; Flashcards</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Source: <span className="font-medium text-slate-700">{activeDoc.filename}</span> ·{' '}
            <span className="font-mono tabular-nums">{activeDoc.pageCount} pages</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Summary focus"
            className="inline-flex items-center rounded-xl bg-slate-100 p-1"
          >
            {FOCUS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeFocus(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  focus === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setCardIndex(0);
              setIsFlipped(false);
              void onGenerateSummary(focus);
            }}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Summarizing...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>{summary ? 'Regenerate' : 'Generate Summary'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-6 space-y-5 animate-pulse">
          <div className="h-7 w-2/3 rounded bg-slate-200" />
          <div className="space-y-2">
            <div className="h-4 w-full rounded bg-slate-100" />
            <div className="h-4 w-5/6 rounded bg-slate-100" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="h-24 rounded-xl bg-slate-100" />
            <div className="h-24 rounded-xl bg-slate-100" />
          </div>
        </div>
      ) : summary ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div
              role="group"
              aria-label="Summary view mode"
              className="inline-flex items-center rounded-xl bg-slate-200/70 p-1"
            >
              <button
                type="button"
                onClick={() => setViewMode('guide')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'guide'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Study Guide</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('flashcards');
                  setIsFlipped(false);
                }}
                disabled={concepts.length === 0}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                  viewMode === 'flashcards'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Flashcards ({concepts.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Markdown</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download .md</span>
              </button>
            </div>
          </div>

          {viewMode === 'flashcards' && activeConcept ? (
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Concept Flashcard Deck</span>
                <span className="font-mono tabular-nums">
                  Card {safeCardIndex + 1} of {concepts.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsFlipped((prev) => !prev)}
                className={`w-full min-h-60 rounded-2xl border p-8 text-center flex flex-col items-center justify-center transition-all duration-150 ${
                  isFlipped
                    ? 'border-violet-200 bg-violet-50/40'
                    : 'border-blue-200 bg-blue-50/35 hover:border-blue-300'
                }`}
              >
                <span className="text-xs font-semibold text-slate-500 mb-3">
                  {isFlipped ? 'Definition & Explanation' : 'Key Term'}
                </span>
                {isFlipped ? (
                  <p className="text-base sm:text-lg text-slate-800 leading-relaxed max-w-xl">
                    {activeConcept.explanation}
                  </p>
                ) : (
                  <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 [text-wrap:balance]">
                    {activeConcept.term}
                  </h3>
                )}
                <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isFlipped ? 'Click to show term' : 'Click to reveal explanation'}</span>
                </span>
              </button>

              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCardIndex((prev) =>
                      prev === 0 ? concepts.length - 1 : prev - 1,
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCardIndex((prev) => (prev + 1) % concepts.length);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                >
                  <span>Next Card</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <article className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-6 sm:p-8 space-y-8">
              <div className="border-b border-slate-200 pb-6">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  {summary.title}
                </h1>
                <p className="mt-3 text-[15px] text-slate-700 leading-relaxed max-w-3xl">
                  {summary.overview}
                </p>
              </div>

              {summary.keyConcepts.length > 0 && (
                <section>
                  <h2 className="text-base font-semibold text-slate-900 mb-3.5">
                    Key Concepts &amp; Definitions
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {summary.keyConcepts.map((concept, idx) => (
                      <div
                        key={`${concept.term}-${idx}`}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <h3 className="text-sm font-semibold text-slate-900">
                          {concept.term}
                        </h3>
                        <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                          {concept.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {summary.sections.length > 0 && (
                <section className="space-y-6">
                  <h2 className="text-base font-semibold text-slate-900">
                    Structured Breakdown
                  </h2>
                  <div className="space-y-6">
                    {summary.sections.map((section, idx) => (
                      <div
                        key={`${section.heading}-${idx}`}
                        className="border-t border-slate-100 pt-5 first:border-t-0 first:pt-0"
                      >
                        <h3 className="text-base font-semibold text-slate-900 mb-2.5">
                          {idx + 1}. {section.heading}
                        </h3>
                        <ul className="space-y-2 pl-5 list-disc text-sm text-slate-700">
                          {section.points.map((point, pIdx) => (
                            <li key={pIdx} className="leading-relaxed">
                              {point}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {summary.takeaways.length > 0 && (
                <section className="rounded-xl border border-violet-200/80 bg-violet-50/40 p-5">
                  <h2 className="text-base font-semibold text-slate-900 mb-2.5">
                    Important Takeaways
                  </h2>
                  <ul className="space-y-2 pl-5 list-disc text-sm text-slate-700">
                    {summary.takeaways.map((item, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </article>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-8 text-center">
          <h3 className="text-base font-semibold text-slate-900">
            Ready to summarize {activeDoc.filename}
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            Select a study focus above and click Generate Summary to create structured notes and interactive flashcards.
          </p>
        </div>
      )}
    </div>
  );
}
