import {
  AppSettings,
  AppState,
  CarProfile,
  Expense,
  MaintenanceItem,
  ReceiptFetchResult,
  ReceiptItem,
} from '../types';
import { getTelegramWebApp, isInsideTelegram } from '../utils/telegram';
import { createDemoState } from './mockData';

const CACHE_KEY = 'auto_uchet_kz_cache_v1';
const DEMO_KEY = 'auto_uchet_kz_demo_v1';
const API_URL_KEY = 'auto_uchet_kz_api_url_v1';
const ACCESS_KEY_STORAGE = 'auto_uchet_kz_access_key_v1';
const API_COOKIE = 'auto_uchet_api';
const KEY_COOKIE = 'auto_uchet_key';

function getCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const prefix = name + '=';
  const parts = document.cookie.split(';');
  for (const raw of parts) {
    const p = raw.trim();
    if (p.startsWith(prefix)) {
      try {
        return decodeURIComponent(p.slice(prefix.length));
      } catch {
        return p.slice(prefix.length);
      }
    }
  }
  return '';
}

function setCookie(name: string, value: string) {
  if (typeof document === 'undefined') return;
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  if (!value) {
    document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax${secure}`;
  } else {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax${secure}`;
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches);
}

export function resolveApiUrl(): string {
  // 1) Query-параметр ?api=... (передаётся из кнопки бота или /iphone ссылки)
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('api');
    if (fromQuery && /^https:\/\/script\.google\.com\//i.test(fromQuery)) {
      const cleaned = fromQuery.trim();
      localStorage.setItem(API_URL_KEY, cleaned);
      setCookie(API_COOKIE, cleaned);
      return cleaned;
    }
  }
  // 2) Переменная сборки VITE_API_URL
  const envUrl = (import.meta.env.VITE_API_URL || '').trim();
  if (envUrl) return envUrl;

  // 3) localStorage или Cookie (переносится из Safari в iOS Home Screen PWA)
  if (typeof window !== 'undefined') {
    const fromLs = (localStorage.getItem(API_URL_KEY) || '').trim();
    if (fromLs) {
      setCookie(API_COOKIE, fromLs);
      return fromLs;
    }
    const fromCookie = getCookie(API_COOKIE).trim();
    if (fromCookie) {
      localStorage.setItem(API_URL_KEY, fromCookie);
      return fromCookie;
    }
  }
  return '';
}

export function resolveAccessKey(): string {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = (params.get('key') || '').trim();
    if (fromQuery.length >= 16) {
      localStorage.setItem(ACCESS_KEY_STORAGE, fromQuery);
      setCookie(KEY_COOKIE, fromQuery);
      return fromQuery;
    }
    const fromLs = (localStorage.getItem(ACCESS_KEY_STORAGE) || '').trim();
    if (fromLs) {
      setCookie(KEY_COOKIE, fromLs);
      return fromLs;
    }
    const fromCookie = getCookie(KEY_COOKIE).trim();
    if (fromCookie) {
      localStorage.setItem(ACCESS_KEY_STORAGE, fromCookie);
      return fromCookie;
    }
  }
  return '';
}

export function saveCustomApiUrl(url: string) {
  const cleaned = url.trim();
  if (cleaned) {
    localStorage.setItem(API_URL_KEY, cleaned);
    setCookie(API_COOKIE, cleaned);
  } else {
    localStorage.removeItem(API_URL_KEY);
    setCookie(API_COOKIE, '');
  }
}

export function saveAccessKey(key: string) {
  const cleaned = key.trim();
  if (cleaned) {
    localStorage.setItem(ACCESS_KEY_STORAGE, cleaned);
    setCookie(KEY_COOKIE, cleaned);
  } else {
    localStorage.removeItem(ACCESS_KEY_STORAGE);
    setCookie(KEY_COOKIE, '');
  }
}

export function applyConnectionString(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    const apiParam = u.searchParams.get('api');
    const keyParam = u.searchParams.get('key');
    if (apiParam) saveCustomApiUrl(apiParam);
    if (keyParam) saveAccessKey(keyParam);
    return Boolean(apiParam || keyParam);
  } catch {
    if (trimmed.length >= 16 && !trimmed.includes(' ')) {
      saveAccessKey(trimmed);
      return true;
    }
    return false;
  }
}

export function isDemoMode(): boolean {
  const url = resolveApiUrl();
  if (!url) return true;
  if (isInsideTelegram()) return false;
  if (resolveAccessKey().length >= 16) return false;
  return true;
}

export function loadCachedState(): AppState | null {
  try {
    const key = isDemoMode() ? DEMO_KEY : CACHE_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as AppState;
  } catch {
    return null;
  }
}

