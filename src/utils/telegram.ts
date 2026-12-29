interface TgWebApp {
  initData: string;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name?: string;
      username?: string;
    };
  };
  colorScheme?: 'light' | 'dark';
  themeParams?: Record<string, string>;
  version?: string;
  platform?: string;
  ready: () => void;
  expand: () => void;
  close: () => void;
  disableVerticalSwipes?: () => void;
  openLink?: (url: string) => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
  showScanQrPopup?: (
    params: { text?: string },
    callback?: (text: string) => boolean | void
  ) => void;
  closeScanQrPopup?: () => void;
  addToHomeScreen?: () => void;
  checkHomeScreenStatus?: (callback: (status: string) => void) => void;
  onEvent?: (eventType: string, callback: () => void) => void;
  offEvent?: (eventType: string, callback: () => void) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TgWebApp;
    };
  }
}

export function getTelegramWebApp(): TgWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function isInsideTelegram(): boolean {
  const tg = getTelegramWebApp();
  return Boolean(tg && tg.initData && tg.initData.length > 0);
}

const THEME_STORAGE_KEY = 'auto_uchet_theme_v1';

export function loadSavedTheme(): 'dark' | 'light' | null {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === 'dark' || v === 'light' ? v : null;
  } catch {
    return null;
  }
}

export function saveThemePreference(theme: 'dark' | 'light') {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

export function applyTelegramThemeColors(scheme: 'dark' | 'light') {
  const tg = getTelegramWebApp();
  if (!tg || !isInsideTelegram()) return;
  try {
    const bg = scheme === 'light' ? '#F2F4F8' : '#232730';
    tg.setHeaderColor?.(bg);
    tg.setBackgroundColor?.(bg);
  } catch {
    // ignore
  }
}

export function initTelegramApp(): 'dark' | 'light' {
  const saved = loadSavedTheme();
  const tg = getTelegramWebApp();
  const inTg = isInsideTelegram();

  if (tg && inTg) {
    try {
      tg.ready();
      tg.expand();
      tg.disableVerticalSwipes?.();
      const scheme = saved ?? (tg.colorScheme === 'light' ? 'light' : 'dark');
      applyTelegramThemeColors(scheme);
      return scheme;
    } catch {
      return saved ?? 'dark';
    }
  }

  return saved ?? 'dark';
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'light') {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred(style);
  } catch {
    // ignore outside Telegram
  }
}

export function hapticNotify(type: 'success' | 'warning' | 'error') {
  try {
    getTelegramWebApp()?.HapticFeedback?.notificationOccurred(type);
  } catch {
    // ignore outside Telegram
  }
}

export function hapticSelection() {
  try {
    getTelegramWebApp()?.HapticFeedback?.selectionChanged();
  } catch {
    // ignore outside Telegram
  }
}

export function canUseNativeQrScanner(): boolean {
  const tg = getTelegramWebApp();
  return Boolean(tg && typeof tg.showScanQrPopup === 'function' && isInsideTelegram());
}

export function openNativeQrScanner(onResult: (qrText: string) => void): boolean {
  const tg = getTelegramWebApp();
  if (!tg || typeof tg.showScanQrPopup !== 'function') return false;
  try {
    tg.showScanQrPopup(
      { text: 'Наведите камеру на QR-код фискального чека ОФД' },
      (scannedText: string) => {
        if (scannedText) {
          hapticNotify('success');
          onResult(scannedText);
          return true; // закрывает сканер
        }
        return false;
      }
    );
    return true;
  } catch {
    return false;
  }
}

export function openExternalUrl(url: string) {
  const tg = getTelegramWebApp();
  if (tg && typeof tg.openLink === 'function' && isInsideTelegram()) {
    tg.openLink(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function canAddToHomeScreen(): boolean {
  const tg = getTelegramWebApp();
  return Boolean(tg && typeof tg.addToHomeScreen === 'function' && isInsideTelegram());
}

export function triggerAddToHomeScreen(): 'triggered' | 'unsupported' {
  const tg = getTelegramWebApp();
  if (!tg || typeof tg.addToHomeScreen !== 'function' || !isInsideTelegram()) {
    return 'unsupported';
  }
  try {
    hapticImpact('medium');
    tg.addToHomeScreen();
    return 'triggered';
  } catch {
    return 'unsupported';
  }
}
