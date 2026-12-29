import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { MaintenanceItem } from '../types';
import { getTodayISO } from '../utils/format';
import { hapticImpact, hapticNotify } from '../utils/telegram';

interface CompleteMaintenanceModalProps {
  item: MaintenanceItem | null;
  currentOdometer: number;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    id: string;
    odometer: number;
    date: string;
    partSpec?: string;
    createExpense: boolean;
    amount?: number;
    vendor?: string;
    partNumber?: string;
    comment?: string;
  }) => Promise<void>;
}

export function CompleteMaintenanceModal({
  item,
  currentOdometer,
  saving,
  onClose,
  onSubmit,
}: CompleteMaintenanceModalProps) {
  const [date, setDate] = useState(getTodayISO());
  const [odometer, setOdometer] = useState('');
  const [partSpec, setPartSpec] = useState('');
  const [createExpense, setCreateExpense] = useState(true);
  const [amount, setAmount] = useState('');
  const [vendor, setVendor] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (!item) return;
    setDate(getTodayISO());
    setOdometer(currentOdometer > 0 ? String(currentOdometer) : '');
    setPartSpec(item.partSpec || '');
    setCreateExpense(true);
    setAmount('');
    setVendor('');
    setPartNumber('');
    setComment('');
  }, [item, currentOdometer]);

  if (!item) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    hapticImpact('medium');
    await onSubmit({
      id: item.id,
      odometer: Math.max(0, Math.round(parseFloat(odometer) || 0)),
      date: date || getTodayISO(),
      partSpec: partSpec.trim(),
      createExpense: createExpense && (parseFloat(amount) || 0) > 0,
      amount: parseFloat(amount) || 0,
      vendor: vendor.trim(),
      partNumber: partNumber.trim(),
      comment: comment.trim(),
    });
    hapticNotify('success');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs overscroll-none touch-none">
      <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto overscroll-contain touch-pan-y app-sheet rounded-t-3xl sm:rounded-3xl sm:border sm:border-[var(--border-subtle)] px-4 pt-2.5 safe-modal-pb sheet-enter">
        <div className="app-grabber" />
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <h2 className="text-base font-bold truncate">Выполнено: {item.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full app-icon-btn flex items-center justify-center text-[var(--text-secondary)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block min-w-0 space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Дата выполнения</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-w-0 max-w-full appearance-none app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Пробег (км)</span>
              <input
                type="number"
                inputMode="numeric"
                value={odometer}
                onChange={(e) => setOdometer(e.target.value)}
                placeholder="145600"
                className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--text-secondary)]">
              Спецификация / артикул (сохранится в регламенте)
            </span>
            <input
              type="text"
              value={partSpec}
              onChange={(e) => setPartSpec(e.target.value)}
              placeholder="Напр.: 5W-30, фильтр 04152-YZZA1"
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
          </label>

          <div className="p-3 rounded-2xl bg-[var(--bg-elevated)]/60 space-y-3 border border-[var(--border-subtle)]">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <div className="text-xs font-semibold">Сразу записать в расходы</div>
                <div className="text-[10px] text-[var(--text-secondary)]">
                  Создаст запись в Истории и аналитике
                </div>
              </div>
              <input
                type="checkbox"
                checked={createExpense}
                onChange={(e) => setCreateExpense(e.target.checked)}
                className="w-5 h-5 accent-[var(--accent-strong)]"
              />
            </label>

            {createExpense && (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--text-secondary)]">Сумма (₸)</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="35 000"
                      className="w-full app-input rounded-xl px-3 py-2 text-sm font-bold tabular-nums"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--text-secondary)]">СТО / Магазин</span>
                    <input
                      type="text"
                      value={vendor}
                      onChange={(e) => setVendor(e.target.value)}
                      placeholder="СТО"
                      className="w-full app-input rounded-xl px-3 py-2 text-sm"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--text-secondary)]">Артикул</span>
                    <input
                      type="text"
                      value={partNumber}
                      onChange={(e) => setPartNumber(e.target.value)}
                      placeholder="OEM код"
                      className="w-full app-input rounded-xl px-3 py-2 text-sm font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--text-secondary)]">Комментарий</span>
                    <input
                      type="text"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Заметка"
                      className="w-full app-input rounded-xl px-3 py-2 text-sm"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-2xl app-btn-primary text-sm font-semibold active:scale-[0.99] transition disabled:opacity-50"
          >
            {saving ? 'Обновляем...' : 'Подтвердить выполнение'}
          </button>
        </form>
      </div>
    </div>
  );
}
