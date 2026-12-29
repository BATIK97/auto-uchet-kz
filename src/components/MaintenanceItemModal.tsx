import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { CategoryId, MaintenanceItem } from '../types';
import { getTodayISO } from '../utils/format';
import { hapticImpact, hapticNotify } from '../utils/telegram';

interface MaintenanceItemModalProps {
  open: boolean;
  editingItem: MaintenanceItem | null;
  currentOdometer: number;
  saving: boolean;
  onClose: () => void;
  onSave: (item: Partial<MaintenanceItem>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function MaintenanceItemModal({
  open,
  editingItem,
  currentOdometer,
  saving,
  onClose,
  onSave,
  onDelete,
}: MaintenanceItemModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CategoryId>('maintenance');
  const [intervalKm, setIntervalKm] = useState('10000');
  const [intervalMonths, setIntervalMonths] = useState('12');
  const [lastKm, setLastKm] = useState('');
  const [lastDate, setLastDate] = useState(getTodayISO());
  const [warnKm, setWarnKm] = useState('500');
  const [warnDays, setWarnDays] = useState('14');
  const [partSpec, setPartSpec] = useState('');
  const [active, setActive] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setIntervalKm(String(editingItem.intervalKm));
      setIntervalMonths(String(editingItem.intervalMonths));
      setLastKm(String(editingItem.lastKm));
      setLastDate(editingItem.lastDate || getTodayISO());
      setWarnKm(String(editingItem.warnKm));
      setWarnDays(String(editingItem.warnDays));
      setPartSpec(editingItem.partSpec || '');
      setActive(editingItem.active);
    } else {
      setName('');
      setCategory('maintenance');
      setIntervalKm('10000');
      setIntervalMonths('12');
      setLastKm(currentOdometer > 0 ? String(currentOdometer) : '0');
      setLastDate(getTodayISO());
      setWarnKm('500');
      setWarnDays('14');
      setPartSpec('');
      setActive(true);
    }
  }, [open, editingItem, currentOdometer]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    hapticImpact('medium');
    await onSave({
      id: editingItem?.id,
      name: name.trim(),
      category,
      intervalKm: Math.max(0, Math.round(Number(intervalKm) || 0)),
      intervalMonths: Math.max(0, Math.round(Number(intervalMonths) || 0)),
      lastKm: Math.max(0, Math.round(Number(lastKm) || 0)),
      lastDate: lastDate || getTodayISO(),
      warnKm: Math.max(0, Math.round(Number(warnKm) || 0)),
      warnDays: Math.max(0, Math.round(Number(warnDays) || 0)),
      partSpec: partSpec.trim(),
      active,
    });
    hapticNotify('success');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs overscroll-none touch-none">
      <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto overscroll-contain touch-pan-y app-sheet rounded-t-3xl sm:rounded-3xl sm:border sm:border-[var(--border-subtle)] px-4 pt-2.5 safe-modal-pb sheet-enter">
        <div className="app-grabber" />
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-base font-bold">
            {editingItem ? 'Редактировать регламент' : 'Новый пункт ТО / документа'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full app-icon-btn flex items-center justify-center text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--text-secondary)]">Название *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Напр.: Замена антифриза / ОГПО"
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--text-secondary)]">Категория расхода</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CategoryId)}
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            >
              <option value="maintenance">ТО (масло / фильтры)</option>
              <option value="docs">Страховка / Налог / Техосмотр</option>
              <option value="parts">Запчасти</option>
              <option value="repair">Ремонт / СТО</option>
              <option value="tires">Шины / шиномонтаж</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Интервал (км, 0 = нет)</span>
              <input
                type="number"
                inputMode="numeric"
                value={intervalKm}
                onChange={(e) => setIntervalKm(e.target.value)}
                className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Интервал (мес, 0 = нет)</span>
              <input
                type="number"
                inputMode="numeric"
                value={intervalMonths}
                onChange={(e) => setIntervalMonths(e.target.value)}
                className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Последний пробег (км)</span>
              <input
                type="number"
                inputMode="numeric"
                value={lastKm}
                onChange={(e) => setLastKm(e.target.value)}
                className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block min-w-0 space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Последняя дата</span>
              <input
                type="date"
                value={lastDate}
                onChange={(e) => setLastDate(e.target.value)}
                className="w-full min-w-0 max-w-full appearance-none app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Предупреждать за (км)</span>
              <input
                type="number"
                inputMode="numeric"
                value={warnKm}
                onChange={(e) => setWarnKm(e.target.value)}
                className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Предупреждать за (дн)</span>
              <input
                type="number"
                inputMode="numeric"
                value={warnDays}
                onChange={(e) => setWarnDays(e.target.value)}
                className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--text-secondary)]">Артикул / заметка</span>
            <input
              type="text"
              value={partSpec}
              onChange={(e) => setPartSpec(e.target.value)}
              placeholder="Допуск масла, артикул фильтра..."
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
          </label>

          <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
            <span className="text-xs font-medium">Отслеживать и присылать напоминания</span>
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="w-5 h-5 accent-[var(--accent-strong)]"
            />
          </label>

          <div className="flex items-center gap-2 pt-1">
            {editingItem && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  if (!confirmDelete) {
                    setConfirmDelete(true);
                    return;
                  }
                  await onDelete(editingItem.id);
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
              className="flex-1 py-3 rounded-2xl app-btn-primary text-sm font-semibold active:scale-[0.99] transition disabled:opacity-50"
            >
              {saving ? 'Сохраняем...' : 'Сохранить'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
