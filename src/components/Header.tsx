import { RefreshCw, Smartphone, Sun, Moon } from 'lucide-react';
import { CarProfileMain } from '../types';
import { formatKm } from '../utils/format';

interface HeaderProps {
  car: CarProfileMain;
  syncing: boolean;
  demoMode: boolean;
  standalone: boolean;
  theme: 'dark' | 'light';
  onRefresh: () => void;
  onToggleTheme: () => void;
  onAddToHomeScreen: () => void;
}

export function Header({
  car,
  syncing,
  demoMode,
  standalone,
  theme,
  onRefresh,
  onToggleTheme,
  onAddToHomeScreen,
}: HeaderProps) {
  const title = [car.brand, car.model].filter(Boolean).join(' ') || 'АвтоУчёт KZ';

  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl bg-[var(--bg-primary)]/90 border-b border-[var(--border-subtle)] px-4 safe-header-pt pb-2.5">
      <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="./apple-touch-icon.png?v=3"
            alt="Chery Tiggo 7"
            className="w-9 h-9 rounded-full object-cover ring-2 ring-[var(--border-highlight)] shadow-md shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[15px] font-semibold truncate leading-tight">{title}</h1>
              {demoMode && (
                <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-400 shrink-0">
                  Демо
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
              {car.odometer > 0 ? <span>{formatKm(car.odometer)}</span> : <span>Пробег не указан</span>}
              {car.plate && (
                <>
                  <span className="opacity-40">•</span>
                  <span className="font-medium tracking-wide">{car.plate}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!standalone && (
            <button
              type="button"
              onClick={onAddToHomeScreen}
              className="w-9 h-9 rounded-full app-icon-btn flex items-center justify-center text-[var(--accent)] active:scale-95 transition"
              aria-label="Вывести иконку на экран iPhone"
              title="Вывести иконку на экран iPhone"
            >
              <Smartphone className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-9 h-9 rounded-full app-icon-btn flex items-center justify-center text-[var(--text-secondary)] active:scale-95 transition"
            aria-label="Переключить тему"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={syncing}
            className="w-9 h-9 rounded-full app-icon-btn flex items-center justify-center text-[var(--text-secondary)] active:scale-95 transition disabled:opacity-50"
            aria-label="Синхронизировать"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin text-[var(--accent)]' : ''}`} />
          </button>
        </div>
      </div>
    </header>
  );
}
