import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckSquare,
  GitCompare,
  Loader2,
  RefreshCw,
  Square,
  Upload,
} from 'lucide-react';
import type {
  DocumentComparison,
  DocumentListItem,
  StudyPlan,
  UploadedDocument,
} from '../types/study';

interface PlannerPageProps {
  activeDoc: UploadedDocument | null;
  documents: DocumentListItem[];
  studyPlan: StudyPlan | null;
  comparison: DocumentComparison | null;
  weakTopicsInput: string;
  timeframeDays: number;
  isPlanLoading: boolean;
  isCompareLoading: boolean;
  planError: string | null;
  compareError: string | null;
  onChangeTimeframe: (days: number) => void;
  onChangeWeakTopicsInput: (val: string) => void;
  onGenerateStudyPlan: (days: number, weakTopics: string[]) => Promise<void>;
  onCompareDocuments: (secondaryDocId: string) => Promise<void>;
  onTriggerUpload: () => void;
}

export function PlannerPage({
  activeDoc,
  documents,
  studyPlan,
  comparison,
  weakTopicsInput,
  timeframeDays,
  isPlanLoading,
  isCompareLoading,
  planError,
  compareError,
  onChangeTimeframe,
  onChangeWeakTopicsInput,
  onGenerateStudyPlan,
  onCompareDocuments,
  onTriggerUpload,
}: PlannerPageProps) {
  const [activeTab, setActiveTab] = useState<'schedule' | 'compare'>('schedule');
  const [completedSessions, setCompletedSessions] = useState<Record<string, boolean>>({});
  const [revealedCheckpoints, setRevealedCheckpoints] = useState<Record<string, boolean>>({});
  const [secondaryDocId, setSecondaryDocId] = useState<string>('');

  const otherDocs = documents.filter((d) => d.id !== activeDoc?.docId);

  useEffect(() => {
    if (otherDocs.length > 0 && !otherDocs.some((d) => d.id === secondaryDocId)) {
      setSecondaryDocId(otherDocs[0].id);
    }
  }, [activeDoc?.docId, documents.length, secondaryDocId]);

  const toggleSessionDone = (sessionId: string) => {
    setCompletedSessions((prev) => ({ ...prev, [sessionId]: !prev[sessionId] }));
  };

  const toggleCheckpoint = (sessionId: string) => {
    setRevealedCheckpoints((prev) => ({ ...prev, [sessionId]: !prev[sessionId] }));
  };

  const handlePlanSubmit = async () => {
    setCompletedSessions({});
    setRevealedCheckpoints({});
    const topics = weakTopicsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await onGenerateStudyPlan(timeframeDays, topics);
  };

  if (!activeDoc) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl bg-white border border-slate-200/90 shadow-xs p-10 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Calendar className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900">
          Upload study notes to build a plan
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          StudyMate AI generates personalized multi-day study schedules with active-recall checkpoints and compares concepts across uploaded PDFs.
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

  const totalSessions = studyPlan?.sessions.length ?? 0;
  const completedCount = studyPlan
    ? studyPlan.sessions.filter((s) => completedSessions[s.id]).length
    : 0;
  const completionPct =
    totalSessions > 0 ? Math.round((completedCount / totalSessions) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Study Planner &amp; Document Comparison
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Primary source:{' '}
            <span className="font-medium text-slate-700">{activeDoc.filename}</span>
          </p>
        </div>

        <div
          role="group"
          aria-label="Planner mode"
          className="inline-flex items-center rounded-xl bg-slate-100 p-1 self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'schedule'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Study Schedule</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('compare')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'compare'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Compare PDFs</span>
          </button>
        </div>
      </div>

      {activeTab === 'schedule' ? (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex-1 space-y-3">
                <div>
                  <label
                    htmlFor="weak-topics-input"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Priority or weak topics (optional, comma-separated)
                  </label>
                  <input
                    id="weak-topics-input"
                    type="text"
                    value={weakTopicsInput}
                    onChange={(e) => onChangeWeakTopicsInput(e.target.value)}
                    placeholder="e.g., Backpropagation, Gradient Descent, Regularization"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div
                  role="group"
                  aria-label="Study timeframe"
                  className="inline-flex items-center rounded-xl bg-slate-100 p-1"
                >
                  {[
                    { days: 1, label: '1 Day Cram' },
                    { days: 3, label: '3 Days' },
                    { days: 7, label: '7 Days' },
                  ].map((opt) => (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => onChangeTimeframe(opt.days)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        timeframeDays === opt.days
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
                  onClick={() => void handlePlanSubmit()}
                  disabled={isPlanLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {isPlanLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Planning...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>{studyPlan ? 'Regenerate Plan' : 'Build Study Plan'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {planError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
              <span>{planError}</span>
            </div>
          )}

          {isPlanLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-3 animate-pulse"
                >
                  <div className="h-5 w-1/3 rounded bg-slate-200" />
                  <div className="h-4 w-2/3 rounded bg-slate-100" />
                  <div className="h-10 w-full rounded-xl bg-slate-100" />
                </div>
              ))}
            </div>
          ) : studyPlan ? (
            <div className="space-y-5">
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{studyPlan.title}</h3>
                    <p className="mt-1 text-sm text-slate-600">{studyPlan.goal}</p>
                  </div>
                  <div className="text-right text-xs text-slate-500 font-mono tabular-nums shrink-0">
                    <div>
                      {studyPlan.timeframeDays} {studyPlan.timeframeDays === 1 ? 'day' : 'days'} ·{' '}
                      {studyPlan.totalHours} hrs
                    </div>
                    <div className="mt-1 font-semibold text-slate-800">
                      {completedCount} / {totalSessions} sessions done ({completionPct}%)
                    </div>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-600 transition-all duration-200"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-4">
                {studyPlan.sessions.map((session) => {
                  const isDone = Boolean(completedSessions[session.id]);
                  const isRevealed = Boolean(revealedCheckpoints[session.id]);

                  return (
                    <section
                      key={session.id}
                      className={`rounded-2xl border bg-white shadow-xs p-5 transition-colors ${
                        isDone ? 'border-emerald-200 bg-emerald-50/20' : 'border-slate-200/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <button
                          type="button"
                          onClick={() => toggleSessionDone(session.id)}
                          className="flex items-start gap-3 text-left group"
                        >
                          {isDone ? (
                            <CheckSquare
                              className="h-5 w-5 mt-0.5 shrink-0 text-emerald-600"
                              aria-hidden="true"
                            />
                          ) : (
                            <Square
                              className="h-5 w-5 mt-0.5 shrink-0 text-slate-400 group-hover:text-blue-600"
                              aria-hidden="true"
                            />
                          )}
                          <div>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              {session.dayLabel} · {session.durationMinutes} min
                            </p>
                            <h4
                              className={`text-base font-semibold mt-0.5 ${
                                isDone ? 'text-slate-500 line-through' : 'text-slate-900'
                              }`}
                            >
                              {session.topic}
                            </h4>
                          </div>
                        </button>
                      </div>

                      {session.activities.length > 0 && (
                        <ul className="mt-3 pl-8 space-y-1.5 list-disc text-sm text-slate-700">
                          {session.activities.map((act, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {act}
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="mt-4 pt-3 border-t border-slate-100 pl-8">
                        <p className="text-xs font-semibold text-slate-500">
                          Checkpoint Self-Test
                        </p>
                        <p className="mt-1 text-sm font-medium text-slate-800">
                          {session.checkpointQuestion}
                        </p>
                        <button
                          type="button"
                          onClick={() => toggleCheckpoint(session.id)}
                          className="mt-2 text-xs font-semibold text-blue-600 hover:text-blue-700"
                        >
                          {isRevealed ? 'Hide Answer' : 'Reveal Answer'}
                        </button>
                        {isRevealed && (
                          <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700 leading-relaxed">
                            {session.checkpointAnswer}
                          </p>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-8 text-center">
              <h3 className="text-base font-semibold text-slate-900">
                Ready to schedule {activeDoc.filename}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
                Pick your timeframe above, optionally list weak topics, and click Build Study Plan.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {otherDocs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-8 text-center">
              <h3 className="text-base font-semibold text-slate-900">
                Upload a second PDF to compare notes
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
                Cross-document comparison analyzes shared themes and differences across two uploaded PDFs. You currently have 1 PDF loaded.
              </p>
              <button
                type="button"
                onClick={onTriggerUpload}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700 transition-colors"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Upload Second PDF</span>
              </button>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex-1">
                  <label
                    htmlFor="compare-doc-select"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Compare <span className="text-slate-900">{activeDoc.filename}</span> against:
                  </label>
                  <select
                    id="compare-doc-select"
                    value={secondaryDocId}
                    onChange={(e) => setSecondaryDocId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {otherDocs.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.filename} ({doc.pageCount}p · {doc.wordCount.toLocaleString()} words)
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (secondaryDocId) {
                      void onCompareDocuments(secondaryDocId);
                    }
                  }}
                  disabled={isCompareLoading || !secondaryDocId}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {isCompareLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Comparing...</span>
                    </>
                  ) : (
                    <>
                      <GitCompare className="h-4 w-4" aria-hidden="true" />
                      <span>Compare Notes</span>
                    </>
                  )}
                </button>
              </div>

              {compareError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{compareError}</span>
                </div>
              )}

              {isCompareLoading ? (
                <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-6 space-y-4 animate-pulse">
                  <div className="h-6 w-1/2 rounded bg-slate-200" />
                  <div className="h-4 w-full rounded bg-slate-100" />
                  <div className="h-32 w-full rounded-xl bg-slate-100" />
                </div>
              ) : comparison ? (
                <article className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-6 space-y-6">
                  <div className="border-b border-slate-200 pb-5">
                    <p className="text-xs text-slate-500">
                      {comparison.docAName} · {comparison.docBName}
                    </p>
                    <h3 className="mt-1 text-xl font-bold text-slate-900">
                      {comparison.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                      {comparison.overview}
                    </p>
                  </div>

                  {comparison.sharedThemes.length > 0 && (
                    <section>
                      <h4 className="text-sm font-semibold text-slate-900 mb-2">
                        Shared Themes
                      </h4>
                      <ul className="space-y-1.5 pl-5 list-disc text-sm text-slate-700">
                        {comparison.sharedThemes.map((theme, idx) => (
                          <li key={idx}>{theme}</li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {comparison.keyDifferences.length > 0 && (
                    <section>
                      <h4 className="text-sm font-semibold text-slate-900 mb-3">
                        Side-by-Side Differences
                      </h4>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                              <th className="px-4 py-3">Aspect</th>
                              <th className="px-4 py-3">{comparison.docAName}</th>
                              <th className="px-4 py-3">{comparison.docBName}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {comparison.keyDifferences.map((diff, idx) => (
                              <tr key={idx} className="align-top">
                                <td className="px-4 py-3 font-medium text-slate-900">
                                  {diff.aspect}
                                </td>
                                <td className="px-4 py-3 text-slate-700">
                                  {diff.docAPoint}
                                </td>
                                <td className="px-4 py-3 text-slate-700">
                                  {diff.docBPoint}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  <section className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4">
                    <h4 className="text-sm font-semibold text-slate-900 mb-1">
                      Combined Study Recommendation
                    </h4>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {comparison.studyRecommendation}
                    </p>
                  </section>
                </article>
              ) : (
                <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-8 text-center">
                  <h3 className="text-base font-semibold text-slate-900">
                    Select a second PDF and click Compare Notes
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
                    The AI agent will synthesize overlapping themes, contrast definitions or approaches, and suggest how to study both documents together.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
