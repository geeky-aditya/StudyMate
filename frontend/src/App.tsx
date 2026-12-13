import { useEffect, useRef, useState } from 'react';
import { Menu, Upload } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Sidebar } from './components/Sidebar';
import { ChatPage } from './pages/ChatPage';
import { DashboardPage } from './pages/DashboardPage';
import { QuizPage } from './pages/QuizPage';
import { SummariesPage } from './pages/SummariesPage';
import {
  deleteDocument,
  fetchDocuments,
  requestStudyQuiz,
  requestStudySummary,
  sendAgentChatMessage,
  uploadPdfFile,
} from './services/api';
import type {
  ChatMessage,
  DocumentListItem,
  NavSection,
  QuizDifficulty,
  StudyQuiz,
  StudySummary,
  SummaryFocus,
  UploadedDocument,
} from './types/study';

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  chat: 'AI Chat',
  summaries: 'Summaries',
  quiz: 'Quiz Generator',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [activeDoc, setActiveDoc] = useState<UploadedDocument | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [chatByDoc, setChatByDoc] = useState<Record<string, ChatMessage[]>>({});
  const [isChatSending, setIsChatSending] = useState(false);

  const [summaryByDoc, setSummaryByDoc] = useState<Record<string, StudySummary>>({});
  const [summaryFocus, setSummaryFocus] = useState<SummaryFocus>('comprehensive');
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [quizByDoc, setQuizByDoc] = useState<Record<string, StudyQuiz>>({});
  const [quizCount, setQuizCount] = useState(5);
  const [quizDifficulty, setQuizDifficulty] = useState<QuizDifficulty>('foundational');
  const [isQuizLoading, setIsQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  const headerFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void fetchDocuments()
      .then((docs) => {
        setDocuments(docs);
        if (docs.length > 0 && !activeDoc) {
          const first = docs[0];
          setActiveDoc({
            docId: first.id,
            filename: first.filename,
            sizeBytes: first.sizeBytes,
            pageCount: first.pageCount,
            wordCount: first.wordCount,
            charCount: first.charCount,
            preview: first.preview,
            uploadedAt: first.uploadedAt,
          });
        }
      })
      .catch(() => {
        // Initial load silently ignores empty session list
      });
  }, []);

  const handleUploadFile = async (file: File) => {
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setUploadError('Invalid file type. Please choose a PDF (.pdf) document.');
      return;
    }
    if (file.size === 0) {
      setUploadError('The selected PDF file is empty.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      const uploaded = await uploadPdfFile(file);
      setActiveDoc(uploaded);
      const updatedDocs = await fetchDocuments();
      setDocuments(updatedDocs);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to upload PDF notes.',
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectDocument = (doc: DocumentListItem) => {
    setActiveDoc({
      docId: doc.id,
      filename: doc.filename,
      sizeBytes: doc.sizeBytes,
      pageCount: doc.pageCount,
      wordCount: doc.wordCount,
      charCount: doc.charCount,
      preview: doc.preview,
      uploadedAt: doc.uploadedAt,
    });
    setUploadError(null);
    setSummaryError(null);
    setQuizError(null);
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      const remaining = await deleteDocument(docId);
      setDocuments(remaining);
      if (activeDoc?.docId === docId) {
        if (remaining.length > 0) {
          handleSelectDocument(remaining[0]);
        } else {
          setActiveDoc(null);
        }
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to remove document.',
      );
    }
  };

  const handleSendChat = async (messageText: string) => {
    if (!activeDoc) return;
    const docId = activeDoc.docId;
    const existingMessages = chatByDoc[docId] ?? [];

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: messageText,
      timestamp: new Date().toISOString(),
    };

    setChatByDoc((prev) => ({
      ...prev,
      [docId]: [...(prev[docId] ?? []), userMsg],
    }));
    setIsChatSending(true);

    try {
      const historyPayload = existingMessages
        .filter((m) => !m.isError)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      const response = await sendAgentChatMessage({
        message: messageText,
        docId,
        history: historyPayload,
      });

      if (response.summary) {
        setSummaryByDoc((prev) => ({ ...prev, [docId]: response.summary! }));
      }
      if (response.quiz) {
        setQuizByDoc((prev) => ({ ...prev, [docId]: response.quiz! }));
      }

      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: response.reply,
        timestamp: new Date().toISOString(),
        selectedTool: response.selectedTool,
        routingReason: response.routingReason,
        trace: response.trace,
        summary: response.summary,
        quiz: response.quiz,
      };

      setChatByDoc((prev) => ({
        ...prev,
        [docId]: [...(prev[docId] ?? []), aiMsg],
      }));
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        content:
          err instanceof Error
            ? err.message
            : 'Unable to reach StudyMate AI. Please try again.',
        timestamp: new Date().toISOString(),
        isError: true,
      };

      setChatByDoc((prev) => ({
        ...prev,
        [docId]: [...(prev[docId] ?? []), errorMsg],
      }));
    } finally {
      setIsChatSending(false);
    }
  };

  const handleClearChat = () => {
    if (!activeDoc) return;
    setChatByDoc((prev) => ({ ...prev, [activeDoc.docId]: [] }));
  };

  const handleGenerateSummary = async (focus: SummaryFocus) => {
    if (!activeDoc) return;
    const docId = activeDoc.docId;
    setIsSummaryLoading(true);
    setSummaryError(null);

    try {
      const res = await requestStudySummary({ docId, focus });
      if (res.summary) {
        setSummaryByDoc((prev) => ({ ...prev, [docId]: res.summary }));
      }
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'Failed to generate summary.',
      );
    } finally {
      setIsSummaryLoading(false);
    }
  };

  const handleGenerateQuiz = async (
    count: number,
    difficulty: QuizDifficulty,
  ) => {
    if (!activeDoc) return;
    const docId = activeDoc.docId;
    setIsQuizLoading(true);
    setQuizError(null);

    try {
      const res = await requestStudyQuiz({
        docId,
        numQuestions: count,
        difficulty,
      });
      if (res.quiz) {
        setQuizByDoc((prev) => ({ ...prev, [docId]: res.quiz }));
      }
    } catch (err) {
      setQuizError(
        err instanceof Error ? err.message : 'Failed to generate quiz.',
      );
    } finally {
      setIsQuizLoading(false);
    }
  };

  const handleQuickSummarize = () => {
    setActiveSection('summaries');
    if (activeDoc && !summaryByDoc[activeDoc.docId]) {
      void handleGenerateSummary(summaryFocus);
    }
  };

  const handleQuickQuiz = () => {
    setActiveSection('quiz');
    if (activeDoc && !quizByDoc[activeDoc.docId]) {
      void handleGenerateQuiz(quizCount, quizDifficulty);
    }
  };

  const currentMessages = activeDoc ? chatByDoc[activeDoc.docId] ?? [] : [];
  const currentSummary = activeDoc ? summaryByDoc[activeDoc.docId] ?? null : null;
  const currentQuiz = activeDoc ? quizByDoc[activeDoc.docId] ?? null : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex bg-slate-50 text-slate-900">
        <Sidebar
          activeSection={activeSection}
          onNavigate={setActiveSection}
          activeDoc={activeDoc}
          hasSummary={Boolean(currentSummary)}
          hasQuiz={Boolean(currentQuiz)}
          chatCount={currentMessages.length}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs px-4 sm:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="font-medium text-slate-500 whitespace-nowrap">
                  StudyMate AI
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  /
                </span>
                <span className="font-semibold text-slate-900 truncate">
                  {SECTION_LABELS[activeSection]}
                </span>
              </div>
            </div>

            <input
              ref={headerFileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleUploadFile(file);
                }
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => headerFileInputRef.current?.click()}
              disabled={isUploading}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{isUploading ? 'Uploading...' : 'Upload PDF'}</span>
            </button>
          </header>

          <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeSection === 'dashboard' && (
                  <DashboardPage
                    activeDoc={activeDoc}
                    documents={documents}
                    hasSummary={Boolean(currentSummary)}
                    hasQuiz={Boolean(currentQuiz)}
                    chatCount={currentMessages.length}
                    isUploading={isUploading}
                    uploadError={uploadError}
                    onUploadFile={handleUploadFile}
                    onSelectDocument={handleSelectDocument}
                    onDeleteDocument={handleDeleteDocument}
                    onClearError={() => setUploadError(null)}
                    onNavigate={setActiveSection}
                    onQuickSummarize={handleQuickSummarize}
                    onQuickQuiz={handleQuickQuiz}
                  />
                )}

                {activeSection === 'chat' && (
                  <ChatPage
                    activeDoc={activeDoc}
                    messages={currentMessages}
                    isSending={isChatSending}
                    onSendMessage={handleSendChat}
                    onClearChat={handleClearChat}
                    onNavigate={setActiveSection}
                    onTriggerUpload={() => headerFileInputRef.current?.click()}
                  />
                )}

                {activeSection === 'summaries' && (
                  <SummariesPage
                    activeDoc={activeDoc}
                    summary={currentSummary}
                    focus={summaryFocus}
                    isLoading={isSummaryLoading}
                    error={summaryError}
                    onChangeFocus={setSummaryFocus}
                    onGenerateSummary={handleGenerateSummary}
                    onTriggerUpload={() => headerFileInputRef.current?.click()}
                  />
                )}

                {activeSection === 'quiz' && (
                  <QuizPage
                    activeDoc={activeDoc}
                    quiz={currentQuiz}
                    numQuestions={quizCount}
                    difficulty={quizDifficulty}
                    isLoading={isQuizLoading}
                    error={quizError}
                    onChangeNumQuestions={setQuizCount}
                    onChangeDifficulty={setQuizDifficulty}
                    onGenerateQuiz={handleGenerateQuiz}
                    onTriggerUpload={() => headerFileInputRef.current?.click()}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
