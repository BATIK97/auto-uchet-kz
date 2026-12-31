export type CategoryId =
  | 'fuel'
  | 'maintenance'
  | 'parts'
  | 'repair'
  | 'wash'
  | 'tires'
  | 'docs'
  | 'toll'
  | 'parking'
  | 'other';

export type FuelType = 'АИ-95' | 'АИ-92' | 'АИ-98' | 'ДТ' | 'Газ';

export interface ReceiptItem {
  name: string;
  quantity: number;
  price: number;
  sum: number;
  barcode?: string;
}

export interface FuelReceiptMatch {
  isFuel: boolean;
  fuelType: string;
  liters: number;
  pricePerLiter: number;
  fuelSum: number;
  itemName: string;
}

export interface ReceiptFetchResult {
  available: boolean;
  provider?: string;
  merchantName?: string;
  date?: string;
  totalSum?: number;
  items: ReceiptItem[];
  fuel?: FuelReceiptMatch;
  reason?: string;
}

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  category: CategoryId;
  amount: number; // KZT
  odometer: number; // km
  title: string;
  partNumber: string;
  vendor: string;
  fuelType: string;
  liters: number;
  pricePerLiter: number;
  fullTank: boolean;
  consumption: number; // L/100km
  comment: string;
  receiptUrl: string;
  receiptItemsCount?: number;
  createdAt: string;
}

export interface MaintenanceItem {
  id: string;
  name: string;
  category: CategoryId;
  intervalKm: number;
  intervalMonths: number;
  lastKm: number;
  lastDate: string; // YYYY-MM-DD
  warnKm: number;
  warnDays: number;
  partSpec: string;
  active: boolean;
  lastNotified: string;
}

export interface CarProfileMain {
  brand: string;
  model: string;
  year: string;
  plate: string;
  vin: string;
  vinCn: string;
  engine: string;
  transmission: string;
  fuelType: string;
  odometer: number;
  purchaseDate: string;
}

export interface CarSpecItem {
  id: string;
  label: string;
  value: string;
}

export interface CarProfile {
  main: CarProfileMain;
  specs: CarSpecItem[];
}

export interface AppSettings {
  currency: string;
  currencySymbol: string;
  defaultFuelType: string;
  defaultFuelPrice: number;
  timezone: string;
  reminderDay: string;
  reminderHour: string;
  weeklyDigestAlways: boolean;
}

export interface AppState {
  expenses: Expense[];
  maintenance: MaintenanceItem[];
  carProfile: CarProfile;
  settings: AppSettings;
  serverTime?: string;
}

export type TabId = 'dashboard' | 'history' | 'maintenance' | 'car';
export type PeriodFilter = 'month' | 'year' | 'all';

export interface MaintenanceEval {
  status: 'overdue' | 'warning' | 'ok';
  remKm: number | null;
  remDays: number | null;
  nextKm: number | null;
  nextDate: string | null;
  progress: number; // 0..100 (% использованного ресурса)
}
