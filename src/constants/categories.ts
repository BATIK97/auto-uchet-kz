import { CategoryId, FuelType } from '../types';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  color: string;
  bgClass: string;
  textClass: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'fuel',
    label: 'Топливо (АЗС)',
    shortLabel: 'Топливо',
    color: '#F59E0B',
    bgClass: 'bg-amber-500/15',
    textClass: 'text-amber-400',
  },
  {
    id: 'maintenance',
    label: 'ТО (масло / фильтры)',
    shortLabel: 'ТО',
    color: '#3B82F6',
    bgClass: 'bg-blue-500/15',
    textClass: 'text-blue-400',
  },
  {
    id: 'parts',
    label: 'Запчасти',
    shortLabel: 'Запчасти',
    color: '#6366F1',
    bgClass: 'bg-indigo-500/15',
    textClass: 'text-indigo-400',
  },
  {
    id: 'repair',
    label: 'Ремонт / СТО',
    shortLabel: 'Ремонт',
    color: '#F97316',
    bgClass: 'bg-orange-500/15',
    textClass: 'text-orange-400',
  },
  {
    id: 'wash',
    label: 'Мойка / химия',
    shortLabel: 'Мойка',
    color: '#38BDF8',
    bgClass: 'bg-sky-500/15',
    textClass: 'text-sky-400',
  },
  {
    id: 'tires',
    label: 'Шины / шиномонтаж',
    shortLabel: 'Шины',
    color: '#06B6D4',
    bgClass: 'bg-cyan-500/15',
    textClass: 'text-cyan-400',
  },
  {
    id: 'docs',
    label: 'Страховка / Налог / ТОсм',
    shortLabel: 'Документы',
    color: '#EC4899',
    bgClass: 'bg-pink-500/15',
    textClass: 'text-pink-400',
  },
  {
    id: 'toll',
    label: 'Платные дороги',
    shortLabel: 'Дороги',
    color: '#A855F7',
    bgClass: 'bg-purple-500/15',
    textClass: 'text-purple-400',
  },
  {
    id: 'parking',
    label: 'Парковка / Штрафы',
    shortLabel: 'Парковка',
    color: '#FB7185',
    bgClass: 'bg-rose-500/15',
    textClass: 'text-rose-400',
  },
  {
    id: 'other',
    label: 'Прочее',
    shortLabel: 'Прочее',
    color: '#94A3B8',
    bgClass: 'bg-slate-500/15',
    textClass: 'text-slate-400',
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>
);

export const FUEL_TYPES: FuelType[] = ['АИ-95', 'АИ-92', 'АИ-98', 'ДТ', 'Газ'];

export const DEFAULT_FUEL_TYPE: FuelType = 'АИ-95';

export const SPEC_PRESETS: string[] = [
  'Масло ДВС (вязкость / объём)',
  'Масло АКПП / вариатора',
  'Антифриз (допуск / объём)',
  'Шины лето (размер / давление)',
  'Шины зима (размер / давление)',
  'АКБ (ёмкость / полярность)',
  'Артикул масляного фильтра',
  'Артикул воздушного фильтра',
  'Артикул салонного фильтра',
  'Свечи зажигания (артикул)',
  'Тормозные колодки (перед / зад)',
  'Лампы (ближний / дальний / ПТФ)',
  'Щётки стеклоочистителя',
  'Код краски кузова',
  'Номер полиса ОГПО ВТС',
];
