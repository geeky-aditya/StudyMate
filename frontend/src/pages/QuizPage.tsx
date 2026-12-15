import { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  HelpCircle,
  Loader2,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  QuizDifficulty,
  StudyQuiz,
  UploadedDocument,
} from '../types/study';

interface QuizPageProps {
  activeDoc: UploadedDocument | null;
  quiz: StudyQuiz | null;
  numQuestions: number;
  difficulty: QuizDifficulty;
  isLoading: boolean;
  error: string | null;
  onChangeNumQuestions: (count: number) => void;
  onChangeDifficulty: (difficulty: QuizDifficulty) => void;
  onGenerateQuiz: (count: number, difficulty: QuizDifficulty) => Promise<void>;
  onAskAgentWeakTopics: (weakTopics: string[], prompt: string) => void;
  onPlanWeakTopics: (weakTopics: string[]) => void;
  onTriggerUpload: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuizPage({
  activeDoc,
  quiz,
  numQuestions,
  difficulty,
  isLoading,
  error,
  onChangeNumQuestions,
  onChangeDifficulty,
  onGenerateQuiz,
  onAskAgentWeakTopics,
  onPlanWeakTopics,
  onTriggerUpload,
}: QuizPageProps) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'missed'>('all');

  const handleGenerate = async () => {
    setSelectedAnswers({});
    setIsSubmitted(false);
    setReviewFilter('all');
    await onGenerateQuiz(numQuestions, difficulty);
  };

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    if (isSubmitted) return;
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleRetake = () => {
    setSelectedAnswers({});
    setIsSubmitted(false);
    setReviewFilter('all');
  };

  if (!activeDoc) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl bg-white border border-slate-200/90 shadow-xs p-10 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <HelpCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900">
          Upload study notes to generate a quiz
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Upload a PDF document to create multiple-choice practice questions with instant explanations and accuracy scoring.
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

  const totalQuestions = quiz?.questions.length ?? 0;
  const answeredCount = quiz
    ? quiz.questions.filter((q) => selectedAnswers[q.id] !== undefined).length
    : 0;
  const missedQuestions =
    quiz && isSubmitted
      ? quiz.questions.filter((q) => selectedAnswers[q.id] !== q.correctIndex)
      : [];
  const missedTopics = Array.from(
    new Set(missedQuestions.map((q) => q.topicTag).filter(Boolean)),
  );
  const correctCount = totalQuestions - missedQuestions.length;
  const missedCount = missedQuestions.length;
  const scorePercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const progressPercent =
    totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const visibleQuestions =
    quiz && isSubmitted && reviewFilter === 'missed'
      ? quiz.questions.filter((q) => selectedAnswers[q.id] !== q.correctIndex)
      : quiz?.questions ?? [];

