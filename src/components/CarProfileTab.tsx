import { useEffect, useState } from 'react';
import {
  Bell,
  CarFront,
  Check,
  Copy,
  Database,
  Fuel,
  Plus,
  Save,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { FUEL_TYPES, SPEC_PRESETS } from '../constants/categories';
import { AppSettings, CarProfile, CarSpecItem } from '../types';
import {
  applyConnectionString,
  isStandalonePwa,
  resolveAccessKey,
  resolveApiUrl,
  saveAccessKey,
  saveCustomApiUrl,
} from '../services/api';
import { hapticImpact, hapticNotify } from '../utils/telegram';

interface CarProfileTabProps {
  profile: CarProfile;
  settings: AppSettings;
  demoMode: boolean;
  saving: boolean;
  onSaveProfile: (profile: CarProfile) => Promise<void>;
  onSaveSettings: (settings: Partial<AppSettings>) => Promise<void>;
  onApiUrlChanged: () => void;
  onAddToHomeScreen: () => void;
}

export function CarProfileTab({
  profile,
  settings,
  demoMode,
  saving,
  onSaveProfile,
  onSaveSettings,
  onApiUrlChanged,
  onAddToHomeScreen,
}: CarProfileTabProps) {
  const [main, setMain] = useState(profile.main);
  const [specs, setSpecs] = useState<CarSpecItem[]>(profile.specs);
  const [dirty, setDirty] = useState(false);
  const [copiedField, setCopiedField] = useState<'vin' | 'vinCn' | null>(null);
  const [newSpecLabel, setNewSpecLabel] = useState('');
  const [newSpecValue, setNewSpecValue] = useState('');
  const [showPresets, setShowPresets] = useState(false);
  const [apiUrlInput, setApiUrlInput] = useState(() => resolveApiUrl());
  const [accessKeyInput, setAccessKeyInput] = useState(() => resolveAccessKey());
  const [magicLinkInput, setMagicLinkInput] = useState('');
  const [showConnection, setShowConnection] = useState(false);
  const [fuelPriceInput, setFuelPriceInput] = useState(() => String(settings.defaultFuelPrice || 316));
  const standalone = isStandalonePwa();

  useEffect(() => {
    setMain(profile.main);
    setSpecs(profile.specs);
    setDirty(false);
  }, [profile]);

  useEffect(() => {
    setFuelPriceInput(String(settings.defaultFuelPrice || 316));
  }, [settings.defaultFuelPrice]);

  const updateMainField = <K extends keyof typeof main>(key: K, value: (typeof main)[K]) => {
    setMain((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const updateSpec = (id: string, field: 'label' | 'value', val: string) => {
    setSpecs((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: val } : s)));
    setDirty(true);
  };

  const removeSpec = (id: string) => {
    hapticImpact('light');
    setSpecs((prev) => prev.filter((s) => s.id !== id));
    setDirty(true);
  };

  const addSpec = (labelOverride?: string) => {
    const lbl = (labelOverride ?? newSpecLabel).trim();
    if (!lbl) return;
    hapticImpact('light');
    setSpecs((prev) => [
      ...prev,
      {
        id: 'spec_' + Date.now() + '_' + Math.floor(Math.random() * 100),
        label: lbl,
        value: labelOverride ? '' : newSpecValue.trim(),
      },
    ]);
    if (!labelOverride) {
      setNewSpecLabel('');
      setNewSpecValue('');
    }
    setShowPresets(false);
    setDirty(true);
  };

  const handleSave = async () => {
    hapticImpact('medium');
    await onSaveProfile({ main, specs });
    hapticNotify('success');
    setDirty(false);
  };

  const handleCopyVin = async (field: 'vin' | 'vinCn', value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      hapticNotify('success');
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveApiUrl = () => {
    if (magicLinkInput.trim()) {
      applyConnectionString(magicLinkInput);
      setApiUrlInput(resolveApiUrl());
      setAccessKeyInput(resolveAccessKey());
      setMagicLinkInput('');
    } else {
      saveCustomApiUrl(apiUrlInput);
      saveAccessKey(accessKeyInput);
    }
    hapticNotify('success');
    onApiUrlChanged();
  };

  return (
    <div className="space-y-4">
      {/* Визитка автомобиля (KZ номер) */}
      <section className="rounded-3xl app-passport-card text-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[var(--hero-accent)] text-xs font-semibold">
              <CarFront className="w-4 h-4" />
              Паспорт автомобиля
            </div>
            <h2 className="text-lg font-bold mt-1 truncate">
              {[main.brand, main.model].filter(Boolean).join(' ') || 'Заполните данные авто'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {[main.year && `${main.year} г.`, main.engine, main.transmission, main.fuelType]
                .filter(Boolean)
                .join(' • ')}
            </p>
          </div>

          {main.plate && (
            <div className="shrink-0 bg-white text-slate-950 rounded-lg border-2 border-slate-900 px-2 py-1 flex items-center gap-1.5 shadow-sm">
              <span className="text-[9px] font-black text-sky-600 leading-none border-r border-slate-300 pr-1">
                KZ
              </span>
              <span className="text-xs font-extrabold tracking-wider font-mono uppercase">
                {main.plate}
              </span>
            </div>
          )}
        </div>

        {(main.vin || main.vinCn) && (
          <div className="mt-3 space-y-1.5">
            {main.vin && (
              <button
                type="button"
                onClick={() => handleCopyVin('vin', main.vin)}
                className="w-full bg-black/20 hover:bg-black/30 border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between text-xs font-mono transition"
              >
                <span className="truncate text-slate-200">VIN KZ: {main.vin}</span>
                <span className="flex items-center gap-1 text-[var(--hero-accent)] shrink-0 ml-2 font-sans">
                  {copiedField === 'vin' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedField === 'vin' ? 'Скопировано' : 'Копировать'}
                </span>
              </button>
            )}
            {main.vinCn && (
              <button
                type="button"
                onClick={() => handleCopyVin('vinCn', main.vinCn)}
                className="w-full bg-black/20 hover:bg-black/30 border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between text-xs font-mono transition"
              >
                <span className="truncate text-slate-200">VIN CN: {main.vinCn}</span>
                <span className="flex items-center gap-1 text-[var(--hero-accent)] shrink-0 ml-2 font-sans">
                  {copiedField === 'vinCn' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedField === 'vinCn' ? 'Скопировано' : 'Копировать'}
                </span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Основные характеристики */}
      <section className="app-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Основные сведения</h3>
          {dirty && (
            <span className="text-[11px] font-medium text-amber-400">Есть несохранённые правки</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Марка">
            <input
              type="text"
              value={main.brand}
              onChange={(e) => updateMainField('brand', e.target.value)}
              placeholder="Toyota"
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Модель">
            <input
              type="text"
              value={main.model}
              onChange={(e) => updateMainField('model', e.target.value)}
              placeholder="Camry 70"
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Год выпуска">
            <input
              type="text"
              inputMode="numeric"
              value={main.year}
              onChange={(e) => updateMainField('year', e.target.value)}
              placeholder="2020"
              className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </Field>
          <Field label="Госномер (РК)">
            <input
              type="text"
              value={main.plate}
              onChange={(e) => updateMainField('plate', e.target.value.toUpperCase())}
              placeholder="123 ABC 02"
              className="w-full app-input rounded-xl px-3 py-2 text-sm uppercase font-mono"
            />
          </Field>
        </div>

        <Field label="VIN (Казахстан)">
          <input
            type="text"
            value={main.vin || ''}
            onChange={(e) => updateMainField('vin', e.target.value.toUpperCase())}
            placeholder="Для СРТС, ОГПО, налогов"
            className="w-full app-input rounded-xl px-3 py-2 text-sm uppercase font-mono"
          />
        </Field>

        <Field label="VIN (Китай)">
          <input
            type="text"
            value={main.vinCn || ''}
            onChange={(e) => updateMainField('vinCn', e.target.value.toUpperCase())}
            placeholder="LVV... (заводской для запчастей)"
            className="w-full app-input rounded-xl px-3 py-2 text-sm uppercase font-mono"
          />
        </Field>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Двигатель">
            <input
              type="text"
              value={main.engine}
              onChange={(e) => updateMainField('engine', e.target.value)}
              placeholder="2.5 л / 2AR-FE"
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
          </Field>
          <Field label="КПП">
            <input
              type="text"
              value={main.transmission}
              onChange={(e) => updateMainField('transmission', e.target.value)}
              placeholder="АКПП 6 ст."
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Текущий пробег (км)">
            <input
              type="number"
              inputMode="numeric"
              value={main.odometer || ''}
              onChange={(e) => updateMainField('odometer', Math.max(0, Number(e.target.value) || 0))}
              placeholder="145000"
              className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </Field>
          <Field label="Дата покупки">
            <input
              type="date"
              value={main.purchaseDate}
              onChange={(e) => updateMainField('purchaseDate', e.target.value)}
              className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </Field>
        </div>

        <Field label="Топливо по умолчанию">
          <div className="flex flex-wrap gap-1.5">
            {FUEL_TYPES.map((ft) => (
              <button
                key={ft}
                type="button"
                onClick={() => updateMainField('fuelType', ft)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                  main.fuelType === ft
                    ? 'app-pill-accent'
                    : 'app-well text-[var(--text-secondary)]'
                }`}
              >
                {ft}
              </button>
            ))}
          </div>
        </Field>
      </section>

      {/* Свободный технический справочник (дополняемый пользователем) */}
      <section className="app-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Технические данные и артикулы</h3>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Заполняйте и добавляйте любые параметры — масла, шины, фильтры, лампы
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {specs.map((sp) => (
            <div key={sp.id} className="bg-[var(--bg-elevated)]/65 rounded-xl p-2.5 space-y-1.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={sp.label}
                  onChange={(e) => updateSpec(sp.id, 'label', e.target.value)}
                  placeholder="Название параметра"
                  className="flex-1 bg-transparent text-xs font-semibold text-[var(--text-secondary)] focus:text-[var(--text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => removeSpec(sp.id)}
                  className="text-[var(--text-muted)] hover:text-rose-400 p-1"
                  aria-label="Удалить параметр"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={sp.value}
                onChange={(e) => updateSpec(sp.id, 'value', e.target.value)}
                placeholder="Укажите значение или артикул..."
                className="w-full app-input rounded-lg px-2.5 py-1.5 text-sm"
              />
            </div>
          ))}
        </div>

        {/* Добавление нового параметра */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Добавить своё поле</span>
            <button
              type="button"
              onClick={() => setShowPresets((v) => !v)}
              className="text-xs font-semibold text-[var(--accent)]"
            >
              {showPresets ? 'Скрыть шаблоны' : 'Выбрать из шаблонов'}
            </button>
          </div>

          {showPresets && (
            <div className="flex flex-wrap gap-1.5 pb-1">
              {SPEC_PRESETS.filter((p) => !specs.some((s) => s.label === p)).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => addSpec(preset)}
                  className="text-[11px] px-2.5 py-1 rounded-full app-pill-accent transition"
                >
                  + {preset}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2">
            <input
              type="text"
              value={newSpecLabel}
              onChange={(e) => setNewSpecLabel(e.target.value)}
              placeholder="Название (напр. Масло в редуктор / Номер ключа)"
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={newSpecValue}
                onChange={(e) => setNewSpecValue(e.target.value)}
                placeholder="Значение"
                className="flex-1 app-input rounded-xl px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => addSpec()}
                disabled={!newSpecLabel.trim()}
                className="px-3.5 py-2 rounded-xl app-btn-primary text-xs font-semibold flex items-center gap-1 active:scale-95 transition disabled:opacity-40 shrink-0"
              >
                <Plus className="w-4 h-4" />
                Добавить
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Кнопка сохранения паспорта */}
      <button
        type="button"
        onClick={handleSave}
        disabled={saving || !dirty}
        className={`w-full py-3.5 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 transition active:scale-[0.99] ${
          dirty
            ? 'app-btn-primary'
            : 'app-card text-[var(--text-secondary)] opacity-60'
        }`}
      >
        <Save className="w-4 h-4" />
        {saving ? 'Сохранение в Google Таблицу...' : dirty ? 'Сохранить изменения паспорта' : 'Все данные сохранены'}
      </button>

      {/* Иконка на главный экран iPhone */}
      <section className="app-card rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="text-sm font-semibold">Отдельная иконка на iPhone</h3>
          </div>
          {standalone && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
              Без Telegram
            </span>
          )}
        </div>
        {standalone ? (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Приложение уже запущено напрямую с главного экрана iPhone без Telegram. Синхронизация с Google Таблицей и сканер чеков ОФД работают автономно.
          </p>
        ) : (
          <>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Чтобы открывать АвтоУчёт напрямую с рабочего стола iPhone <strong>без запуска Telegram</strong>: отправьте боту команду <code>/iphone</code>, откройте личную ссылку в Safari → <strong>Поделиться (↑) → На экран «Домой»</strong>.
            </p>
            <button
              type="button"
              onClick={onAddToHomeScreen}
              className="w-full py-2.5 rounded-xl app-pill-accent text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition"
            >
              <Smartphone className="w-4 h-4" />
              Как вывести иконку без Telegram
            </button>
          </>
        )}
      </section>

      {/* Общие настройки топлива */}
      <section className="app-card rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Fuel className="w-4 h-4 text-[var(--accent)]" />
          Общие настройки топлива
        </h3>
        <p className="text-[11px] text-[var(--text-secondary)]">
          Подставляется автоматически при новой заправке. Если изменить цену прямо в форме расхода — она тоже запомнится автоматически.
        </p>
        <div className="flex items-end gap-2">
          <label className="flex-1 space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Цена {main.fuelType || 'АИ-95'} (₸/л)
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.5"
              value={fuelPriceInput}
              onChange={(e) => setFuelPriceInput(e.target.value)}
              placeholder="316"
              className="w-full app-input rounded-xl px-3 py-2 text-sm font-bold tabular-nums"
            />
          </label>
          <button
            type="button"
            disabled={saving || !(parseFloat(fuelPriceInput) > 0)}
            onClick={async () => {
              const p = parseFloat(fuelPriceInput.replace(',', '.'));
              if (!(p > 0)) return;
              hapticImpact('medium');
              await onSaveSettings({ defaultFuelPrice: Math.round(p * 100) / 100 });
              hapticNotify('success');
            }}
            className="h-[38px] px-4 rounded-xl app-btn-primary text-xs font-semibold active:scale-95 transition disabled:opacity-40 shrink-0"
          >
            Сохранить
          </button>
        </div>
      </section>

      {/* Настройки уведомлений и подключения */}
      <section className="app-card rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--accent)]" />
          Настройки уведомлений
        </h3>

        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <div className="min-w-0">
            <div className="text-xs font-medium">Еженедельная сводка каждую субботу в 19:00</div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Если выключено — бот пишет в субботу в 19:00 только когда приближается или просрочено ТО
            </div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(settings.weeklyDigestAlways)}
            onChange={(e) => onSaveSettings({ weeklyDigestAlways: e.target.checked })}
            className="w-5 h-5 accent-[var(--accent-strong)] shrink-0"
          />
        </label>
      </section>

      {/* Блок подключения Google Apps Script */}
      <section className="app-card rounded-2xl p-4 space-y-2.5">
        <button
          type="button"
          onClick={() => setShowConnection((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-semibold">Google Таблица (API)</span>
          </div>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              demoMode ? 'bg-amber-500/15 text-amber-400' : 'bg-emerald-500/15 text-emerald-400'
            }`}
          >
            {demoMode ? 'Демо-режим' : 'Подключено'}
          </span>
        </button>

        {showConnection && (
          <div className="pt-2 space-y-2.5 border-t border-[var(--border-subtle)]">
            <p className="text-[11px] text-[var(--text-secondary)]">
              Для автономного входа без Telegram вставьте личную ссылку из команды <code>/iphone</code> вашего бота:
            </p>
            <input
              type="text"
              value={magicLinkInput}
              onChange={(e) => setMagicLinkInput(e.target.value)}
              placeholder="Вставьте ссылку из /iphone целиком..."
              className="w-full app-input rounded-xl px-3 py-2 text-xs font-mono"
            />
            <details className="text-[11px] text-[var(--text-secondary)]">
              <summary className="cursor-pointer select-none py-1">Ручные поля (URL и ключ)</summary>
              <div className="space-y-2 pt-2">
                <input
                  type="url"
                  value={apiUrlInput}
                  onChange={(e) => setApiUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full app-input rounded-xl px-3 py-2 text-xs font-mono"
                />
                <input
                  type="password"
                  value={accessKeyInput}
                  onChange={(e) => setAccessKeyInput(e.target.value)}
                  placeholder="Ключ доступа (32 символа)"
                  className="w-full app-input rounded-xl px-3 py-2 text-xs font-mono"
                />
              </div>
            </details>
            <button
              type="button"
              onClick={handleSaveApiUrl}
              className="w-full py-2.5 rounded-xl app-btn-primary text-xs font-semibold transition"
            >
              Подключить Google Таблицу
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="text-[11px] font-medium text-[var(--text-secondary)]">{label}</span>
      {children}
    </label>
  );
}
