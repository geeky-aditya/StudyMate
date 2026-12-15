import {
  BookOpen,
  Calendar,
  FileText,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  X,
} from 'lucide-react';
import type { NavSection, UploadedDocument } from '../types/study';

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  activeDoc: UploadedDocument | null;
  hasSummary: boolean;
  hasQuiz: boolean;
  chatCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Notes & workspace',
    icon: LayoutDashboard,
  },
  {
    id: 'chat',
    label: 'AI Chat',
    description: 'Multi-step agent',
    icon: MessageSquare,
  },
  {
    id: 'summaries',
    label: 'Summaries',
    description: 'Guides & flashcards',
    icon: FileText,
  },
  {
    id: 'quiz',
    label: 'Quiz Generator',
    description: 'Practice MCQs',
    icon: HelpCircle,
  },
  {
    id: 'planner',
    label: 'Study Planner',
    description: 'Schedules & compare',
    icon: Calendar,
  },
];

export function Sidebar({
  activeSection,
  onNavigate,
  activeDoc,
  hasSummary,
  hasQuiz,
  chatCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (section: NavSection) => {
    onNavigate(section);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200/90 px-4 py-5">
      <div>
        <div className="flex items-center justify-between px-2 mb-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-sm">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              StudyMate AI
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Primary" className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all duration-150 ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-400 group-hover:text-blue-600'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold leading-tight whitespace-nowrap">
                    {item.label}
                  </div>
                  <div
                    className={`text-[11px] leading-tight mt-0.5 truncate ${
                      isActive ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {item.description}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5">
        <p className="text-[11px] font-semibold text-slate-500 mb-1.5">
          Active Study Notes
        </p>
        {activeDoc ? (
          <div className="space-y-2">
            <div>
              <p
                className="text-sm font-semibold text-slate-900 truncate"
                title={activeDoc.filename}
              >
                {activeDoc.filename}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                {activeDoc.pageCount}{' '}
                {activeDoc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                {activeDoc.wordCount.toLocaleString()} words
              </p>
            </div>
            <div className="border-t border-slate-200/80 pt-2 text-[11px] text-slate-500 font-mono tabular-nums">
              {chatCount} {chatCount === 1 ? 'message' : 'messages'} ·{' '}
              {hasSummary ? 'Summary ready' : 'No summary'} ·{' '}
              {hasQuiz ? 'Quiz ready' : 'No quiz'}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 leading-relaxed">
            No PDF uploaded yet. Upload study notes on the Dashboard to unlock AI study tools.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-68 max-w-[82vw] h-full shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
