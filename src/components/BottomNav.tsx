import { BarChart3, CarFront, History, Plus, Wrench } from 'lucide-react';
import { TabId } from '../types';
import { hapticImpact, hapticSelection } from '../utils/telegram';

interface BottomNavProps {
  activeTab: TabId;
  urgentMaintenanceCount: number;
  onSelectTab: (tab: TabId) => void;
  onAddExpense: () => void;
}

export function BottomNav({
  activeTab,
  urgentMaintenanceCount,
  onSelectTab,
  onAddExpense,
}: BottomNavProps) {
  const handleTab = (tab: TabId) => {
    if (tab !== activeTab) {
      hapticSelection();
      onSelectTab(tab);
    }
  };

  const handleAdd = () => {
    hapticImpact('medium');
    onAddExpense();
  };

  const tabClass = (tab: TabId) =>
    `flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-xl transition flex-1 relative ${
      activeTab === tab ? 'text-blue-500' : 'text-[var(--text-secondary)]'
    }`;

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 backdrop-blur-xl bg-[var(--bg-card)]/92 border-t border-[var(--border-subtle)] safe-nav-pb pt-1.5 px-2">
      <div className="max-w-lg mx-auto flex items-center justify-between gap-1">
        <button type="button" onClick={() => handleTab('dashboard')} className={tabClass('dashboard')}>
          <BarChart3 className="w-5 h-5" />
          <span className="text-[10px] font-medium">Обзор</span>
        </button>

        <button type="button" onClick={() => handleTab('history')} className={tabClass('history')}>
          <History className="w-5 h-5" />
          <span className="text-[10px] font-medium">История</span>
        </button>

        <button
          type="button"
          onClick={handleAdd}
          aria-label="Добавить расход"
          className="mx-1 -mt-4 w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-600/35 ring-4 ring-[var(--bg-card)] flex items-center justify-center active:scale-92 transition shrink-0"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>

        <button type="button" onClick={() => handleTab('maintenance')} className={tabClass('maintenance')}>
          <div className="relative">
            <Wrench className="w-5 h-5" />
            {urgentMaintenanceCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {urgentMaintenanceCount}
              </span>
            )}
          </div>
          <span className="text-[10px] font-medium">ТО</span>
        </button>

        <button type="button" onClick={() => handleTab('car')} className={tabClass('car')}>
          <CarFront className="w-5 h-5" />
          <span className="text-[10px] font-medium">Авто</span>
        </button>
      </div>
    </nav>
  );
}
