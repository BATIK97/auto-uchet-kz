import { useMemo } from 'react';
import { Bell, CheckCircle2, Clock, Edit3, Plus, Send, Wrench } from 'lucide-react';
import { MaintenanceItem } from '../types';
import { evaluateMaintenance, formatDateRu, formatKm } from '../utils/format';
import { hapticImpact } from '../utils/telegram';

interface MaintenanceTabProps {
  items: MaintenanceItem[];
  currentOdometer: number;
  demoMode: boolean;
  onComplete: (item: MaintenanceItem) => void;
  onEdit: (item: MaintenanceItem) => void;
  onAdd: () => void;
  onTestReminder: () => void;
  testingReminder: boolean;
}

export function MaintenanceTab({
  items,
  currentOdometer,
  demoMode,
  onComplete,
  onEdit,
  onAdd,
  onTestReminder,
  testingReminder,
}: MaintenanceTabProps) {
  const evaluated = useMemo(() => {
    const order = { overdue: 0, warning: 1, ok: 2 };
    return items
      .map((item) => ({ item, eval: evaluateMaintenance(item, currentOdometer) }))
      .sort((a, b) => {
        if (a.item.active !== b.item.active) return a.item.active ? -1 : 1;
        if (order[a.eval.status] !== order[b.eval.status]) {
          return order[a.eval.status] - order[b.eval.status];
        }
        return b.eval.progress - a.eval.progress;
      });
  }, [items, currentOdometer]);

  const counts = useMemo(() => {
    let overdue = 0;
    let warning = 0;
    let ok = 0;
    for (const x of evaluated) {
      if (!x.item.active) continue;
      if (x.eval.status === 'overdue') overdue++;
      else if (x.eval.status === 'warning') warning++;
      else ok++;
    }
    return { overdue, warning, ok };
  }, [evaluated]);

  return (
    <div className="space-y-3.5">
      {/* Сводка статусов */}
      <div className="grid grid-cols-3 gap-2">
        <div className="app-card rounded-2xl p-3 text-center">
          <div className="text-lg font-bold text-rose-500 tabular-nums">{counts.overdue}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">Просрочено</div>
        </div>
        <div className="app-card rounded-2xl p-3 text-center">
          <div className="text-lg font-bold text-amber-400 tabular-nums">{counts.warning}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">Скоро ТО</div>
        </div>
        <div className="app-card rounded-2xl p-3 text-center">
          <div className="text-lg font-bold text-[var(--status-ok-text)] tabular-nums">{counts.ok}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">В норме</div>
        </div>
      </div>

      {/* Информация о субботнем напоминании */}
      <div className="app-card rounded-2xl p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Bell className="w-4.5 h-4.5 text-[var(--accent)] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-xs font-semibold">Напоминания в Telegram</div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Каждую субботу в 19:00 (UTC+5, Казахстан)
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            hapticImpact('light');
            onTestReminder();
          }}
          disabled={testingReminder || demoMode}
          className="px-3 py-1.5 rounded-full app-pill-accent text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition disabled:opacity-40 shrink-0"
          title={demoMode ? 'Доступно после подключения к Telegram-боту' : 'Отправить тест в чат бота'}
        >
          <Send className="w-3.5 h-3.5" />
          {testingReminder ? '...' : 'Тест'}
        </button>
      </div>

      {/* Кнопка добавить пункт */}
      <div className="flex items-center justify-between px-1">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          Регламент и документы
        </h2>
        <button
          type="button"
          onClick={() => {
            hapticImpact('light');
            onAdd();
          }}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] active:opacity-75"
        >
          <Plus className="w-4 h-4" />
          Добавить пункт
        </button>
      </div>

      {/* Карточки ТО */}
      <div className="space-y-2.5">
        {evaluated.map(({ item, eval: st }) => {
          const statusStyle = !item.active
            ? {
                badge: 'bg-slate-500/15 text-slate-400',
                bar: 'bg-slate-500',
                label: 'Отключено',
              }
            : st.status === 'overdue'
              ? {
                  badge: 'bg-rose-500/15 text-rose-400',
                  bar: 'bg-rose-500',
                  label: 'Просрочено',
                }
              : st.status === 'warning'
                ? {
                    badge: 'bg-amber-500/15 text-amber-400',
                    bar: 'bg-amber-400',
                    label: 'Скоро',
                  }
                : {
                    badge: 'bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]',
                    bar: 'bg-[var(--status-ok-bar)]',
                    label: 'В норме',
                  };

          return (
            <div
              key={item.id}
              className={`app-card rounded-2xl p-4 space-y-3 ${!item.active ? 'opacity-60' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold leading-snug">{item.name}</h3>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusStyle.badge}`}>
                      {statusStyle.label}
                    </span>
                  </div>
                  {item.partSpec && (
                    <p className="text-xs text-[var(--text-secondary)] mt-1 break-words">{item.partSpec}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  className="w-8 h-8 rounded-full app-icon-btn flex items-center justify-center text-[var(--text-secondary)] shrink-0 active:scale-95 transition"
                  aria-label="Редактировать"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>

              {/* Прогресс ресурса */}
              {item.active && (
                <div>
                  <div className="h-2 rounded-full app-well overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${statusStyle.bar}`}
                      style={{ width: `${Math.max(4, st.progress)}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mt-2 tabular-nums">
                    <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <Wrench className="w-3.5 h-3.5" />
                      {st.remKm !== null ? (
                        <span className={st.remKm <= 0 ? 'text-rose-400 font-semibold' : ''}>
                          {st.remKm <= 0
                            ? `Перепробег ${formatKm(Math.abs(st.remKm))}`
                            : `Осталось ${formatKm(st.remKm)}`}
                        </span>
                      ) : (
                        <span>По времени</span>
                      )}
                    </div>

                    {st.remDays !== null && (
                      <div className="flex items-center gap-1 text-[var(--text-secondary)]">
                        <Clock className="w-3.5 h-3.5" />
                        <span className={st.remDays <= 0 ? 'text-rose-400 font-semibold' : ''}>
                          {st.remDays <= 0
                            ? `Просрочено ${Math.abs(st.remDays)} дн.`
                            : `Через ${st.remDays} дн.`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Нижняя строка: прошлое ТО и кнопка «Выполнено» */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Прошлое:{' '}
                  {item.lastDate ? formatDateRu(item.lastDate) : '—'}
                  {item.intervalKm > 0 && item.lastKm > 0 ? ` • ${formatKm(item.lastKm)}` : ''}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    hapticImpact('medium');
                    onComplete(item);
                  }}
                  className="px-3.5 py-1.5 rounded-full app-btn-primary text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Выполнено
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
