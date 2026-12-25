import type { Child } from '../data/schema';

export type DashboardTab = 'TRAINING_PLAN' | 'TESTS' | 'PROGRESS' | 'STUDY_INFO';

interface DashboardSidebarProps {
  child: Child;
  activeTab: DashboardTab;
  studyMode: boolean;
  supervisorEmail?: string | null;
  onSelectTab: (tab: DashboardTab) => void;
  onChangeChild: () => void;
  onLogout: () => void;
}

export default function DashboardSidebar({
  child,
  activeTab,
  studyMode,
  supervisorEmail,
  onSelectTab,
  onChangeChild,
  onLogout,
}: DashboardSidebarProps) {
  return (
    <aside className="w-64 bg-slate-900 text-white flex flex-col p-6">
      <div className="flex items-center gap-3 mb-10">
        <span className="text-3xl">🧠</span>
        <h1 className="text-xl font-bold leading-tight">
          Focus
          <br />
          Dashboard
        </h1>
      </div>

      <nav className="flex-1 space-y-2">
        <NavTabButton
          active={activeTab === 'TRAINING_PLAN'}
          onClick={() => onSelectTab('TRAINING_PLAN')}
          label="🗓️ 5-Tage Plan"
        />
        <NavTabButton
          active={activeTab === 'TESTS'}
          onClick={() => onSelectTab('TESTS')}
          label={studyMode ? '🔒 Einzeltests' : '📋 Einzeltests'}
        />
        <NavTabButton
          active={activeTab === 'PROGRESS'}
          onClick={() => onSelectTab('PROGRESS')}
          label="📊 Fortschritt"
        />
        <NavTabButton
          active={activeTab === 'STUDY_INFO'}
          onClick={() => onSelectTab('STUDY_INFO')}
          label="📖 Studie & Ziel"
        />
      </nav>

      <div className="mt-auto pt-6 border-t border-slate-800 space-y-3">
        <div className="text-sm font-medium text-slate-300">
          👤 {child.displayName}
          <span className="block text-xs text-slate-500 mt-0.5">{child.ageGroup} Jahre</span>
        </div>
        <button
          onClick={onChangeChild}
          className="w-full bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors py-2 rounded-lg text-sm font-medium border border-slate-700"
        >
          Kind wechseln
        </button>
        <div className="text-xs text-slate-500 truncate" title={supervisorEmail ?? undefined}>
          {supervisorEmail}
        </div>
        <button
          onClick={onLogout}
          className="w-full bg-slate-800 hover:bg-red-900/50 text-slate-300 hover:text-red-400 transition-colors py-2 rounded-lg text-sm font-medium border border-slate-700 hover:border-red-900/50"
        >
          Logout
        </button>
      </div>
    </aside>
  );
}

function NavTabButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={`w-full text-left px-4 py-3 rounded-lg transition-colors font-medium focus:outline-none focus:ring-2 focus:ring-purple-400 ${
        active ? 'bg-purple-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
      }`}
    >
      {label}
    </button>
  );
}
