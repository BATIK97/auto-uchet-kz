import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Fuel,
  Loader2,
  QrCode,
  ReceiptText,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP, DEFAULT_FUEL_TYPE } from '../constants/categories';
import { api } from '../services/api';
import { CategoryId, Expense, ReceiptItem } from '../types';
import { formatDateRu, formatKm, formatNumber, formatTenge, getTodayISO } from '../utils/format';
import {
  downloadReceiptTextFile,
  extractFuelFromReceiptItems,
  parseKazakhstanReceiptQR,
} from '../utils/qrParser';
import {
  canUseNativeQrScanner,
  hapticImpact,
  hapticNotify,
  hapticSelection,
  openExternalUrl,
  openNativeQrScanner,
} from '../utils/telegram';
import { CategoryIcon } from './CategoryIcon';
import { WebQrScannerModal } from './WebQrScannerModal';

type FuelField = 'amount' | 'liters';

function formatCalcNum(val: number, decimals = 2): string {
  if (!Number.isFinite(val) || val <= 0) return '';
  if (decimals === 0) return String(Math.round(val));
  return val.toFixed(decimals).replace(/\.?0+$/, '');
}

function parsePosNum(raw: string): number {
  const n = parseFloat(raw.replace(/\s+/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

interface ExpenseModalProps {
  open: boolean;
  editingExpense: Expense | null;
  initialCategory?: CategoryId;
  autoScanQr?: boolean;
  defaultFuelType?: string;
  defaultFuelPrice?: number;
  carName?: string;
  lastOdometer: number;
  saving: boolean;
  onClose: () => void;
  onSave: (
    data: Omit<Expense, 'id' | 'consumption' | 'createdAt'>,
    id?: string,
    receiptItems?: ReceiptItem[]
  ) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function ExpenseModal({
  open,
  editingExpense,
  initialCategory = 'fuel',
  autoScanQr = false,
  defaultFuelType = DEFAULT_FUEL_TYPE,
  defaultFuelPrice = 316,
  carName = '',
  lastOdometer,
  saving,
  onClose,
  onSave,
  onDelete,
}: ExpenseModalProps) {
  const [category, setCategory] = useState<CategoryId>(initialCategory);
  const [date, setDate] = useState(getTodayISO());
  const [amount, setAmount] = useState('');
  const [odometer, setOdometer] = useState('');
  const [title, setTitle] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [vendor, setVendor] = useState('');
  const [fuelType, setFuelType] = useState(defaultFuelType);
  const [liters, setLiters] = useState('');
  const [pricePerLiter, setPricePerLiter] = useState(String(defaultFuelPrice || 316));
  const [lastDriver, setLastDriver] = useState<FuelField>('amount');
  const [autoField, setAutoField] = useState<FuelField | null>(null);
  const [fullTank, setFullTank] = useState(true);
  const [comment, setComment] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptItems, setReceiptItems] = useState<ReceiptItem[]>([]);
  const [receiptItemsDirty, setReceiptItemsDirty] = useState(false);
  const [itemsExpanded, setItemsExpanded] = useState(true);
  const [fetchingReceipt, setFetchingReceipt] = useState(false);
  const [receiptNote, setReceiptNote] = useState<string | null>(null);

  const [showQrPaste, setShowQrPaste] = useState(false);
  const [webScannerOpen, setWebScannerOpen] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [qrStatus, setQrStatus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setQrStatus(null);
    setReceiptNote(null);
    setFetchingReceipt(false);
    setShowQrPaste(false);
    setWebScannerOpen(false);
    setQrInput('');
    setItemsExpanded(true);
    setReceiptItemsDirty(false);

    if (editingExpense) {
      setCategory(editingExpense.category);
      setDate(editingExpense.date || getTodayISO());
      setAmount(editingExpense.amount ? String(editingExpense.amount) : '');
      setOdometer(editingExpense.odometer ? String(editingExpense.odometer) : '');
      setTitle(editingExpense.title || '');
      setPartNumber(editingExpense.partNumber || '');
      setVendor(editingExpense.vendor || '');
      setFuelType(editingExpense.fuelType || defaultFuelType || DEFAULT_FUEL_TYPE);
      setLiters(editingExpense.liters ? String(editingExpense.liters) : '');
      setPricePerLiter(
        String(editingExpense.pricePerLiter > 0 ? editingExpense.pricePerLiter : defaultFuelPrice || 316)
      );
      setLastDriver('amount');
      setAutoField(null);
      setFullTank(Boolean(editingExpense.fullTank));
      setComment(editingExpense.comment || '');
      setReceiptUrl(editingExpense.receiptUrl || '');
      setReceiptItems([]);

      if (editingExpense.receiptItemsCount && editingExpense.receiptItemsCount > 0) {
        let cancelled = false;
        setFetchingReceipt(true);
        api
          .getReceiptItems(editingExpense.id)
          .then((res) => {
            if (!cancelled) setReceiptItems(res.items || []);
          })
          .catch(() => undefined)
          .finally(() => {
            if (!cancelled) setFetchingReceipt(false);
          });
        return () => {
          cancelled = true;
        };
      }
    } else {
      setCategory(initialCategory);
      setDate(getTodayISO());
      setAmount('');
      setOdometer(lastOdometer > 0 ? String(lastOdometer) : '');
      setTitle('');
      setPartNumber('');
      setVendor('');
      setFuelType(defaultFuelType || DEFAULT_FUEL_TYPE);
      setLiters('');
      setPricePerLiter(String(defaultFuelPrice > 0 ? defaultFuelPrice : 316));
      setLastDriver('amount');
      setAutoField(null);
      setFullTank(true);
      setComment('');
      setReceiptUrl('');
      setReceiptItems([]);
      if (autoScanQr) {
        setTimeout(() => handleScanQr(), 120);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingExpense, initialCategory, autoScanQr, defaultFuelPrice]);

  if (!open) return null;

  // Пересчёт Сумма <-> Литры по предзаполненной цене (никогда не портит введённую сумму)
  const handleFuelFieldChange = (field: FuelField, rawVal: string) => {
    if (category !== 'fuel') {
      if (field === 'amount') setAmount(rawVal);
      return;
    }

    const numVal = parsePosNum(rawVal);
    const p = parsePosNum(pricePerLiter);
    setLastDriver(field);

    if (field === 'amount') {
      setAmount(rawVal);
      if (numVal > 0 && p > 0) {
        setLiters(formatCalcNum(numVal / p, 2));
        setAutoField('liters');
      } else {
        setLiters('');
        setAutoField(null);
      }
    } else {
      setLiters(rawVal);
      if (numVal > 0 && p > 0) {
        setAmount(formatCalcNum(numVal * p, 0));
        setAutoField('amount');
      } else {
        setAmount('');
        setAutoField(null);
      }
    }
  };

  const handlePricePerLiterChange = (rawVal: string) => {
    setPricePerLiter(rawVal);
    if (category !== 'fuel') return;
    const p = parsePosNum(rawVal);

    if (lastDriver === 'liters') {
      const l = parsePosNum(liters);
      if (l > 0 && p > 0) {
        setAmount(formatCalcNum(l * p, 0));
        setAutoField('amount');
      } else if (autoField === 'amount') {
        setAmount('');
        setAutoField(null);
      }
    } else {
      const a = parsePosNum(amount);
      if (a > 0 && p > 0) {
        setLiters(formatCalcNum(a / p, 2));
        setAutoField('liters');
      } else if (autoField === 'liters') {
        setLiters('');
        setAutoField(null);
      }
    }
  };

  const fetchItemsFromOfd = async (
    urlToFetch: string,
    alreadyHasAmount: boolean,
    alreadyHasDate: boolean
  ) => {
    if (!urlToFetch) return;
    setFetchingReceipt(true);
    setReceiptNote(null);
    try {
      const details = await api.fetchReceiptDetails(urlToFetch);
      if (details.merchantName) {
        setVendor((prev) => (prev.trim() ? prev : details.merchantName || ''));
      }
      if (details.date && !alreadyHasDate) {
        setDate(details.date);
      }

      const items = Array.isArray(details.items) ? details.items : [];
      const fuelMatch =
        (details.fuel && details.fuel.isFuel ? details.fuel : null) ||
        extractFuelFromReceiptItems(
          items,
          details.merchantName || '',
          defaultFuelType || DEFAULT_FUEL_TYPE
        );

      if (fuelMatch && fuelMatch.isFuel) {
        if (!editingExpense) {
          setCategory('fuel');
        }
        if (fuelMatch.fuelType) {
          setFuelType(fuelMatch.fuelType);
        }
        if (fuelMatch.pricePerLiter > 0) {
          setPricePerLiter(formatCalcNum(fuelMatch.pricePerLiter, 2));
        }
        if (fuelMatch.liters > 0) {
          setLiters(formatCalcNum(fuelMatch.liters, 2));
        }
        setLastDriver('amount');
        setAutoField(null);

        const resolvedSum =
          details.totalSum && details.totalSum > 0
            ? details.totalSum
            : fuelMatch.fuelSum > 0
              ? fuelMatch.fuelSum
              : 0;
        if (resolvedSum > 0 && !alreadyHasAmount) {
          setAmount(formatCalcNum(resolvedSum, 2));
        }

        const fuelMeta: string[] = [];
        if (fuelMatch.fuelType) fuelMeta.push(fuelMatch.fuelType);
        if (fuelMatch.liters > 0) fuelMeta.push(`${formatNumber(fuelMatch.liters, 2)} л`);
        if (fuelMatch.pricePerLiter > 0) fuelMeta.push(`${fuelMatch.pricePerLiter} ₸/л`);
        if (fuelMeta.length > 0) {
          setQrStatus(`Чек АЗС: ${fuelMeta.join(' · ')}`);
        }
      } else {
        if (details.totalSum && details.totalSum > 0 && !alreadyHasAmount) {
          setAmount(formatCalcNum(details.totalSum, 2));
        }
        if (items.length === 1) {
          const firstName = items[0].name.slice(0, 64);
          setTitle((prev) => (prev.trim() ? prev : firstName));
        }
      }

      if (items.length > 0) {
        setReceiptItems(items);
        setReceiptItemsDirty(true);
        setItemsExpanded(true);
        setReceiptNote(null);
      } else if (details.reason) {
        setReceiptNote(details.reason);
      }
    } catch (err) {
      setReceiptNote(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить содержимое чека (сумма, дата и ссылка сохранены)'
      );
    } finally {
      setFetchingReceipt(false);
    }
  };

  const applyQrString = (raw: string) => {
    const parsed = parseKazakhstanReceiptQR(raw);
    if (!parsed) {
      hapticNotify('error');
      setQrStatus('Не удалось распознать параметры ОФД РК в QR-коде');
      return;
    }
    hapticNotify('success');
    if (parsed.amount !== null) {
      handleFuelFieldChange('amount', String(parsed.amount));
    }
    if (parsed.date) {
      setDate(parsed.date);
    }
    if (parsed.receiptUrl) {
      setReceiptUrl(parsed.receiptUrl);
    }

    const summaryParts: string[] = [];
    if (parsed.amount !== null) summaryParts.push(formatTenge(parsed.amount));
    if (parsed.date) summaryParts.push(formatDateRu(parsed.date));
    setQrStatus(
      `Чек распознан${parsed.ofdHost ? ` (${parsed.ofdHost})` : ''}${
        summaryParts.length > 0 ? `: ${summaryParts.join(' · ')}` : ''
      }`
    );
    setShowQrPaste(false);

    if (parsed.receiptUrl) {
      fetchItemsFromOfd(parsed.receiptUrl, parsed.amount !== null, Boolean(parsed.date));
    }
  };

  const handleDownloadReceiptTxt = () => {
    if (receiptItems.length === 0) return;
    hapticImpact('light');
    const cat = CATEGORY_MAP[category];
    const numAmount = parseFloat(amount.replace(/\s+/g, '').replace(',', '.')) || 0;
    downloadReceiptTextFile({
      carName,
      date: date || getTodayISO(),
      vendor: vendor.trim(),
      title: title.trim() || (category === 'fuel' ? `Заправка ${fuelType}` : ''),
      categoryLabel: cat ? cat.label : category,
      totalAmount: numAmount,
      receiptUrl: receiptUrl.trim(),
      items: receiptItems,
    });
  };

  const handleScanQr = () => {
    hapticImpact('light');
    if (canUseNativeQrScanner()) {
      const opened = openNativeQrScanner((text) => applyQrString(text));
      if (!opened) setWebScannerOpen(true);
    } else {
      setWebScannerOpen(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount.replace(',', '.'));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      hapticNotify('error');
      return;
    }

    hapticImpact('medium');
    const itemsToSave = !editingExpense || receiptItemsDirty ? receiptItems : undefined;
    await onSave(
      {
        date: date || getTodayISO(),
        category,
        amount: Math.round(numAmount * 100) / 100,
        odometer: Math.max(0, Math.round(parseFloat(odometer) || 0)),
        title: title.trim() || (category === 'fuel' ? `Заправка ${fuelType}` : ''),
        partNumber: partNumber.trim(),
        vendor: vendor.trim(),
        fuelType: category === 'fuel' ? fuelType : '',
        liters: category === 'fuel' ? Math.max(0, parseFloat(liters) || 0) : 0,
        pricePerLiter: category === 'fuel' ? Math.max(0, parsePosNum(pricePerLiter)) : 0,
        fullTank: category === 'fuel' ? fullTank : false,
        comment: comment.trim(),
        receiptUrl: receiptUrl.trim(),
      },
      editingExpense?.id,
      itemsToSave
    );
    hapticNotify('success');
  };

  const showPartField = category === 'parts' || category === 'maintenance' || category === 'repair';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs overscroll-none touch-none">
      <div className="w-full max-w-lg h-[88dvh] sm:h-[700px] sm:max-h-[88dvh] flex flex-col overflow-hidden app-sheet rounded-t-3xl sm:rounded-3xl sm:border sm:border-[var(--border-subtle)] sheet-enter">
        {/* Зафиксированная верхняя зона: шапка + статичная сетка категорий */}
        <div className="shrink-0 px-4 pt-2.5 pb-2.5 border-b border-[var(--border-subtle)]">
          <div className="app-grabber" />
          {/* Заголовок */}
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="text-base font-bold">
              {editingExpense ? 'Редактировать расход' : 'Новый расход'}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleScanQr}
                className="px-2.5 py-1.5 rounded-full app-pill-accent text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition"
              >
                <QrCode className="w-4 h-4" />
                Чек QR
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full app-icon-btn flex items-center justify-center text-[var(--text-secondary)]"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Выбор категории (всегда статичен) */}
          <div>
            <div className="text-[11px] font-medium text-[var(--text-secondary)] mb-1">Категория</div>
            <div className="grid grid-cols-5 gap-1.5">
              {CATEGORIES.map((c) => {
                const selected = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setCategory(c.id);
                    }}
                    className={`px-1 py-1.5 rounded-xl flex flex-col items-center gap-1 text-center transition border ${
                      selected
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] shadow-sm'
                        : 'app-well border-transparent text-[var(--text-secondary)]'
                    }`}
                  >
                    <CategoryIcon category={c.id} className={`w-4 h-4 ${selected ? c.textClass : ''}`} />
                    <span className="text-[9.5px] font-medium leading-tight truncate w-full">
                      {c.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Форма: средняя прокручиваемая область + зафиксированная нижняя кнопка */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 py-3 space-y-2.5">
            {/* Резервный ввод ссылки QR (для браузера/демо или ручной вставки) */}
            {showQrPaste && (
              <div className="p-3 rounded-2xl bg-[var(--bg-elevated)] space-y-2">
                <div className="text-xs font-medium">Вставьте ссылку из QR-кода чека ОФД РК</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="https://consumer.oofd.kz/?...&s=15400.00&t=20261229T143000"
                    className="flex-1 app-input rounded-xl px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => applyQrString(qrInput)}
                    className="px-3 py-1.5 rounded-xl app-btn-primary text-xs font-semibold shrink-0"
                  >
                    Ок
                  </button>
                </div>
                <p className="text-[10px] text-[var(--text-secondary)]">
                  Внутри Telegram на iPhone кнопка «Чек QR» сразу открывает нативную камеру.
                </p>
              </div>
            )}

            {qrStatus && (
              <div className="px-3 py-2 rounded-xl app-pill-accent text-xs font-medium flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  {qrStatus}
                </span>
                {receiptUrl && (
                  <button
                    type="button"
                    onClick={() => openExternalUrl(receiptUrl)}
                    className="underline shrink-0 inline-flex items-center gap-0.5"
                  >
                    Чек <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {/* Сумма и Дата */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block min-w-0 space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center justify-between gap-1 h-4">
                <span>Сумма (₸) *</span>
                {category === 'fuel' && autoField === 'amount' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-semibold leading-none">
                    авто
                  </span>
                )}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                required
                autoFocus={!editingExpense}
                value={amount}
                onChange={(e) => handleFuelFieldChange('amount', e.target.value)}
                placeholder="15 000"
                className={`w-full min-w-0 h-11 app-input rounded-xl px-3 text-base font-bold tabular-nums ${
                  category === 'fuel' && autoField === 'amount' ? 'border-[var(--accent-border)]' : ''
                }`}
              />
            </label>

            <label className="block min-w-0 space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center h-4">
                Дата
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-w-0 max-w-full h-11 appearance-none app-input rounded-xl px-3 text-sm tabular-nums"
              />
            </label>
          </div>

          {/* Специальный блок для Топлива (АЗС) */}
          {category === 'fuel' && (
            <div className="p-2.5 rounded-2xl app-card space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400">
                  <Fuel className="w-3.5 h-3.5" />
                  Топливо: {fuelType || DEFAULT_FUEL_TYPE}
                </span>
                <span className="text-[10px] text-[var(--text-secondary)]">
                  при смене цена запомнится
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--text-secondary)]">Цена за литр (₸)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    value={pricePerLiter}
                    onChange={(e) => handlePricePerLiterChange(e.target.value)}
                    placeholder="316"
                    className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--text-secondary)] flex items-center justify-between gap-1">
                    <span>Литры (л)</span>
                    {autoField === 'liters' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-semibold">
                        авто
                      </span>
                    )}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={liters}
                    onChange={(e) => handleFuelFieldChange('liters', e.target.value)}
                    placeholder="авто"
                    className={`w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums ${
                      autoField === 'liters' ? 'border-[var(--accent-border)]' : ''
                    }`}
                  />
                </label>
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer pt-0.5">
                <div>
                  <div className="text-xs font-semibold">Полный бак</div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    Для точного расчёта расхода (л/100 км)
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={fullTank}
                  onChange={(e) => setFullTank(e.target.checked)}
                  className="w-5 h-5 accent-[var(--accent-strong)]"
                />
              </label>
            </div>
          )}

          {/* Пробег и АЗС/СТО */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Пробег (км)
                {lastOdometer > 0 ? ` • был ${formatKm(lastOdometer)}` : ''}
              </span>
              <input
                type="number"
                inputMode="numeric"
                value={odometer}
                onChange={(e) => setOdometer(e.target.value)}
                placeholder="145600"
                className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                {category === 'fuel' ? 'АЗС' : category === 'toll' ? 'Участок / Оператор' : 'Сервис / Магазин'}
              </span>
              <input
                type="text"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder={
                  category === 'fuel'
                    ? 'Qazaq Oil / Helios'
                    : category === 'toll'
                      ? 'ҚазАвтоЖол / БАКАД'
                      : 'СТО / Магазин'
                }
                className="w-full app-input rounded-xl px-3 py-2 text-sm"
              />
            </label>
          </div>

          {/* Название */}
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Название / описание
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === 'fuel'
                  ? `Заправка ${fuelType}`
                  : category === 'parts'
                    ? 'Передние тормозные колодки'
                    : category === 'toll'
                      ? 'Трасса Астана — Щучинск'
                      : 'Краткое описание'
              }
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
          </label>

          {/* Артикул детали */}
          {showPartField && (
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Артикул запчасти (OEM / аналог)
              </span>
              <input
                type="text"
                value={partNumber}
                onChange={(e) => setPartNumber(e.target.value)}
                placeholder="Например: 04152-YZZA1"
                className="w-full app-input rounded-xl px-3 py-2 text-sm font-mono"
              />
            </label>
          )}

          {/* Комментарий */}
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Комментарий</span>
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Заметка, гарантия и т.д."
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
          </label>

          {fetchingReceipt && (
            <div className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)] shrink-0" />
              <span>Загружаем содержимое чека с ОФД (литраж, цена, позиции)…</span>
            </div>
          )}

          {receiptNote && !fetchingReceipt && receiptItems.length === 0 && (
            <div className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] text-[11px] text-[var(--text-secondary)] leading-relaxed">
              {receiptNote}
            </div>
          )}

          {receiptItems.length > 0 && (
            <div className="rounded-2xl app-card p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setItemsExpanded((v) => !v)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-left"
                >
                  <ReceiptText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>Содержимое чека ({receiptItems.length} поз.)</span>
                  {itemsExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadReceiptTxt}
                  className="px-2.5 py-1 rounded-full app-pill-accent text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95 transition shrink-0"
                  title="Скачать содержимое чека файлом .txt"
                >
                  <Download className="w-3 h-3" />
                  .txt
                </button>
              </div>

              {itemsExpanded && (
                <div className="max-h-36 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl app-well px-2.5 py-1">
                  {receiptItems.map((it, idx) => (
                    <div
                      key={idx}
                      className="py-1.5 flex items-start justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-medium leading-snug break-words">{it.name}</div>
                        <div className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                          {Number.isInteger(it.quantity)
                            ? it.quantity
                            : formatNumber(it.quantity, 2)}{' '}
                          × {formatTenge(it.price)}
                        </div>
                      </div>
                      <div className="font-semibold shrink-0 tabular-nums">
                        {formatTenge(it.sum)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Ссылка на чек ОФД (если есть) */}
          {receiptUrl && (
            <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-[var(--bg-elevated)]">
              <button
                type="button"
                onClick={() => openExternalUrl(receiptUrl)}
                className="text-[var(--accent)] truncate inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Чек ОФД прикреплён</span>
              </button>
              <div className="flex items-center gap-2.5 shrink-0">
                {receiptItems.length === 0 && !fetchingReceipt && (
                  <button
                    type="button"
                    onClick={() => fetchItemsFromOfd(receiptUrl, Boolean(amount), Boolean(date))}
                    className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
                  >
                    Загрузить чек
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setReceiptUrl('');
                    setReceiptItems([]);
                    setReceiptItemsDirty(true);
                    setReceiptNote(null);
                  }}
                  className="text-[var(--text-secondary)] hover:text-rose-400"
                >
                  Убрать
                </button>
              </div>
            </div>
          )}

          </div>

          {/* Зафиксированные кнопки сохранения и удаления */}
          <div className="shrink-0 flex items-center gap-2 px-4 pt-2.5 safe-modal-pb border-t border-[var(--border-subtle)] bg-[var(--bg-sheet)]">
            {editingExpense && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  if (!confirmDelete) {
                    setConfirmDelete(true);
                    hapticImpact('light');
                    return;
                  }
                  await onDelete(editingExpense.id);
                }}
                className={`px-3.5 py-3 rounded-2xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 ${
                  confirmDelete
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                {confirmDelete ? 'Точно?' : ''}
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-2xl app-btn-primary text-sm font-semibold active:scale-[0.99] transition disabled:opacity-50"
            >
              {saving ? 'Сохраняем...' : editingExpense ? 'Сохранить изменения' : 'Добавить расход'}
            </button>
          </div>
        </form>
      </div>

      <WebQrScannerModal
        open={webScannerOpen}
        onClose={() => setWebScannerOpen(false)}
        onDetected={(qrText) => {
          setWebScannerOpen(false);
          applyQrString(qrText);
        }}
      />
    </div>
  );
}
