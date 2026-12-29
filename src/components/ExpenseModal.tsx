import { useEffect, useState } from 'react';
import { Check, ExternalLink, Fuel, QrCode, Trash2, X } from 'lucide-react';
import { CATEGORIES, DEFAULT_FUEL_TYPE } from '../constants/categories';
import { CategoryId, Expense } from '../types';
import { formatKm, getTodayISO } from '../utils/format';
import { parseKazakhstanReceiptQR } from '../utils/qrParser';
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

type FuelField = 'amount' | 'liters' | 'price';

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
  lastOdometer: number;
  saving: boolean;
  onClose: () => void;
  onSave: (data: Omit<Expense, 'id' | 'consumption' | 'createdAt'>, id?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function ExpenseModal({
  open,
  editingExpense,
  initialCategory = 'fuel',
  autoScanQr = false,
  defaultFuelType = DEFAULT_FUEL_TYPE,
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
  const [pricePerLiter, setPricePerLiter] = useState('');
  const [manualSources, setManualSources] = useState<FuelField[]>([]);
  const [autoField, setAutoField] = useState<FuelField | null>(null);
  const [fullTank, setFullTank] = useState(true);
  const [comment, setComment] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');

  const [showQrPaste, setShowQrPaste] = useState(false);
  const [webScannerOpen, setWebScannerOpen] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [qrStatus, setQrStatus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setQrStatus(null);
    setShowQrPaste(false);
    setWebScannerOpen(false);
    setQrInput('');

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
      setPricePerLiter(editingExpense.pricePerLiter ? String(editingExpense.pricePerLiter) : '');
      if (editingExpense.amount && editingExpense.pricePerLiter) {
        setManualSources(['amount', 'price']);
        setAutoField(editingExpense.liters ? 'liters' : null);
      } else if (editingExpense.amount && editingExpense.liters) {
        setManualSources(['amount', 'liters']);
        setAutoField(editingExpense.pricePerLiter ? 'price' : null);
      } else {
        setManualSources([]);
        setAutoField(null);
      }
      setFullTank(Boolean(editingExpense.fullTank));
      setComment(editingExpense.comment || '');
      setReceiptUrl(editingExpense.receiptUrl || '');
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
      setPricePerLiter('');
      setManualSources([]);
      setAutoField(null);
      setFullTank(true);
      setComment('');
      setReceiptUrl('');
      if (autoScanQr) {
        setTimeout(() => handleScanQr(), 120);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingExpense, initialCategory, autoScanQr]);

  if (!open) return null;

  const handleFuelFieldChange = (field: FuelField, rawVal: string) => {
    let nextAmount = field === 'amount' ? rawVal : amount;
    let nextLiters = field === 'liters' ? rawVal : liters;
    let nextPrice = field === 'price' ? rawVal : pricePerLiter;

    if (category !== 'fuel') {
      if (field === 'amount') setAmount(rawVal);
      return;
    }

    const numVal = parsePosNum(rawVal);
    const rest = manualSources.filter((f) => f !== field);
    let nextManual: FuelField[] =
      rawVal.trim() !== '' && numVal > 0 ? [field, ...rest].slice(0, 2) : rest;

    const valueMap: Record<FuelField, number> = {
      amount: parsePosNum(nextAmount),
      liters: parsePosNum(nextLiters),
      price: parsePosNum(nextPrice),
    };
    nextManual = nextManual.filter((f) => valueMap[f] > 0);

    let nextAuto: FuelField | null = null;

    if (nextManual.length === 2) {
      const hasA = nextManual.includes('amount');
      const hasL = nextManual.includes('liters');
      const hasP = nextManual.includes('price');

      if (hasA && hasP) {
        nextAuto = 'liters';
        nextLiters = formatCalcNum(valueMap.amount / valueMap.price, 2);
      } else if (hasA && hasL) {
        nextAuto = 'price';
        nextPrice = formatCalcNum(valueMap.amount / valueMap.liters, 2);
      } else if (hasL && hasP) {
        nextAuto = 'amount';
        nextAmount = formatCalcNum(valueMap.liters * valueMap.price, 0);
      }
    } else if (autoField && autoField !== field) {
      if (autoField === 'amount') nextAmount = '';
      if (autoField === 'liters') nextLiters = '';
      if (autoField === 'price') nextPrice = '';
      nextAuto = null;
    }

    setAmount(nextAmount);
    setLiters(nextLiters);
    setPricePerLiter(nextPrice);
    setManualSources(nextManual);
    setAutoField(nextAuto);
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
    if (parsed.date) setDate(parsed.date);
    if (parsed.receiptUrl) setReceiptUrl(parsed.receiptUrl);
    setQrStatus(`Чек распознан${parsed.ofdHost ? ` (${parsed.ofdHost})` : ''}${parsed.amount ? `: ${parsed.amount} ₸` : ''}`);
    setShowQrPaste(false);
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
        pricePerLiter: category === 'fuel' ? Math.max(0, parseFloat(pricePerLiter) || 0) : 0,
        fullTank: category === 'fuel' ? fullTank : false,
        comment: comment.trim(),
        receiptUrl: receiptUrl.trim(),
      },
      editingExpense?.id
    );
    hapticNotify('success');
  };

  const showPartField = category === 'parts' || category === 'maintenance' || category === 'repair';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs">
      <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto bg-[var(--bg-card)] rounded-t-3xl sm:rounded-3xl border-t sm:border border-[var(--border-subtle)] p-4 safe-modal-pb sheet-enter">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-base font-bold">{editingExpense ? 'Редактировать расход' : 'Новый расход'}</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleScanQr}
              className="px-2.5 py-1.5 rounded-xl bg-blue-600/15 text-blue-400 text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition"
            >
              <QrCode className="w-4 h-4" />
              Чек QR
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)]"
              aria-label="Закрыть"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showQrPaste && (
          <div className="mb-3 p-3 rounded-2xl bg-[var(--bg-elevated)] space-y-2">
            <div className="text-xs font-medium">Вставьте ссылку из QR-кода чека ОФД РК</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="https://consumer.oofd.kz/?...&s=15400.00&t=20261229T143000"
                className="flex-1 app-input rounded-xl px-2.5 py-1.5 text-xs"
              />
              <button type="button" onClick={() => applyQrString(qrInput)} className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold shrink-0">
                Ок
              </button>
            </div>
          </div>
        )}

        {qrStatus && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-emerald-500/12 text-emerald-400 text-xs font-medium flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              {qrStatus}
            </span>
            {receiptUrl && (
              <button type="button" onClick={() => openExternalUrl(receiptUrl)} className="underline shrink-0 inline-flex items-center gap-0.5">
                Чек <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <div className="text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">Категория</div>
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
                    className={`px-1 py-2 rounded-xl flex flex-col items-center gap-1 text-center transition border ${
                      selected
                        ? 'bg-blue-600/20 border-blue-500 text-blue-400'
                        : 'bg-[var(--bg-elevated)]/60 border-transparent text-[var(--text-secondary)]'
                    }`}
                  >
                    <CategoryIcon category={c.id} className="w-4.5 h-4.5" />
                    <span className="text-[9.5px] font-medium leading-tight truncate w-full">{c.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center justify-between gap-1">
                <span>Сумма (₸) *</span>
                {category === 'fuel' && autoField === 'amount' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 font-semibold">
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
                className={`w-full app-input rounded-xl px-3 py-2.5 text-base font-bold tabular-nums ${
                  category === 'fuel' && autoField === 'amount' ? 'border-blue-500/45' : ''
                }`}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">Дата</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full app-input rounded-xl px-3 py-2.5 text-sm tabular-nums" />
            </label>
          </div>

          {category === 'fuel' && (
            <div className="p-3 rounded-2xl bg-[var(--bg-elevated)]/60 space-y-3 border border-[var(--border-subtle)]">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-blue-400">
                  <Fuel className="w-3.5 h-3.5" />
                  Топливо: {fuelType || DEFAULT_FUEL_TYPE}
                </span>
                <span className="text-[10px] text-[var(--text-secondary)]">
                  Введите любые 2 поля — 3-е посчитается само
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--text-secondary)] flex items-center justify-between gap-1">
                    <span>Цена за литр (₸)</span>
                    {autoField === 'price' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 font-semibold">
                        авто
                      </span>
                    )}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={pricePerLiter}
                    onChange={(e) => handleFuelFieldChange('price', e.target.value)}
                    placeholder="316"
                    className={`w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums ${
                      autoField === 'price' ? 'border-blue-500/45' : ''
                    }`}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--text-secondary)] flex items-center justify-between gap-1">
                    <span>Литры (л)</span>
                    {autoField === 'liters' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 font-semibold">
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
                    placeholder="40"
                    className={`w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums ${
                      autoField === 'liters' ? 'border-blue-500/45' : ''
                    }`}
                  />
                </label>
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer pt-0.5">
                <div>
                  <div className="text-xs font-semibold">Полный бак</div>
                  <div className="text-[10px] text-[var(--text-secondary)]">Для точного расчёта расхода (л/100 км)</div>
                </div>
                <input type="checkbox" checked={fullTank} onChange={(e) => setFullTank(e.target.checked)} className="w-5 h-5 accent-blue-600" />
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Пробег (км){lastOdometer > 0 ? ` • был ${formatKm(lastOdometer)}` : ''}
              </span>
              <input type="number" inputMode="numeric" value={odometer} onChange={(e) => setOdometer(e.target.value)} placeholder="145600" className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums" />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                {category === 'fuel' ? 'АЗС' : category === 'toll' ? 'Участок / Оператор' : 'Сервис / Магазин'}
              </span>
              <input
                type="text"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder={category === 'fuel' ? 'Qazaq Oil / Helios' : category === 'toll' ? 'ҚазАвтоЖол / БАКАД' : 'СТО / Магазин'}
                className="w-full app-input rounded-xl px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Название / описание</span>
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

          {showPartField && (
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">Артикул запчасти (OEM / аналог)</span>
              <input type="text" value={partNumber} onChange={(e) => setPartNumber(e.target.value)} placeholder="Например: 04152-YZZA1" className="w-full app-input rounded-xl px-3 py-2 text-sm font-mono" />
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Комментарий</span>
            <input type="text" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Заметка, гарантия и т.д." className="w-full app-input rounded-xl px-3 py-2 text-sm" />
          </label>

          {receiptUrl && (
            <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-[var(--bg-elevated)]">
              <button type="button" onClick={() => openExternalUrl(receiptUrl)} className="text-blue-400 truncate inline-flex items-center gap-1">
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Чек ОФД прикреплён</span>
              </button>
              <button type="button" onClick={() => setReceiptUrl('')} className="text-[var(--text-secondary)] hover:text-rose-400 shrink-0">
                Убрать
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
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
                  confirmDelete ? 'bg-rose-600 text-white' : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                {confirmDelete ? 'Точно?' : ''}
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold shadow-lg shadow-blue-600/25 active:scale-[0.99] transition disabled:opacity-50"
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