export function saveCachedState(state: AppState) {
  try {
    const key = isDemoMode() ? DEMO_KEY : CACHE_KEY;
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function getDemoState(): AppState {
  const cached = loadCachedState();
  if (cached) return cached;
  const fresh = createDemoState();
  saveCachedState(fresh);
  return fresh;
}

function recomputeDemoFuel(expenses: Expense[]): Expense[] {
  const fuelChrono = expenses
    .filter((e) => e.category === 'fuel')
    .slice()
    .sort((a, b) => {
      if (a.odometer > 0 && b.odometer > 0 && a.odometer !== b.odometer) {
        return a.odometer - b.odometer;
      }
      return a.date.localeCompare(b.date);
    });

  let prevFullOdo = 0;
  let accLiters = 0;
  const consMap = new Map<string, number>();

  for (const f of fuelChrono) {
    let calc = 0;
    if (prevFullOdo > 0) {
      accLiters += f.liters;
      if (f.fullTank && f.odometer > prevFullOdo && accLiters > 0) {
        const dist = f.odometer - prevFullOdo;
        if (dist >= 10) {
          const val = Math.round(((accLiters / dist) * 100) * 100) / 100;
          if (val >= 1 && val <= 60) calc = val;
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
    consMap.set(f.id, calc);
  }

  return expenses
    .map((e) => (e.category === 'fuel' ? { ...e, consumption: consMap.get(e.id) ?? 0 } : { ...e, consumption: 0 }))
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      if (a.odometer !== b.odometer) return b.odometer - a.odometer;
      return a.createdAt < b.createdAt ? 1 : -1;
    });
}

async function callGasApi<T = AppState>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  const apiUrl = resolveApiUrl();
  if (!apiUrl) {
    throw new Error('URL Google Apps Script не указан');
  }

  const tg = getTelegramWebApp();
  const initData = tg?.initData || '';
  const accessKey = initData ? '' : resolveAccessKey();

  // Используем text/plain, чтобы избежать CORS preflight OPTIONS, который не поддерживается GAS
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action,
      initData,
      accessKey,
      data,
    }),
  });

  if (!response.ok) {
    throw new Error(`Ошибка сервера (${response.status})`);
  }

  const json = await response.json();
  if (!json.ok) {
    throw new Error(json.error || 'Неизвестная ошибка сервера');
  }
  return json.data as T;
}

