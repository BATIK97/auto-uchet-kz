import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Fuel, Gauge, QrCode, TrendingUp } from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP } from '../constants/categories';
import { CategoryId, Expense, MaintenanceItem, PeriodFilter } from '../types';
import {
  calculateCostPerKm,
  calculateFuelMetrics,
  evaluateMaintenance,
  filterExpensesByPeriod,
  formatDateRu,
  formatKm,
  formatNumber,
  formatShortMonth,
  formatTenge,
} from '../utils/format';
import { hapticSelection } from '../utils/telegram';
import { CategoryIcon } from './CategoryIcon';

interface DashboardTabProps {
  expenses: Expense[];
  maintenance: MaintenanceItem[];
  currentOdometer: number;
  onQuickAdd: (category?: CategoryId, openQr?: boolean) => void;
  onOpenMaintenance: () => void;
  onSelectExpense: (expense: Expense) => void;
}

export function DashboardTab({
  expenses,
  maintenance,
  currentOdometer,
  onQuickAdd,
  onOpenMaintenance,
  onSelectExpense,
}: DashboardTabProps) {
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [chartMode, setChartMode] = useState<'monthly' | 'fuel'>('monthly');
  const [selectedCat, setSelectedCat] = useState<CategoryId | null>(null);

  const filtered = useMemo(() => filterExpensesByPeriod(expenses, period), [expenses, period]);
  const totalAmount = useMemo(() => filtered.reduce((s, e) => s + e.amount, 0), [filtered]);
  const fuelMetrics = useMemo(() => calculateFuelMetrics(expenses), [expenses]);
  const { costPerKm, distance } = useMemo(() => calculateCostPerKm(filtered), [filtered]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<CategoryId, number>();
    for (const e of filtered) {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    }
    return CATEGORIES.map((c) => ({
      ...c,
      amount: map.get(c.id) || 0,
      percent: totalAmount > 0 ? ((map.get(c.id) || 0) / totalAmount) * 100 : 0,
    }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [filtered, totalAmount]);

  const monthlyBars = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      if (!e.date || e.date.length < 7) continue;
      const ym = e.date.slice(0, 7);
      map.set(ym, (map.get(ym) || 0) + e.amount);
    }
    const sorted = Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6);
    const maxVal = sorted.reduce((m, [, v]) => Math.max(m, v), 1);
    return sorted.map(([ym, value]) => ({
      ym,
      label: formatShortMonth(ym),
      value,
      heightPct: Math.max(8, Math.round((value / maxVal) * 100)),
    }));
  }, [expenses]);

  const urgentItems = useMemo(() => {
    return maintenance
      .filter((m) => m.active)
      .map((m) => ({ item: m, eval: evaluateMaintenance(m, currentOdometer) }))
      .filter((x) => x.eval.status === 'overdue' || x.eval.status === 'warning')
      .sort((a, b) => (a.eval.status === 'overdue' ? -1 : 1) - (b.eval.status === 'overdue' ? -1 : 1));
  }, [maintenance, currentOdometer]);

  const donutSegments = useMemo(() => {
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return categoryBreakdown.map((c) => {
      const length = (c.percent / 100) * circumference;
      const seg = {
        ...c,
        radius,
        circumference,
        dasharray: `${Math.max(0, length - 2)} ${circumference}`,
        dashoffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [categoryBreakdown]);

  const activeCategoryMeta = selectedCat
    ? categoryBreakdown.find((c) => c.id === selectedCat) || null
    : null;

  const recentExpenses = useMemo(() => expenses.slice(0, 4), [expenses]);

  return (
    <div className="space-y-4">
      <div className="app-card p-1 rounded-2xl grid grid-cols-3 gap-1">
        {(
          [
            { id: 'month', label: 'Месяц' },
            { id: 'year', label: 'Год' },
            { id: 'all', label: 'Всё время' },
          ] as { id: PeriodFilter; label: string }[]
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              hapticSelection();
              setPeriod(p.id);
              setSelectedCat(null);
            }}
            className={`py-2 rounded-xl text-xs font-semibold transition ${
              period === p.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <section className="rounded-3xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white p-5 shadow-lg shadow-blue-900/25">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-blue-100/80 font-medium">
              {period === 'month'
                ? 'Расходы за этот месяц'
                : period === 'year'
                  ? 'Расходы за текущий год'
                  : 'Расходы за всё время'}
            </p>
            <div className="text-3xl font-bold tracking-tight mt-1 tabular-nums">
              {formatTenge(totalAmount)}
            </div>
            <p className="text-xs text-blue-100/75 mt-1 tabular-nums">
              {filtered.length} {filtered.length === 1 ? 'запись' : filtered.length < 5 ? 'записи' : 'записей'}
              {distance > 0 ? ` • пробег ${formatKm(distance)}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onQuickAdd('fuel', true)}
            className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/20 backdrop-blur-sm text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition shrink-0"
          >
            <QrCode className="w-4 h-4" />
            Чек QR
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4 pt-3.5 border-t border-white/15">
          <div>
            <div className="flex items-center gap-1 text-[11px] text-blue-100/75">
              <Fuel className="w-3.5 h-3.5" />
              Расход
            </div>
            <div className="text-sm font-bold mt-0.5 tabular-nums">
              {fuelMetrics.displayAvg ? `${formatNumber(fuelMetrics.displayAvg, 1)} л` : '—'}
            </div>
            <div className="text-[10px] text-blue-100/65">
              {fuelMetrics.displayAvg ? (fuelMetrics.isExact ? 'полный бак / 100' : 'средн. / 100 км') : 'нужно 2 полн. бака'}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1 text-[11px] text-blue-100/75">
              <TrendingUp className="w-3.5 h-3.5" />
              Цена 1 км
            </div>
            <div className="text-sm font-bold mt-0.5 tabular-nums">
              {costPerKm ? `${formatNumber(costPerKm, 1)} ₸` : '—'}
            </div>
            <div className="text-[10px] text-blue-100/65">стоимость владения</div>
          </div>

          <div>
            <div className="flex items-center gap-1 text-[11px] text-blue-100/75">
              <Gauge className="w-3.5 h-3.5" />
              АЗС ср.
            </div>
            <div className="text-sm font-bold mt-0.5 tabular-nums">
              {fuelMetrics.avgPricePerLiter > 0 ? `${fuelMetrics.avgPricePerLiter} ₸/л` : '—'}
            </div>
            <div className="text-[10px] text-blue-100/65">
              {fuelMetrics.totalLiters > 0 ? `${formatNumber(fuelMetrics.totalLiters, 0)} л всего` : 'нет заправок'}
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={() => onQuickAdd('fuel')} className="app-card rounded-2xl p-3 flex flex-col items-center gap-1.5 active:scale-96 transition">
          <span className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center">
            <CategoryIcon category="fuel" className="w-4.5 h-4.5" />
          </span>
          <span className="text-xs font-medium">+ Заправка</span>
        </button>
        <button type="button" onClick={() => onQuickAdd('parts')} className="app-card rounded-2xl p-3 flex flex-col items-center gap-1.5 active:scale-96 transition">
          <span className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center">
            <CategoryIcon category="parts" className="w-4.5 h-4.5" />
          </span>
          <span className="text-xs font-medium">+ Запчасти</span>
        </button>
        <button type="button" onClick={() => onQuickAdd('toll')} className="app-card rounded-2xl p-3 flex flex-col items-center gap-1.5 active:scale-96 transition">
          <span className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-400 flex items-center justify-center">
            <CategoryIcon category="toll" className="w-4.5 h-4.5" />
          </span>
          <span className="text-xs font-medium">+ Дороги</span>
        </button>
      </div>

      {urgentItems.length > 0 && (
        <button
          type="button"
          onClick={onOpenMaintenance}
          className="w-full text-left app-card rounded-2xl p-3.5 border-amber-500/35 bg-amber-500/8 flex items-center justify-between gap-3 active:scale-[0.99] transition"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${urgentItems[0].eval.status === 'overdue' ? 'text-rose-500' : 'text-amber-400'}`} />
            <div className="min-w-0">
              <div className="text-xs font-semibold">
                {urgentItems[0].eval.status === 'overdue' ? 'Требует обслуживания' : 'Скоро по регламенту ТО'}
                {urgentItems.length > 1 ? ` (+${urgentItems.length - 1})` : ''}
              </div>
              <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                {urgentItems[0].item.name}
                {urgentItems[0].eval.remKm !== null
                  ? ` • ${urgentItems[0].eval.remKm <= 0 ? `перепробег ${formatKm(Math.abs(urgentItems[0].eval.remKm))}` : `осталось ${formatKm(urgentItems[0].eval.remKm)}`}`
                  : urgentItems[0].eval.remDays !== null
                    ? ` • ${urgentItems[0].eval.remDays <= 0 ? `просрочено ${Math.abs(urgentItems[0].eval.remDays)} дн.` : `осталось ${urgentItems[0].eval.remDays} дн.`}`
                    : ''}
              </div>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
        </button>
      )}

      <section className="app-card rounded-2xl p-4">
        <h2 className="text-sm font-semibold mb-3">Структура расходов</h2>
        {categoryBreakdown.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] text-center py-6">За выбранный период расходов пока нет</p>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative w-36 h-36 shrink-0">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                <circle cx="70" cy="70" r="54" fill="none" stroke="var(--bg-elevated)" strokeWidth="16" />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.id}
                    cx="70"
                    cy="70"
                    r={seg.radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={selectedCat === seg.id ? 20 : 16}
                    strokeDasharray={seg.dasharray}
                    strokeDashoffset={seg.dashoffset}
                    strokeLinecap="butt"
                    className="transition-all duration-200 cursor-pointer"
                    onClick={() => setSelectedCat(selectedCat === seg.id ? null : seg.id)}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                <span className="text-[10px] text-[var(--text-secondary)] truncate max-w-full">
                  {activeCategoryMeta ? activeCategoryMeta.shortLabel : 'Всего'}
                </span>
                <span className="text-xs font-bold tabular-nums mt-0.5">
                  {formatTenge(activeCategoryMeta ? activeCategoryMeta.amount : totalAmount)}
                </span>
                {activeCategoryMeta && (
                  <span className="text-[10px] text-blue-400 font-semibold tabular-nums">
                    {Math.round(activeCategoryMeta.percent)}%
                  </span>
                )}
              </div>
            </div>

            <div className="w-full space-y-2">
              {categoryBreakdown.slice(0, 6).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCat(selectedCat === c.id ? null : c.id)}
                  className={`w-full flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg transition ${selectedCat === c.id ? 'bg-[var(--bg-elevated)]' : ''}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="truncate">{c.shortLabel}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-semibold">{formatTenge(c.amount)}</span>
                    <span className="text-[11px] text-[var(--text-secondary)] w-8 text-right">{Math.round(c.percent)}%</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="app-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold">Динамика</h2>
          <div className="flex bg-[var(--bg-elevated)] p-0.5 rounded-xl text-[11px]">
            <button
              type="button"
              onClick={() => setChartMode('monthly')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${chartMode === 'monthly' ? 'bg-blue-600 text-white' : 'text-[var(--text-secondary)]'}`}
            >
              Траты (₸)
            </button>
            <button
              type="button"
              onClick={() => setChartMode('fuel')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${chartMode === 'fuel' ? 'bg-blue-600 text-white' : 'text-[var(--text-secondary)]'}`}
            >
              л/100 км
            </button>
          </div>
        </div>

        {chartMode === 'monthly' ? (
          monthlyBars.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] text-center py-6">Нет данных для графика</p>
          ) : (
            <div className="flex items-end justify-between gap-2 h-36 pt-5">
              {monthlyBars.map((b) => (
                <div key={b.ym} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                    {b.value >= 1000 ? `${Math.round(b.value / 1000)}к` : Math.round(b.value)}
                  </span>
                  <div className="w-full max-w-[36px] bg-[var(--bg-elevated)] rounded-t-lg flex items-end h-24 overflow-hidden">
                    <div className="w-full bg-gradient-to-t from-blue-600 to-blue-400 rounded-t-lg transition-all duration-300" style={{ height: `${b.heightPct}%` }} />
                  </div>
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">{b.label}</span>
                </div>
              ))}
            </div>
          )
        ) : fuelMetrics.points.length < 2 ? (
          <p className="text-xs text-[var(--text-secondary)] text-center py-6">
            Для графика расхода нужно минимум 2 заправки с отметкой «Полный бак» и указанным пробегом
          </p>
        ) : (
          <FuelSparkline points={fuelMetrics.points.slice(-8)} />
        )}
      </section>

      {recentExpenses.length > 0 && (
        <section className="app-card rounded-2xl p-4">
          <h2 className="text-sm font-semibold mb-2.5">Последние операции</h2>
          <div className="divide-y divide-[var(--border-subtle)]">
            {recentExpenses.map((e) => {
              const cat = CATEGORY_MAP[e.category] || CATEGORY_MAP.other;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onSelectExpense(e)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left active:opacity-75 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-xl ${cat.bgClass} ${cat.textClass} flex items-center justify-center shrink-0`}>
                      <CategoryIcon category={e.category} className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{e.title || cat.label}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5 tabular-nums">
                        {formatDateRu(e.date)}
                        {e.vendor ? ` • ${e.vendor}` : ''}
                        {e.category === 'fuel' && e.liters > 0 ? ` • ${e.liters} л` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-xs font-bold">{formatTenge(e.amount)}</div>
                    {e.consumption > 0 && (
                      <div className="text-[10px] text-emerald-400 font-medium">{formatNumber(e.consumption, 1)} л/100</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function FuelSparkline({ points }: { points: { date: string; odometer: number; consumption: number }[] }) {
  const width = 320;
  const height = 128;
  const padX = 24;
  const padY = 22;

  const vals = points.map((p) => p.consumption);
  const minV = Math.floor(Math.min(...vals) - 0.8);
  const maxV = Math.ceil(Math.max(...vals) + 0.8);
  const range = Math.max(1, maxV - minV);

  const coords = points.map((p, idx) => {
    const x = padX + (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((p.consumption - minV) / range) * (height - padY * 2);
    return { ...p, x, y };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36">
        <defs>
          <linearGradient id="fuelGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#fuelGrad)" />
        <path d={linePath} fill="none" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="4" fill="#10B981" stroke="var(--bg-card)" strokeWidth="2" />
            <text x={c.x} y={c.y - 9} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--text-primary)">
              {c.consumption.toFixed(1)}
            </text>
            <text x={c.x} y={height - 5} textAnchor="middle" fontSize="9" fill="var(--text-secondary)">
              {c.date.slice(5).replace('-', '.')}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
