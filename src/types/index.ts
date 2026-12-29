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

export interface Expense {
  id: string;
  date: string;
  category: CategoryId;
  amount: number;
  odometer: number;
  title: string;
  partNumber: string;
  vendor: string;
  fuelType: string;
  liters: number;
  pricePerLiter: number;
  fullTank: boolean;
  consumption: number;
  comment: string;
  receiptUrl: string;
  createdAt: string;
}

export interface MaintenanceItem {
  id: string;
  name: string;
  category: CategoryId;
  intervalKm: number;
  intervalMonths: number;
  lastKm: number;
  lastDate: string;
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
  progress: number;
}
