import { Expense, MaintenanceEval, MaintenanceItem, PeriodFilter } from '../types';

export function formatTenge(amount: number, showSign = false): string {
  const rounded = Math.round(amount || 0);
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  const sign = rounded < 0 ? '−' : showSign && rounded > 0 ? '+' : '';
  return `${sign}${formatted}\u00A0₸`;
}

export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '0';
  const fixed = decimals > 0 ? value.toFixed(decimals) : Math.round(value).toString();
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  return decPart ? `${formattedInt},${decPart}` : formattedInt;
}

export function formatKm(km: number): string {
  return `${formatNumber(Math.round(km || 0))}\u00A0км`;
}

export function getTodayISO(): string {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const kz = new Date(utcMs + 5 * 3600000);
  const y = kz.getFullYear();
  const m = String(kz.getMonth() + 1).padStart(2, '0');
  const d = String(kz.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateRu(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const mIdx = Number(parts[1]) - 1;
  return `${Number(parts[2])} ${months[mIdx] || parts[1]} ${parts[0]}`;
}

export function formatMonthTitle(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-');
  const months = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
  ];
  const mIdx = Number(m) - 1;
  return `${months[mIdx] || m} ${y}`;
}

export function formatShortMonth(yyyyMm: string): string {
  const [, m] = yyyyMm.split('-');
  const months = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  return months[Number(m) - 1] || m;
}

export function filterExpensesByPeriod(expenses: Expense[], period: PeriodFilter): Expense[] {
  if (period === 'all') return expenses;
  const today = getTodayISO();
  const prefix = period === 'month' ? today.slice(0, 7) : today.slice(0, 4);
  return expenses.filter((e) => e.date.startsWith(prefix));
}

export function calculateFuelMetrics(expenses: Expense[]) {
  const fuel = expenses
    .filter((e) => e.category === 'fuel')
    .slice()
    .sort((a, b) => {
      if (a.odometer > 0 && b.odometer > 0 && a.odometer !== b.odometer) {
        return a.odometer - b.odometer;
      }
      return a.date.localeCompare(b.date);
    });

  const fullToFullPoints: { date: string; odometer: number; consumption: number }[] = [];
  let prevFullOdo = 0;
  let accLiters = 0;

  for (const f of fuel) {
    if (prevFullOdo > 0) {
      accLiters += f.liters;
      if (f.fullTank && f.odometer > prevFullOdo && accLiters > 0) {
        const dist = f.odometer - prevFullOdo;
        if (dist >= 10) {
          const val = Math.round(((accLiters / dist) * 100) * 100) / 100;
          if (val >= 1 && val <= 60) {
            fullToFullPoints.push({ date: f.date, odometer: f.odometer, consumption: val });
          }
        }
        prevFullOdo = f.odometer;
        accLiters = 0;
      } else if (f.fullTank && f.odometer > 0) {
        prevFullOdo = f.odometer;
        accLiters = 0;
      }
    } else if (f.fullTank && f.odometer > 0) {
      prevFullOdo = f.odometer;
      accLiters = 0;
    }
  }

  const exactAvg =
    fullToFullPoints.length > 0
      ? Math.round(
          (fullToFullPoints.reduce((s, p) => s + p.consumption, 0) / fullToFullPoints.length) * 10
        ) / 10
      : null;

  const withOdo = fuel.filter((f) => f.odometer > 0);
  let overallAvg: number | null = null;
  if (withOdo.length >= 2) {
    const firstOdo = withOdo[0].odometer;
    const lastOdo = withOdo[withOdo.length - 1].odometer;
    const dist = lastOdo - firstOdo;
    const litersAfterFirst = withOdo.slice(1).reduce((s, f) => s + f.liters, 0);
    if (dist >= 50 && litersAfterFirst > 0) {
      const val = Math.round(((litersAfterFirst / dist) * 100) * 10) / 10;
      if (val >= 1 && val <= 60) {
        overallAvg = val;
      }
    }
  }

  const totalLiters = fuel.reduce((s, f) => s + f.liters, 0);
  const totalFuelAmount = fuel.reduce((s, f) => s + f.amount, 0);
  const avgPricePerLiter = totalLiters > 0 ? Math.round(totalFuelAmount / totalLiters) : 0;

  return {
    exactAvg,
    overallAvg,
    displayAvg: exactAvg ?? overallAvg,
    isExact: exactAvg !== null,
    points: fullToFullPoints,
    totalLiters: Math.round(totalLiters * 10) / 10,
    avgPricePerLiter,
  };
}

export function calculateCostPerKm(expenses: Expense[]): { costPerKm: number | null; distance: number } {
  const withOdo = expenses.filter((e) => e.odometer > 0).map((e) => e.odometer);
  if (withOdo.length < 2) return { costPerKm: null, distance: 0 };
  const minOdo = Math.min(...withOdo);
  const maxOdo = Math.max(...withOdo);
  const distance = maxOdo - minOdo;
  if (distance < 50) return { costPerKm: null, distance };
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  return {
    costPerKm: Math.round((total / distance) * 10) / 10,
    distance,
  };
}

export function evaluateMaintenance(
  item: MaintenanceItem,
  currentKm: number,
  todayISO = getTodayISO()
): MaintenanceEval {
  let remKm: number | null = null;
  let nextKm: number | null = null;
  let kmProgress = 0;

  if (item.intervalKm > 0 && currentKm > 0) {
    nextKm = item.lastKm + item.intervalKm;
    remKm = nextKm - currentKm;
    const usedKm = Math.max(0, currentKm - item.lastKm);
    kmProgress = Math.min(100, Math.round((usedKm / item.intervalKm) * 100));
  }

  let remDays: number | null = null;
  let nextDate: string | null = null;
  let timeProgress = 0;

  if (item.intervalMonths > 0 && item.lastDate) {
    const [y, m, d] = item.lastDate.split('-').map(Number);
    const [ty, tm, td] = todayISO.split('-').map(Number);
    if (y && m && d && ty && tm && td) {
      const start = new Date(y, m - 1, d, 12, 0, 0);
      const next = new Date(y, m - 1 + item.intervalMonths, d, 12, 0, 0);
      const today = new Date(ty, tm - 1, td, 12, 0, 0);

      const ny = next.getFullYear();
      const nm = String(next.getMonth() + 1).padStart(2, '0');
      const nd = String(next.getDate()).padStart(2, '0');
      nextDate = `${ny}-${nm}-${nd}`;

      remDays = Math.round((next.getTime() - today.getTime()) / 86400000);
      const totalDays = Math.max(1, Math.round((next.getTime() - start.getTime()) / 86400000));
      const elapsedDays = Math.max(0, Math.round((today.getTime() - start.getTime()) / 86400000));
      timeProgress = Math.min(100, Math.round((elapsedDays / totalDays) * 100));
    }
  }

  let status: 'overdue' | 'warning' | 'ok' = 'ok';
  if ((remKm !== null && remKm <= 0) || (remDays !== null && remDays <= 0)) {
    status = 'overdue';
  } else if (
    (remKm !== null && remKm <= (item.warnKm || 500)) ||
    (remDays !== null && remDays <= (item.warnDays || 14))
  ) {
    status = 'warning';
  }

  const progress = Math.max(kmProgress, timeProgress);
  return { status, remKm, remDays, nextKm, nextDate, progress };
}
