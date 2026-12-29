import { CATEGORY_MAP } from '../constants/categories';
import { Expense } from '../types';
import { getTodayISO } from './format';

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (/[";,\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportExpensesToCsv(expenses: Expense[], carName = 'auto') {
  const headers = [
    'Дата',
    'Категория',
    'Сумма (₸)',
    'Пробег (км)',
    'Название',
    'Артикул',
    'АЗС / СТО',
    'Топливо',
    'Литры',
    'Цена/л (₸)',
    'Полный бак',
    'Расход (л/100км)',
    'Комментарий',
    'Чек ОФД',
  ];

  const rows = expenses.map((e) => [
    e.date,
    CATEGORY_MAP[e.category]?.label || e.category,
    e.amount,
    e.odometer || '',
    e.title,
    e.partNumber,
    e.vendor,
    e.fuelType,
    e.liters || '',
    e.pricePerLiter || '',
    e.category === 'fuel' ? (e.fullTank ? 'Да' : 'Нет') : '',
    e.consumption || '',
    e.comment,
    e.receiptUrl,
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(';')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = carName.replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_').slice(0, 24) || 'auto';
  link.href = url;
  link.download = `AutoUchet_${safeName}_${getTodayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