export const api = {
  async getState(): Promise<AppState> {
    if (isDemoMode()) {
      return getDemoState();
    }
    const state = await callGasApi<AppState>('getState');
    saveCachedState(state);
    return state;
  },

  async addExpense(
    expense: Omit<Expense, 'id' | 'consumption' | 'createdAt'>,
    receiptItems?: ReceiptItem[]
  ): Promise<AppState> {
    if (isDemoMode()) {
      const state = getDemoState();
      const newItem: Expense = {
        ...expense,
        id: 'exp_' + Date.now(),
        consumption: 0,
        receiptItemsCount: receiptItems ? receiptItems.length : 0,
        createdAt: new Date().toISOString(),
      };
      const expenses = recomputeDemoFuel([newItem, ...state.expenses]);
      const nextOdo = Math.max(state.carProfile.main.odometer, expense.odometer || 0);
      const nextPrice =
        expense.category === 'fuel' && expense.pricePerLiter > 0
          ? expense.pricePerLiter
          : state.settings.defaultFuelPrice;
      const nextState: AppState = {
        ...state,
        expenses,
        carProfile: {
          ...state.carProfile,
          main: { ...state.carProfile.main, odometer: nextOdo },
        },
        settings: {
          ...state.settings,
          defaultFuelPrice: nextPrice,
        },
      };
      saveCachedState(nextState);
      return nextState;
    }
    const payload: Record<string, unknown> = { ...(expense as unknown as Record<string, unknown>) };
    if (receiptItems !== undefined) {
      payload.receiptItems = receiptItems;
    }
    const state = await callGasApi<AppState>('addExpense', payload);
    saveCachedState(state);
    return state;
  },

  async updateExpense(expense: Expense, receiptItems?: ReceiptItem[]): Promise<AppState> {
    if (isDemoMode()) {
      const state = getDemoState();
      const updated: Expense = {
        ...expense,
        receiptItemsCount:
          receiptItems !== undefined ? receiptItems.length : expense.receiptItemsCount,
      };
      const expenses = recomputeDemoFuel(
        state.expenses.map((e) => (e.id === expense.id ? updated : e))
      );
      const nextOdo = Math.max(state.carProfile.main.odometer, expense.odometer || 0);
      const nextState: AppState = {
        ...state,
        expenses,
        carProfile: {
          ...state.carProfile,
          main: { ...state.carProfile.main, odometer: nextOdo },
        },
      };
      saveCachedState(nextState);
      return nextState;
    }
    const payload: Record<string, unknown> = { ...(expense as unknown as Record<string, unknown>) };
    if (receiptItems !== undefined) {
      payload.receiptItems = receiptItems;
    }
    const state = await callGasApi<AppState>('updateExpense', payload);
    saveCachedState(state);
    return state;
  },

  async fetchReceiptDetails(receiptUrl: string): Promise<ReceiptFetchResult> {
    if (isDemoMode()) {
      return {
        available: false,
        items: [],
        reason:
          'Загрузка содержимого чека с ОФД работает при подключении к Google Таблице (сумма и дата из QR распознаны)',
      };
    }
    return callGasApi<ReceiptFetchResult>('fetchReceiptDetails', { receiptUrl });
  },

  async getReceiptItems(expenseId: string): Promise<{ items: ReceiptItem[] }> {
    if (isDemoMode()) {
      return { items: [] };
    }
    return callGasApi<{ items: ReceiptItem[] }>('getReceiptItems', { expenseId });
  },

  async deleteExpense(id: string): Promise<AppState> {
    if (isDemoMode()) {
      const state = getDemoState();
      const expenses = recomputeDemoFuel(state.expenses.filter((e) => e.id !== id));
      const nextState: AppState = { ...state, expenses };
      saveCachedState(nextState);
      return nextState;
    }
    const state = await callGasApi<AppState>('deleteExpense', { id });
    saveCachedState(state);
    return state;
  },

  async completeMaintenance(payload: {
    id: string;
    odometer: number;
    date: string;
    partSpec?: string;
    createExpense: boolean;
    amount?: number;
    vendor?: string;
    partNumber?: string;
    comment?: string;
  }): Promise<AppState> {
    if (isDemoMode()) {
      const state = getDemoState();
      const target = state.maintenance.find((m) => m.id === payload.id);
      const maintenance = state.maintenance.map((m) =>
        m.id === payload.id
          ? {
              ...m,
              lastKm: payload.odometer,
              lastDate: payload.date,
              partSpec: payload.partSpec !== undefined ? payload.partSpec : m.partSpec,
              lastNotified: '',
            }
          : m
      );
      let expenses = state.expenses;
      if (payload.createExpense && payload.amount && payload.amount > 0 && target) {
        const exp: Expense = {
          id: 'exp_' + Date.now(),
          date: payload.date,
          category: target.category,
          amount: payload.amount,
          odometer: payload.odometer,
          title: target.name,
          partNumber: payload.partNumber || '',
          vendor: payload.vendor || '',
          fuelType: '',
          liters: 0,
          pricePerLiter: 0,
          fullTank: false,
          consumption: 0,
          comment: payload.comment || '',
          receiptUrl: '',
          createdAt: new Date().toISOString(),
        };
        expenses = recomputeDemoFuel([exp, ...expenses]);
      }
      const nextOdo = Math.max(state.carProfile.main.odometer, payload.odometer || 0);
      const nextState: AppState = {
        ...state,
        expenses,
        maintenance,
        carProfile: {
          ...state.carProfile,
          main: { ...state.carProfile.main, odometer: nextOdo },
        },
      };
      saveCachedState(nextState);
      return nextState;
    }
    const state = await callGasApi<AppState>('completeMaintenance', payload);
    saveCachedState(state);
    return state;
  },

  async saveMaintenanceItem(item: Partial<MaintenanceItem>): Promise<AppState> {
    if (isDemoMode()) {
      const state = getDemoState();
      const id = item.id || 'mnt_' + Date.now();
      const full: MaintenanceItem = {
        id,
        name: item.name || 'Новое ТО',
        category: item.category || 'maintenance',
        intervalKm: item.intervalKm ?? 10000,
        intervalMonths: item.intervalMonths ?? 12,
        lastKm: item.lastKm ?? state.carProfile.main.odometer,
        lastDate: item.lastDate || new Date().toISOString().slice(0, 10),
        warnKm: item.warnKm ?? 500,
        warnDays: item.warnDays ?? 14,
        partSpec: item.partSpec || '',
        active: item.active ?? true,
        lastNotified: item.lastNotified || '',
      };
      const exists = state.maintenance.some((m) => m.id === id);
      const maintenance = exists
        ? state.maintenance.map((m) => (m.id === id ? full : m))
        : [...state.maintenance, full];
      const nextState = { ...state, maintenance };
      saveCachedState(nextState);
      return nextState;
    }
    const state = await callGasApi<AppState>('saveMaintenanceItem', item as Record<string, unknown>);
    saveCachedState(state);
    return state;
  },

  async deleteMaintenanceItem(id: string): Promise<AppState> {
    if (isDemoMode()) {
      const state = getDemoState();
      const nextState = {
        ...state,
        maintenance: state.maintenance.filter((m) => m.id !== id),
      };
      saveCachedState(nextState);
      return nextState;
    }
    const state = await callGasApi<AppState>('deleteMaintenanceItem', { id });
    saveCachedState(state);
    return state;
  },

  async saveCarProfile(carProfile: CarProfile): Promise<AppState> {
    if (isDemoMode()) {
      const state = getDemoState();
      const nextState = { ...state, carProfile };
      saveCachedState(nextState);
      return nextState;
    }
    const state = await callGasApi<AppState>('saveCarProfile', carProfile as unknown as Record<string, unknown>);
    saveCachedState(state);
    return state;
  },

  async saveSettings(settings: Partial<AppSettings>): Promise<AppState> {
    if (isDemoMode()) {
      const state = getDemoState();
      const nextState = {
        ...state,
        settings: { ...state.settings, ...settings },
      };
      saveCachedState(nextState);
      return nextState;
    }
    const state = await callGasApi<AppState>('saveSettings', settings as Record<string, unknown>);
    saveCachedState(state);
    return state;
  },

  async testReminder(): Promise<void> {
    if (isDemoMode()) {
      return;
    }
    await callGasApi('testReminder');
  },
};
