import { useCallback, useEffect, useMemo, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { CarProfileTab } from './components/CarProfileTab';
import { CompleteMaintenanceModal } from './components/CompleteMaintenanceModal';
import { DashboardTab } from './components/DashboardTab';
import { ExpenseModal } from './components/ExpenseModal';
import { Header } from './components/Header';
import { HistoryTab } from './components/HistoryTab';
import { MaintenanceItemModal } from './components/MaintenanceItemModal';
import { MaintenanceTab } from './components/MaintenanceTab';
import { PullToRefresh } from './components/PullToRefresh';
import { DEFAULT_FUEL_TYPE } from './constants/categories';
import { api, isDemoMode, isStandalonePwa, loadCachedState } from './services/api';
import { createDemoState } from './services/mockData';
import { AppSettings, AppState, CarProfile, CategoryId, Expense, MaintenanceItem, ReceiptItem, TabId } from './types';
import { evaluateMaintenance } from './utils/format';
import {
  applyTelegramThemeColors,
  initTelegramApp,
  loadSavedTheme,
  saveThemePreference,
  triggerAddToHomeScreen,
} from './utils/telegram';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadSavedTheme() || 'dark');
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [demoMode, setDemoMode] = useState<boolean>(() => isDemoMode());
  const [state, setState] = useState<AppState>(() => loadCachedState() || createDemoState());
  const [syncing, setSyncing] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [testingReminder, setTestingReminder] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  // Модалка расхода
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [initialCategory, setInitialCategory] = useState<CategoryId>('fuel');
  const [autoScanQr, setAutoScanQr] = useState(false);

  // Модалки ТО
  const [completingItem, setCompletingItem] = useState<MaintenanceItem | null>(null);
  const [editingMnt, setEditingMnt] = useState<MaintenanceItem | null>(null);
  const [mntModalOpen, setMntModalOpen] = useState(false);
  const [homeHintOpen, setHomeHintOpen] = useState(false);

  const showToast = useCallback((text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Инициализация Telegram WebApp + тема
  useEffect(() => {
    const scheme = initTelegramApp();
    setTheme(scheme);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const bg = theme === 'light' ? '#f2f4f8' : '#232730';
    if (theme === 'light') {
      root.classList.add('light');
    } else {
      root.classList.remove('light');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', bg);
    applyTelegramThemeColors(theme);
  }, [theme]);

  const anyModalOpen =
    expenseModalOpen || Boolean(completingItem) || mntModalOpen || homeHintOpen;

  useEffect(() => {
    if (!anyModalOpen) return;

    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.touchAction = 'none';

    return () => {
      html.style.overflow = '';
      body.style.overflow = '';
      body.style.position = '';
      body.style.top = '';
      body.style.left = '';
      body.style.right = '';
      body.style.width = '';
      body.style.touchAction = '';
      window.scrollTo(0, scrollY);
    };
  }, [anyModalOpen]);

  const syncFromServer = useCallback(
    async (silent = false) => {
      const demo = isDemoMode();
      setDemoMode(demo);
      setSyncing(true);
      try {
        const next = await api.getState();
        setState(next);
        if (!silent && !demo) {
          showToast('Синхронизировано с Google Таблицей');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Ошибка загрузки данных';
        showToast(msg, 'err');
      } finally {
        setSyncing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    syncFromServer(true);
  }, [syncFromServer]);

  const urgentMaintenanceCount = useMemo(() => {
    const odo = state.carProfile.main.odometer || 0;
    return state.maintenance.filter((m) => {
      if (!m.active) return false;
      const ev = evaluateMaintenance(m, odo);
      return ev.status === 'overdue' || ev.status === 'warning';
    }).length;
  }, [state.maintenance, state.carProfile.main.odometer]);

  const openAddExpense = (cat: CategoryId = 'fuel', scanQr = false) => {
    setEditingExpense(null);
    setInitialCategory(cat);
    setAutoScanQr(scanQr);
    setExpenseModalOpen(true);
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setInitialCategory(expense.category);
    setAutoScanQr(false);
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = async (
    data: Omit<Expense, 'id' | 'consumption' | 'createdAt'>,
    id?: string,
    receiptItems?: ReceiptItem[]
  ) => {
    setSaving(true);
    try {
      const next = id
        ? await api.updateExpense(
            {
              ...data,
              id,
              consumption: editingExpense?.consumption || 0,
              createdAt: editingExpense?.createdAt || new Date().toISOString(),
            },
            receiptItems
          )
        : await api.addExpense(data, receiptItems);
      setState(next);
      setExpenseModalOpen(false);
      showToast(id ? 'Расход обновлён' : 'Расход сохранён');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось сохранить', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    setSaving(true);
    try {
      const next = await api.deleteExpense(id);
      setState(next);
      setExpenseModalOpen(false);
      showToast('Запись удалена');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка удаления', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteMaintenance = async (payload: {
    id: string;
    odometer: number;
    date: string;
    partSpec?: string;
    createExpense: boolean;
    amount?: number;
    vendor?: string;
    partNumber?: string;
    comment?: string;
  }) => {
    setSaving(true);
    try {
      const next = await api.completeMaintenance(payload);
      setState(next);
      setCompletingItem(null);
      showToast('Регламент ТО обновлён');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка обновления ТО', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMaintenanceItem = async (item: Partial<MaintenanceItem>) => {
    setSaving(true);
    try {
      const next = await api.saveMaintenanceItem(item);
      setState(next);
      setMntModalOpen(false);
      showToast('Пункт регламента сохранён');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка сохранения ТО', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMaintenanceItem = async (id: string) => {
    setSaving(true);
    try {
      const next = await api.deleteMaintenanceItem(id);
      setState(next);
      setMntModalOpen(false);
      showToast('Пункт регламента удалён');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка удаления', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (carProfile: CarProfile) => {
    setSaving(true);
    try {
      const next = await api.saveCarProfile(carProfile);
      setState(next);
      showToast('Паспорт авто сохранён');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка сохранения паспорта', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    setSaving(true);
    try {
      const next = await api.saveSettings(patch);
      setState(next);
      showToast('Настройки сохранены');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка сохранения настроек', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleTestReminder = async () => {
    setTestingReminder(true);
    try {
      await api.testReminder();
      showToast('Тестовое напоминание отправлено в чат бота');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка отправки', 'err');
    } finally {
      setTestingReminder(false);
    }
  };

  const handleAddToHomeScreen = () => {
    setHomeHintOpen(true);
  };

  const defaultFuel =
    state.carProfile.main.fuelType || state.settings.defaultFuelType || DEFAULT_FUEL_TYPE;
  const carTitle = [state.carProfile.main.brand, state.carProfile.main.model]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <Header
        car={state.carProfile.main}
        syncing={syncing}
        demoMode={demoMode}
        standalone={isStandalonePwa()}
        theme={theme}
        onRefresh={() => syncFromServer(false)}
        onToggleTheme={() =>
          setTheme((t) => {
            const next = t === 'dark' ? 'light' : 'dark';
            saveThemePreference(next);
            return next;
          })
        }
        onAddToHomeScreen={handleAddToHomeScreen}
      />

      <main className="max-w-lg mx-auto px-4 pt-3.5 safe-pb">
        {activeTab === 'dashboard' && (
          <PullToRefresh
            enabled={!anyModalOpen}
            refreshing={syncing}
            onRefresh={() => syncFromServer(false)}
          >
            <DashboardTab
              expenses={state.expenses}
              maintenance={state.maintenance}
              currentOdometer={state.carProfile.main.odometer || 0}
              onQuickAdd={(cat, scanQr) => openAddExpense(cat || 'fuel', Boolean(scanQr))}
              onOpenMaintenance={() => setActiveTab('maintenance')}
              onSelectExpense={openEditExpense}
            />
          </PullToRefresh>
        )}

        {activeTab === 'history' && (
          <HistoryTab
            expenses={state.expenses}
            carName={carTitle || 'auto'}
            onSelectExpense={openEditExpense}
          />
        )}

        {activeTab === 'maintenance' && (
          <MaintenanceTab
            items={state.maintenance}
            currentOdometer={state.carProfile.main.odometer || 0}
            demoMode={demoMode}
            onComplete={(item) => setCompletingItem(item)}
            onEdit={(item) => {
              setEditingMnt(item);
              setMntModalOpen(true);
            }}
            onAdd={() => {
              setEditingMnt(null);
              setMntModalOpen(true);
            }}
            onTestReminder={handleTestReminder}
            testingReminder={testingReminder}
          />
        )}

        {activeTab === 'car' && (
          <CarProfileTab
            profile={state.carProfile}
            settings={state.settings}
            demoMode={demoMode}
            saving={saving}
            onSaveProfile={handleSaveProfile}
            onSaveSettings={handleSaveSettings}
            onApiUrlChanged={() => syncFromServer(false)}
            onAddToHomeScreen={handleAddToHomeScreen}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        urgentMaintenanceCount={urgentMaintenanceCount}
        onSelectTab={setActiveTab}
        onAddExpense={() => openAddExpense('fuel', false)}
      />

      <ExpenseModal
        open={expenseModalOpen}
        editingExpense={editingExpense}
        initialCategory={initialCategory}
        autoScanQr={autoScanQr}
        defaultFuelType={defaultFuel}
        defaultFuelPrice={state.settings.defaultFuelPrice || 316}
        carName={carTitle || 'Авто'}
        lastOdometer={state.carProfile.main.odometer || 0}
        saving={saving}
        onClose={() => setExpenseModalOpen(false)}
        onSave={handleSaveExpense}
        onDelete={handleDeleteExpense}
      />

      <CompleteMaintenanceModal
        item={completingItem}
        currentOdometer={state.carProfile.main.odometer || 0}
        saving={saving}
        onClose={() => setCompletingItem(null)}
        onSubmit={handleCompleteMaintenance}
      />

      <MaintenanceItemModal
        open={mntModalOpen}
        editingItem={editingMnt}
        currentOdometer={state.carProfile.main.odometer || 0}
        saving={saving}
        onClose={() => setMntModalOpen(false)}
        onSave={handleSaveMaintenanceItem}
        onDelete={handleDeleteMaintenanceItem}
      />

      {/* Подсказка по добавлению на экран Домой iPhone (без Telegram) */}
      {homeHintOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-4 overscroll-none touch-none"
          onClick={() => setHomeHintOpen(false)}
        >
          <div
            className="w-full max-w-sm app-card rounded-3xl p-5 space-y-3.5 sheet-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold">Отдельная иконка на iPhone (без Telegram)</h3>
            {isStandalonePwa() ? (
              <p className="text-xs text-[var(--accent)] leading-relaxed">
                ✅ Приложение уже установлено и работает напрямую с главного экрана iPhone!
              </p>
            ) : !demoMode && typeof window !== 'undefined' && !window.Telegram?.WebApp?.initData ? (
              <ol className="text-xs text-[var(--text-secondary)] space-y-2 list-decimal pl-4 leading-relaxed">
                <li>
                  Вы уже открыли личную ссылку в Safari — ваши данные подключены!
                </li>
                <li>
                  Нажмите кнопку <strong className="text-[var(--text-primary)]">«Поделиться» (↑)</strong> внизу экрана Safari.
                </li>
                <li>
                  Выберите <strong className="text-[var(--text-primary)]">«На экран „Домой“»</strong> → <strong className="text-[var(--text-primary)]">«Добавить»</strong>.
                </li>
              </ol>
            ) : (
              <ol className="text-xs text-[var(--text-secondary)] space-y-2 list-decimal pl-4 leading-relaxed">
                <li>
                  Напишите вашему боту команду <strong className="text-[var(--text-primary)]">/iphone</strong> — он пришлёт вашу личную защищённую ссылку.
                </li>
                <li>
                  Откройте эту ссылку в <strong className="text-[var(--text-primary)]">Safari</strong> (значок компаса 🧭 внизу справа).
                </li>
                <li>
                  В Safari нажмите <strong className="text-[var(--text-primary)]">«Поделиться» (↑)</strong> → <strong className="text-[var(--text-primary)]">«На экран „Домой“»</strong> → <strong className="text-[var(--text-primary)]">«Добавить»</strong>.
                </li>
              </ol>
            )}
            <div className="flex gap-2">
              {window.Telegram?.WebApp?.initData && (
                <button
                  type="button"
                  onClick={() => {
                    const r = triggerAddToHomeScreen();
                    setHomeHintOpen(false);
                    if (r === 'triggered') {
                      showToast('Открыт диалог ярлыка Telegram');
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[var(--bg-elevated)] text-xs font-semibold"
                >
                  Через Telegram
                </button>
              )}
              <button
                type="button"
                onClick={() => setHomeHintOpen(false)}
                className="flex-1 py-2.5 rounded-xl app-btn-primary text-xs font-semibold"
              >
                Понятно
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast-уведомление */}
      {toast && (
        <div
          className={`fixed safe-toast-top left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-xl max-w-[90vw] text-center ${
            toast.type === 'err'
              ? 'bg-rose-600 text-white'
              : 'app-card text-[var(--text-primary)]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