  const ringCircumference = 2 * Math.PI * 30;
  const ringOffset = ringCircumference * (1 - scorePercent / 100);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Practice Quiz Generator</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Source: <span className="font-medium text-slate-700">{activeDoc.filename}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Number of questions"
            className="inline-flex items-center rounded-xl bg-slate-100 p-1"
          >
            {[3, 5, 8].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => onChangeNumQuestions(count)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium font-mono tabular-nums transition-colors whitespace-nowrap ${
                  numQuestions === count
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {count} Qs
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Quiz difficulty"
            className="inline-flex items-center rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => onChangeDifficulty('foundational')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                difficulty === 'foundational'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Foundational
            </button>
            <button
              type="button"
              onClick={() => onChangeDifficulty('exam_level')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                difficulty === 'exam_level'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Exam Level
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating Quiz...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>{quiz ? 'New Quiz' : 'Generate Quiz'}</span>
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
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-2xl bg-white border border-slate-200 shadow-xs p-6 space-y-3 animate-pulse"
            >
              <div className="h-5 w-3/4 rounded bg-slate-200" />
              <div className="h-10 w-full rounded-xl bg-slate-100" />
              <div className="h-10 w-full rounded-xl bg-slate-100" />
              <div className="h-10 w-full rounded-xl bg-slate-100" />
              <div className="h-10 w-full rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      ) : quiz ? (
        <div className="space-y-5">
          {isSubmitted && (
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
                <div className="flex items-center gap-5">
                  <div className="relative h-20 w-20 shrink-0">
                    <svg className="h-20 w-20 -rotate-90" viewBox="0 0 72 72" aria-hidden="true">
                      <circle
                        cx="36"
                        cy="36"
                        r="30"
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="6"
                      />
                      <circle
                        cx="36"
                        cy="36"
                        r="30"
                        fill="none"
                        stroke={scorePercent >= 70 ? '#16a34a' : '#2563eb'}
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center font-mono text-base font-bold text-slate-900 tabular-nums">
                      {scorePercent}%
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Quiz Results</p>
                    <h3 className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                      {correctCount} / {totalQuestions} Correct
                    </h3>
                    <p className="text-sm text-slate-600 mt-1">
                      {missedCount === 0
                        ? 'Perfect score across all questions.'
                        : `${missedCount} ${missedCount === 1 ? 'question' : 'questions'} to review below.`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Retake</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-violet-700 transition-colors"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Generate New Quiz</span>
                  </button>
                </div>
              </div>

              {missedCount > 0 && (
                <div className="border-t border-slate-200/80 pt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-600">
                    Need help on missed topics{missedTopics.length > 0 ? ` (${missedTopics.join(', ')})` : ''}?
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const topicList = missedTopics.join(', ');
                        const qList = missedQuestions
                          .map((q) => `"${q.question}"`)
                          .slice(0, 3)
                          .join('; ');
                        onAskAgentWeakTopics(
                          missedTopics,
                          `I missed quiz questions on ${topicList || 'these concepts'} (${qList}). Please explain the underlying concepts step by step using my notes.`,
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100/70 transition-colors"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Explain Missed Topics in AI Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlanWeakTopics(missedTopics)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      <Calendar className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                      <span>Build Plan for Weak Topics</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs px-5 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{quiz.title}</h3>
                <p className="text-xs text-slate-500">
                  {quiz.difficulty === 'exam_level' ? 'Exam Level' : 'Foundational'} ·{' '}
                  <span className="font-mono tabular-nums">
                    {answeredCount} of {totalQuestions} answered
                  </span>
                </p>
              </div>

              {isSubmitted && missedCount > 0 && (
                <div
                  role="group"
                  aria-label="Filter reviewed questions"
                  className="inline-flex items-center rounded-xl bg-slate-100 p-1"
                >
                  <button
                    type="button"
                    onClick={() => setReviewFilter('all')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      reviewFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All ({totalQuestions})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewFilter('missed')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      reviewFilter === 'missed'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Missed ({missedCount})
                  </button>
                </div>
              )}
            </div>

            {!isSubmitted && (
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600 transition-all duration-200"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            )}
          </div>

          {visibleQuestions.map((q) => {
            const qIdx = quiz.questions.findIndex((item) => item.id === q.id);
            const chosen = selectedAnswers[q.id];
            const isCorrect = chosen === q.correctIndex;

            return (
              <section
                key={q.id}
                className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">
                      Question <span className="font-mono tabular-nums">{qIdx + 1}</span> ·{' '}
                      <span>{q.topicTag}</span>
                    </p>
                    <h4 className="text-base font-semibold text-slate-900 leading-snug">
                      {q.question}
                    </h4>
                  </div>

                  {isSubmitted && (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                        isCorrect ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Correct</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Incorrect</span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
                  {q.options.map((option, optIdx) => {
                    const isSelected = chosen === optIdx;
                    const isAnswerOption = q.correctIndex === optIdx;

                    let optionStyle =
                      'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/30';

                    if (!isSubmitted && isSelected) {
                      optionStyle =
                        'border-blue-600 bg-blue-50/70 text-blue-950 ring-1 ring-blue-600';
                    } else if (isSubmitted && isAnswerOption) {
                      optionStyle =
                        'border-emerald-500 bg-emerald-50/70 text-emerald-950';
                    } else if (isSubmitted && isSelected && !isAnswerOption) {
                      optionStyle = 'border-red-400 bg-red-50/70 text-red-950';
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={isSubmitted}
                        onClick={() => handleSelectOption(q.id, optIdx)}
                        className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${optionStyle}`}
                      >
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-md font-mono text-xs font-semibold shrink-0 ${
                            !isSubmitted && isSelected
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                        </span>
                        <span className="flex-1 leading-relaxed pt-0.5">{option}</span>
                        {isSubmitted && isAnswerOption && (
                          <span className="text-xs font-medium text-emerald-700 shrink-0 pt-0.5">
                            Correct answer
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {isSubmitted && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 leading-relaxed">
                    <span className="font-semibold text-slate-900">Explanation: </span>
                    {q.explanation}
                  </div>
                )}
              </section>
            );
          })}

          {!isSubmitted && totalQuestions > 0 && (
            <div className="flex items-center justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsSubmitted(true)}
                disabled={answeredCount < totalQuestions}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {answeredCount < totalQuestions
                  ? `Answer all ${totalQuestions} questions to submit (${answeredCount}/${totalQuestions})`
                  : 'Submit Answers & View Score'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-8 text-center">
          <h3 className="text-base font-semibold text-slate-900">
            Ready to test yourself on {activeDoc.filename}
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            Choose the question count and difficulty above, then click Generate Quiz.
          </p>
        </div>
      )}
    </div>
  );
}
