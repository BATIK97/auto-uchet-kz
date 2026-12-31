import { useMemo, useState } from 'react';
import { Download, ExternalLink, ReceiptText, Search, Tag } from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP } from '../constants/categories';
import { CategoryId, Expense } from '../types';
import { exportExpensesToCsv } from '../utils/exportCsv';
import {
  formatDateRu,
  formatKm,
  formatMonthTitle,
  formatNumber,
  formatTenge,
} from '../utils/format';
import { hapticSelection, openExternalUrl } from '../utils/telegram';
import { CategoryIcon } from './CategoryIcon';

interface HistoryTabProps {
  expenses: Expense[];
  carName: string;
  onSelectExpense: (expense: Expense) => void;
}

export function HistoryTab({ expenses, carName, onSelectExpense }: HistoryTabProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<CategoryId | 'all'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      if (!q) return true;
      const haystack = [
        e.title,
        e.vendor,
        e.partNumber,
        e.comment,
        e.fuelType,
        CATEGORY_MAP[e.category]?.label,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [expenses, catFilter, search]);

  const filteredTotal = useMemo(() => filtered.reduce((s, e) => s + e.amount, 0), [filtered]);

  // Группировка по месяцам (YYYY-MM)
  const grouped = useMemo(() => {
    const groups: { ym: string; total: number; items: Expense[] }[] = [];
    const map = new Map<string, { ym: string; total: number; items: Expense[] }>();
    for (const e of filtered) {
      const ym = e.date?.slice(0, 7) || 'Без даты';
      let g = map.get(ym);
      if (!g) {
        g = { ym, total: 0, items: [] };
        map.set(ym, g);
        groups.push(g);
      }
      g.total += e.amount;
      g.items.push(e);
    }
    return groups;
  }, [filtered]);

  return (
    <div className="space-y-3.5">
      {/* Поиск и экспорт */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по названию, АЗС, артикулу..."
            className="w-full app-input rounded-2xl pl-9 pr-3 py-2.5 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => exportExpensesToCsv(filtered, carName)}
          disabled={filtered.length === 0}
          className="h-10.5 px-3 rounded-2xl app-card flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] active:scale-95 transition disabled:opacity-40 shrink-0"
          title="Выгрузить в CSV (Excel)"
        >
          <Download className="w-4 h-4" />
          <span>CSV</span>
        </button>
      </div>

      {/* Фильтр по категориям */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => {
            hapticSelection();
            setCatFilter('all');
          }}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition ${
            catFilter === 'all'
              ? 'app-segment-active'
              : 'app-card text-[var(--text-secondary)]'
          }`}
        >
          Все ({expenses.length})
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              hapticSelection();
              setCatFilter(c.id);
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition flex items-center gap-1.5 ${
              catFilter === c.id
                ? 'app-segment-active'
                : 'app-card text-[var(--text-secondary)]'
            }`}
          >
            <CategoryIcon category={c.id} className="w-3.5 h-3.5" />
            {c.shortLabel}
          </button>
        ))}
      </div>

      {/* Итоговая строка фильтра */}
      {(search || catFilter !== 'all') && (
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] px-1 tabular-nums">
          <span>Найдено: {filtered.length}</span>
          <span className="font-semibold text-[var(--text-primary)]">
            Итого: {formatTenge(filteredTotal)}
          </span>
        </div>
      )}

      {/* Лента расходов */}
      {grouped.length === 0 ? (
        <div className="app-card rounded-2xl p-8 text-center">
          <ReceiptText className="w-10 h-10 text-[var(--text-muted)] mx-auto mb-2" />
          <p className="text-sm font-medium">Записей не найдено</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Нажмите «+» внизу экрана, чтобы добавить первый расход
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((g) => (
            <div key={g.ym} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  {g.ym.includes('-') ? formatMonthTitle(g.ym) : g.ym}
                </h3>
                <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                  {formatTenge(g.total)}
                </span>
              </div>

              <div className="app-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                {g.items.map((e) => {
                  const cat = CATEGORY_MAP[e.category] || CATEGORY_MAP.other;
                  return (
                    <div
                      key={e.id}
                      onClick={() => onSelectExpense(e)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(ev) => ev.key === 'Enter' && onSelectExpense(e)}
                      className="p-3.5 flex items-start justify-between gap-3 active:bg-[var(--bg-elevated)] transition cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full app-well ${cat.textClass} flex items-center justify-center shrink-0 mt-0.5`}
                        >
                          <CategoryIcon category={e.category} className="w-4.5 h-4.5" />
                        </div>

                        <div className="min-w-0">
                          <div className="text-sm font-semibold leading-snug break-words">
                            {e.title || cat.label}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
                            <span>{formatDateRu(e.date)}</span>
                            {e.vendor && <span>• {e.vendor}</span>}
                            {e.odometer > 0 && <span>• {formatKm(e.odometer)}</span>}
                          </div>

                          {/* Топливные детали */}
                          {e.category === 'fuel' && (e.liters > 0 || e.fuelType) && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              {e.fuelType && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-400">
                                  {e.fuelType}
                                </span>
                              )}
                              {e.liters > 0 && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--bg-elevated)] text-[var(--text-secondary)] tabular-nums">
                                  {formatNumber(e.liters, 1)} л
                                  {e.pricePerLiter > 0 ? ` × ${e.pricePerLiter} ₸` : ''}
                                </span>
                              )}
                              {e.fullTank && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md app-pill-accent">
                                  Полный
                                </span>
                              )}
                            </div>
                          )}

                          {/* Артикул детали */}
                          {e.partNumber && (
                            <div className="inline-flex items-center gap-1 mt-1.5 text-[11px] px-2 py-0.5 rounded-md bg-violet-500/12 text-violet-300 font-mono">
                              <Tag className="w-3 h-3" />
                              {e.partNumber}
                            </div>
                          )}

                          {e.comment && (
                            <p className="text-[11px] text-[var(--text-secondary)] mt-1 line-clamp-2">
                              {e.comment}
                            </p>
                          )}

                          {(e.receiptUrl || (e.receiptItemsCount && e.receiptItemsCount > 0)) && (
                            <div className="flex flex-wrap items-center gap-2 mt-1.5">
                              {e.receiptUrl && (
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    openExternalUrl(e.receiptUrl);
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  Электронный чек ОФД
                                </button>
                              )}
                              {e.receiptItemsCount && e.receiptItemsCount > 0 ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md app-well text-[var(--text-secondary)] tabular-nums">
                                  {e.receiptItemsCount} поз.
                                </span>
                              ) : null}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-sm font-bold">{formatTenge(e.amount)}</div>
                        {e.consumption > 0 && (
                          <div className="text-[11px] font-semibold text-[var(--text-secondary)] mt-0.5">
                            {formatNumber(e.consumption, 1)} л/100
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
