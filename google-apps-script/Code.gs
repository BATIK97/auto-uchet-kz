/**
 * ============================================================================
 * АвтоУчёт KZ — Бэкенд Google Apps Script (API + Telegram Bot + Напоминания)
 * ============================================================================
 * 1. База данных: Google Таблица (листы Expenses, Maintenance, CarProfile, Settings)
 * 2. Безопасность: криптографическая проверка Telegram WebApp initData (HMAC-SHA256)
 *    + строгий белый список ALLOWED_USER_ID (доступ только владельцу).
 * 3. Бот: быстрый ввод расходов текстом/ссылкой ОФД РК, команды /start /status /to /remind,
 *    кнопка отмены (удаления) записи.
 * 4. Напоминания: автоматический триггер каждую субботу в 19:00 (UTC+5, Asia/Almaty).
 */

const TZ = 'Asia/Almaty';

const SHEET_NAMES = {
  EXPENSES: 'Expenses',
  MAINTENANCE: 'Maintenance',
  CAR_PROFILE: 'CarProfile',
  SETTINGS: 'Settings',
};

const EXPENSE_HEADERS = [
  'id',
  'date',
  'category',
  'amount',
  'odometer',
  'title',
  'partNumber',
  'vendor',
  'fuelType',
  'liters',
  'pricePerLiter',
  'fullTank',
  'consumption',
  'comment',
  'receiptUrl',
  'createdAt',
];

const MAINTENANCE_HEADERS = [
  'id',
  'name',
  'category',
  'intervalKm',
  'intervalMonths',
  'lastKm',
  'lastDate',
  'warnKm',
  'warnDays',
  'partSpec',
  'active',
  'lastNotified',
];

const PROFILE_HEADERS = ['section', 'key', 'label', 'value'];
const SETTINGS_HEADERS = ['key', 'value', 'description'];

const CATEGORY_LABELS = {
  fuel: '⛽ Топливо',
  maintenance: '🛢 ТО (масло/фильтры)',
  parts: '⚙️ Запчасти',
  repair: '🔧 Ремонт / СТО',
  wash: '🧼 Мойка / химия',
  tires: '🛞 Шины / шиномонтаж',
  docs: '📄 Страховка / Налог / ТОсм',
  toll: '🛣 Платные дороги',
  parking: '🅿️ Парковка / Штрафы',
  other: '📦 Прочее',
};

// ============================================================================
// 1. ПЕРВИЧНАЯ НАСТРОЙКА (ЗАПУСКАЕТСЯ ВРУЧНУЮ В РЕДАКТОРЕ APPS SCRIPT)
// ============================================================================

function saveConfig() {
  const props = PropertiesService.getScriptProperties();
  props.setProperties({
    BOT_TOKEN: 'ВСТАВЬТЕ_ТОКЕН_БОТА_ОТ_BOTFATHER',
    ALLOWED_USER_ID: 'ВСТАВЬТЕ_ВАШ_TELEGRAM_ID',
    WEBAPP_URL: 'https://batik97.github.io/auto-uchet-kz/',
    GAS_WEBAPP_URL: 'https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec',
  });
  Logger.log('Свойства скрипта сохранены. Проверьте значения в Настройках проекта.');
}

function initSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const expSheet = getOrCreateSheet_(ss, SHEET_NAMES.EXPENSES, EXPENSE_HEADERS);
  expSheet.getRange('B:B').setNumberFormat('@');
  expSheet.getRange('P:P').setNumberFormat('@');

  const mntSheet = getOrCreateSheet_(ss, SHEET_NAMES.MAINTENANCE, MAINTENANCE_HEADERS);
  mntSheet.getRange('G:G').setNumberFormat('@');
  mntSheet.getRange('L:L').setNumberFormat('@');

  if (mntSheet.getLastRow() <= 1) {
    const today = formatDateISO_(new Date());
    const defaultMaintenance = [
      ['mnt_oil_engine', 'Масло ДВС и масляный фильтр', 'maintenance', 7500, 12, 0, today, 500, 14, '5W-30 / 5W-40 (укажите допуск и артикул)', true, ''],
      ['mnt_air_filter', 'Воздушный фильтр двигателя', 'maintenance', 15000, 12, 0, today, 1000, 14, '', true, ''],
      ['mnt_cabin_filter', 'Салонный фильтр', 'maintenance', 10000, 6, 0, today, 1000, 14, '', true, ''],
      ['mnt_oil_atf', 'Масло АКПП / вариатора', 'maintenance', 50000, 48, 0, today, 2000, 30, '', true, ''],
      ['mnt_spark_plugs', 'Свечи зажигания', 'maintenance', 30000, 36, 0, today, 1500, 30, '', true, ''],
      ['mnt_brake_fluid', 'Тормозная жидкость', 'maintenance', 40000, 24, 0, today, 2000, 30, 'DOT 4', true, ''],
      ['mnt_timing', 'Ремень / цепь ГРМ', 'maintenance', 80000, 60, 0, today, 3000, 30, '', true, ''],
      ['mnt_ogpo', 'Страховка ОГПО ВТС', 'docs', 0, 12, 0, today, 0, 14, 'Обязательное страхование РК', true, ''],
      ['mnt_tech_inspect', 'Техосмотр', 'docs', 0, 12, 0, today, 0, 14, '', true, ''],
      ['mnt_tax', 'Налог на транспорт', 'docs', 0, 12, 0, today, 0, 21, 'Оплата до 1 апреля (КГД РК)', true, ''],
    ];
    mntSheet.getRange(2, 1, defaultMaintenance.length, MAINTENANCE_HEADERS.length).setValues(defaultMaintenance);
  }

  const profSheet = getOrCreateSheet_(ss, SHEET_NAMES.CAR_PROFILE, PROFILE_HEADERS);
  profSheet.getRange('D:D').setNumberFormat('@');
  if (profSheet.getLastRow() <= 1) {
    const defaultProfile = [
      ['main', 'brand', 'Марка', ''],
      ['main', 'model', 'Модель', ''],
      ['main', 'year', 'Год выпуска', ''],
      ['main', 'plate', 'Госномер', ''],
      ['main', 'vin', 'VIN-код', ''],
      ['main', 'engine', 'Двигатель', ''],
      ['main', 'transmission', 'КПП', ''],
      ['main', 'fuelType', 'Топливо по умолчанию', 'АИ-95'],
      ['main', 'odometer', 'Текущий пробег (км)', '0'],
      ['main', 'purchaseDate', 'Дата покупки', ''],
      ['spec', 'spec_oil', 'Масло ДВС (вязкость / объём)', ''],
      ['spec', 'spec_tires_summer', 'Шины лето (размер / давление)', ''],
      ['spec', 'spec_tires_winter', 'Шины зима (размер / давление)', ''],
      ['spec', 'spec_battery', 'АКБ (ёмкость / полярность)', ''],
      ['spec', 'spec_filter_oil', 'Артикул масляного фильтра', ''],
      ['spec', 'spec_filter_air', 'Артикул воздушного фильтра', ''],
      ['spec', 'spec_filter_cabin', 'Артикул салонного фильтра', ''],
      ['spec', 'spec_lamps', 'Лампы (ближний / дальний / ПТФ)', ''],
      ['spec', 'spec_wipers', 'Щётки стеклоочистителя', ''],
      ['spec', 'spec_paint', 'Код краски кузова', ''],
    ];
    profSheet.getRange(2, 1, defaultProfile.length, PROFILE_HEADERS.length).setValues(defaultProfile);
  }

  const setSheet = getOrCreateSheet_(ss, SHEET_NAMES.SETTINGS, SETTINGS_HEADERS);
  if (setSheet.getLastRow() <= 1) {
    const defaultSettings = [
      ['currency', 'KZT', 'Код валюты'],
      ['currencySymbol', '₸', 'Символ валюты'],
      ['defaultFuelType', 'АИ-95', 'Топливо по умолчанию'],
      ['timezone', TZ, 'Часовой пояс Казахстана (UTC+5)'],
      ['reminderDay', 'SATURDAY', 'День недели напоминания'],
      ['reminderHour', '19', 'Час напоминания (UTC+5)'],
      ['weeklyDigestAlways', 'false', 'Присылать сводку каждую субботу даже без просрочек ТО (true/false)'],
    ];
    setSheet.getRange(2, 1, defaultSettings.length, SETTINGS_HEADERS.length).setValues(defaultSettings);
  }

  Logger.log('Таблица успешно инициализирована.');
}

function setupBotAndTrigger() {
  const cfg = getConfig_();
  if (!cfg.botToken || cfg.botToken.indexOf('ВСТАВЬТЕ') === 0) {
    throw new Error('Сначала укажите BOT_TOKEN в Свойствах скрипта (или через saveConfig).');
  }
  if (!cfg.gasWebappUrl || cfg.gasWebappUrl.indexOf('YOUR_DEPLOY_ID') !== -1) {
    throw new Error('Сначала опубликуйте Веб-приложение и сохраните его /exec URL в GAS_WEBAPP_URL.');
  }

  const whRes = tgApi_(cfg.botToken, 'setWebhook', {
    url: cfg.gasWebappUrl,
    allowed_updates: ['message', 'callback_query'],
  });
  Logger.log('setWebhook: ' + JSON.stringify(whRes));

  const cmdRes = tgApi_(cfg.botToken, 'setMyCommands', {
    commands: [
      { command: 'start', description: 'Открыть приложение АвтоУчёт KZ' },
      { command: 'status', description: 'Сводка расходов и пробега' },
      { command: 'to', description: 'Состояние регламента ТО' },
      { command: 'remind', description: 'Проверить и прислать напоминания' },
      { command: 'help', description: 'Примеры быстрого ввода расходов' },
    ],
  });
  Logger.log('setMyCommands: ' + JSON.stringify(cmdRes));

  if (cfg.webAppUrl && cfg.webAppUrl.indexOf('YOUR_GITHUB_USER') === -1) {
    const appUrlWithApi = buildMiniAppUrl_(cfg.webAppUrl, cfg.gasWebappUrl);
    const menuRes = tgApi_(cfg.botToken, 'setChatMenuButton', {
      chat_id: Number(cfg.allowedUserId),
      menu_button: {
        type: 'web_app',
        text: 'АвтоУчёт',
        web_app: { url: appUrlWithApi },
      },
    });
    Logger.log('setChatMenuButton: ' + JSON.stringify(menuRes));
  }

  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'sendWeeklyMaintenanceReminder') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('sendWeeklyMaintenanceReminder')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SATURDAY)
    .atHour(19)
    .inTimezone(TZ)
    .create();

  Logger.log('Триггер на субботу 19:00 (Asia/Almaty) успешно создан!');

  sendTgMessage_(
    cfg.botToken,
    cfg.allowedUserId,
    '✅ <b>АвтоУчёт KZ подключён!</b>\n\n• Webhook бота активен\n• Напоминания по ТО: <b>каждую субботу в 19:00</b> (UTC+5)\n• Быстрый ввод расходов в чат работает (нажмите /help для примеров)',
    buildOpenAppKeyboard_(cfg)
  );
}

// ============================================================================
// 2. HTTP-ОБРАБОТЧИКИ (MINI APP API + TELEGRAM WEBHOOK)
// ============================================================================

function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'AutoUchetKZ',
    timezone: TZ,
    timestamp: new Date().toISOString(),
  });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);

    if (typeof payload.update_id !== 'undefined') {
      handleTelegramUpdate_(payload);
      return jsonResponse_({ ok: true });
    }

    const cfg = getConfig_();
    const auth = verifyTelegramInitData_(payload.initData || '', cfg.botToken, cfg.allowedUserId);
    if (!auth.ok) {
      return jsonResponse_({ ok: false, error: auth.error, code: 403 });
    }

    const action = String(payload.action || '');
    const data = payload.data || {};
    let result;

    const isWriteAction = action !== 'getState';
    const lock = isWriteAction ? LockService.getScriptLock() : null;
    if (lock) {
      lock.waitLock(15000);
    }

    try {
      switch (action) {
        case 'getState':
          result = getFullState_();
          break;
        case 'addExpense':
          result = addExpense_(data);
          break;
        case 'updateExpense':
          result = updateExpense_(data);
          break;
        case 'deleteExpense':
          result = deleteExpense_(data.id);
          break;
        case 'completeMaintenance':
          result = completeMaintenance_(data);
          break;
        case 'saveMaintenanceItem':
          result = saveMaintenanceItem_(data);
          break;
        case 'deleteMaintenanceItem':
          result = deleteMaintenanceItem_(data.id);
          break;
        case 'saveCarProfile':
          result = saveCarProfile_(data);
          break;
        case 'saveSettings':
          result = saveSettings_(data);
          break;
        case 'testReminder':
          sendWeeklyMaintenanceReminder(true);
          result = { sent: true };
          break;
        default:
          return jsonResponse_({ ok: false, error: 'Неизвестное действие: ' + action, code: 400 });
      }
    } finally {
      if (lock) lock.releaseLock();
    }

    return jsonResponse_({ ok: true, data: result });
  } catch (err) {
    Logger.log('doPost error: ' + err + '\n' + (err && err.stack ? err.stack : ''));
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
      code: 500,
    });
  }
}

// ============================================================================
// 3. КРИПТОГРАФИЧЕСКАЯ ПРОВЕРКА TELEGRAM INITDATA (HMAC-SHA256)
// ============================================================================

function verifyTelegramInitData_(initData, botToken, allowedUserId) {
  if (!botToken || !allowedUserId) {
    return { ok: false, error: 'На сервере не настроены BOT_TOKEN или ALLOWED_USER_ID' };
  }
  if (!initData || typeof initData !== 'string') {
    return { ok: false, error: 'Отсутствует Telegram initData. Откройте приложение через Telegram.' };
  }

  const pairs = initData.split('&');
  const map = {};
  let receivedHash = '';

  for (let i = 0; i < pairs.length; i++) {
    const idx = pairs[i].indexOf('=');
    if (idx === -1) continue;
    const key = decodeURIComponent(pairs[i].slice(0, idx));
    const val = decodeURIComponent(pairs[i].slice(idx + 1).replace(/\+/g, ' '));
    if (key === 'hash') {
      receivedHash = val.toLowerCase();
    } else {
      map[key] = val;
    }
  }

  if (!receivedHash) {
    return { ok: false, error: 'В initData отсутствует подпись hash' };
  }

  const sortedKeys = Object.keys(map).sort();
  const dataCheckString = sortedKeys.map(function (k) {
    return k + '=' + map[k];
  }).join('\n');

  const secretKeyBytes = Utilities.computeHmacSha256Signature(botToken, 'WebAppData');
  const dataBytes = Utilities.newBlob(dataCheckString, 'text/plain').getBytes();
  const calcHashBytes = Utilities.computeHmacSha256Signature(dataBytes, secretKeyBytes);
  const calcHashHex = bytesToHex_(calcHashBytes);

  if (calcHashHex !== receivedHash) {
    return { ok: false, error: 'Неверная криптографическая подпись Telegram' };
  }

  const authDate = Number(map.auth_date || 0);
  const nowSec = Math.floor(Date.now() / 1000);
  if (authDate > 0 && nowSec - authDate > 86400) {
    return { ok: false, error: 'Сессия Telegram устарела. Закройте и откройте Mini App заново.' };
  }

  let userObj = null;
  try {
    userObj = JSON.parse(map.user || '{}');
  } catch (e) {
    return { ok: false, error: 'Некорректные данные пользователя Telegram' };
  }

  if (String(userObj.id || '') !== String(allowedUserId).trim()) {
    return { ok: false, error: 'Доступ запрещён: приложение предназначено только для владельца' };
  }

  return { ok: true, user: userObj };
}

function bytesToHex_(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = (bytes[i] < 0 ? bytes[i] + 256 : bytes[i]).toString(16);
    out += b.length === 1 ? '0' + b : b;
  }
  return out;
}

// ============================================================================
// 4. CRUD-ОПЕРАЦИИ С GOOGLE ТАБЛИЦЕЙ
// ============================================================================

function getFullState_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);

  return {
    expenses: readExpenses_(ss),
    maintenance: readMaintenance_(ss),
    carProfile: readCarProfile_(ss),
    settings: readSettings_(ss),
    serverTime: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss'+05:00'"),
  };
}

function readExpenses_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.EXPENSES);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const list = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[0]) continue;
    list.push({
      id: String(r[0]),
      date: normalizeDateCell_(r[1]),
      category: String(r[2] || 'other'),
      amount: toNum_(r[3]),
      odometer: toNum_(r[4]),
      title: String(r[5] || ''),
      partNumber: String(r[6] || ''),
      vendor: String(r[7] || ''),
      fuelType: String(r[8] || ''),
      liters: toNum_(r[9]),
      pricePerLiter: toNum_(r[10]),
      fullTank: toBool_(r[11]),
      consumption: toNum_(r[12]),
      comment: String(r[13] || ''),
      receiptUrl: String(r[14] || ''),
      createdAt: String(r[15] || ''),
    });
  }

  list.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.odometer !== b.odometer) return b.odometer - a.odometer;
    return a.createdAt < b.createdAt ? 1 : -1;
  });

  return list;
}

function addExpense_(item) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.EXPENSES);

  const amount = toNum_(item.amount);
  if (amount <= 0) {
    throw new Error('Сумма расхода должна быть больше 0 ₸');
  }

  const id = item.id ? String(item.id) : 'exp_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  const dateStr = normalizeDateCell_(item.date) || formatDateISO_(new Date());
  const category = String(item.category || 'other');
  const odometer = Math.max(0, Math.round(toNum_(item.odometer)));
  const liters = Math.max(0, round2_(toNum_(item.liters)));
  let pricePerLiter = Math.max(0, round2_(toNum_(item.pricePerLiter)));
  if (category === 'fuel' && liters > 0 && pricePerLiter === 0) {
    pricePerLiter = round2_(amount / liters);
  }
  const fullTank = category === 'fuel' ? toBool_(item.fullTank) : false;
  const fuelType = category === 'fuel' ? String(item.fuelType || 'АИ-95') : '';
  const createdAt = new Date().toISOString();

  const row = [
    id,
    dateStr,
    category,
    round2_(amount),
    odometer,
    String(item.title || '').trim(),
    String(item.partNumber || '').trim(),
    String(item.vendor || '').trim(),
    fuelType,
    liters,
    pricePerLiter,
    fullTank,
    0,
    String(item.comment || '').trim(),
    String(item.receiptUrl || '').trim(),
    createdAt,
  ];

  sheet.appendRow(row);
  const lastRow = sheet.getLastRow();
  sheet.getRange(lastRow, 2).setNumberFormat('@');
  sheet.getRange(lastRow, 16).setNumberFormat('@');

  if (category === 'fuel') {
    recalculateFuelConsumptions_(sheet);
  }
  if (odometer > 0) {
    maybeUpdateCarOdometer_(ss, odometer);
  }

  return getFullState_();
}

function updateExpense_(item) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.EXPENSES);
  const targetId = String(item.id || '');
  if (!targetId) throw new Error('Не указан ID расхода');

  const values = sheet.getDataRange().getValues();
  let rowIndex = -1;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === targetId) {
      rowIndex = i + 1;
      break;
    }
  }
  if (rowIndex === -1) throw new Error('Запись не найдена');

  const amount = toNum_(item.amount);
  if (amount <= 0) throw new Error('Сумма расхода должна быть больше 0 ₸');

  const category = String(item.category || values[rowIndex - 1][2] || 'other');
  const odometer = Math.max(0, Math.round(toNum_(item.odometer)));
  const liters = Math.max(0, round2_(toNum_(item.liters)));
  let pricePerLiter = Math.max(0, round2_(toNum_(item.pricePerLiter)));
  if (category === 'fuel' && liters > 0 && pricePerLiter === 0) {
    pricePerLiter = round2_(amount / liters);
  }
  const fullTank = category === 'fuel' ? toBool_(item.fullTank) : false;
  const fuelType = category === 'fuel' ? String(item.fuelType || 'АИ-95') : '';

  const updatedRow = [
    targetId,
    normalizeDateCell_(item.date) || normalizeDateCell_(values[rowIndex - 1][1]),
    category,
    round2_(amount),
    odometer,
    String(item.title || '').trim(),
    String(item.partNumber || '').trim(),
    String(item.vendor || '').trim(),
    fuelType,
    liters,
    pricePerLiter,
    fullTank,
    0,
    String(item.comment || '').trim(),
    String(item.receiptUrl || '').trim(),
    String(values[rowIndex - 1][15] || new Date().toISOString()),
  ];

  sheet.getRange(rowIndex, 1, 1, EXPENSE_HEADERS.length).setValues([updatedRow]);
  sheet.getRange(rowIndex, 2).setNumberFormat('@');

  recalculateFuelConsumptions_(sheet);
  if (odometer > 0) {
    maybeUpdateCarOdometer_(ss, odometer);
  }

  return getFullState_();
}

function deleteExpense_(id) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.EXPENSES);
  const targetId = String(id || '');
  const values = sheet.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === targetId) {
      sheet.deleteRow(i + 1);
      recalculateFuelConsumptions_(sheet);
      return getFullState_();
    }
  }
  throw new Error('Запись для удаления не найдена');
}

function recalculateFuelConsumptions_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return;

  const fuelRows = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (String(r[2]) === 'fuel') {
      fuelRows.push({
        rowIndex: i + 1,
        date: normalizeDateCell_(r[1]),
        odometer: toNum_(r[4]),
        liters: toNum_(r[9]),
        fullTank: toBool_(r[11]),
        createdAt: String(r[15] || ''),
      });
    }
  }

  fuelRows.sort(function (a, b) {
    if (a.odometer > 0 && b.odometer > 0 && a.odometer !== b.odometer) {
      return a.odometer - b.odometer;
    }
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.createdAt < b.createdAt ? -1 : 1;
  });

  let prevFullOdometer = 0;
  let accumulatedLiters = 0;
  const consumptionByRow = {};

  for (let i = 0; i < fuelRows.length; i++) {
    const f = fuelRows[i];
    let calc = 0;

    if (prevFullOdometer > 0) {
      accumulatedLiters += f.liters;
      if (f.fullTank && f.odometer > prevFullOdometer && accumulatedLiters > 0) {
        const dist = f.odometer - prevFullOdometer;
        if (dist >= 10) {
          const val = round2_((accumulatedLiters / dist) * 100);
          if (val >= 1 && val <= 60) {
            calc = val;
          }
        }
        prevFullOdometer = f.odometer;
        accumulatedLiters = 0;
      } else if (f.fullTank && f.odometer > 0) {
        prevFullOdometer = f.odometer;
        accumulatedLiters = 0;
      }
    } else if (f.fullTank && f.odometer > 0) {
      prevFullOdometer = f.odometer;
      accumulatedLiters = 0;
    }

    consumptionByRow[f.rowIndex] = calc;
  }

  const colValues = [];
  for (let i = 1; i < values.length; i++) {
    const rowNum = i + 1;
    if (typeof consumptionByRow[rowNum] !== 'undefined') {
      colValues.push([consumptionByRow[rowNum]]);
    } else {
      colValues.push([0]);
    }
  }
  if (colValues.length > 0) {
    sheet.getRange(2, 13, colValues.length, 1).setValues(colValues);
  }
}

function readMaintenance_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.MAINTENANCE);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const list = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[0]) continue;
    list.push({
      id: String(r[0]),
      name: String(r[1] || ''),
      category: String(r[2] || 'maintenance'),
      intervalKm: Math.round(toNum_(r[3])),
      intervalMonths: Math.round(toNum_(r[4])),
      lastKm: Math.round(toNum_(r[5])),
      lastDate: normalizeDateCell_(r[6]),
      warnKm: Math.round(toNum_(r[7])),
      warnDays: Math.round(toNum_(r[8])),
      partSpec: String(r[9] || ''),
      active: toBool_(r[10]),
      lastNotified: normalizeDateCell_(r[11]),
    });
  }
  return list;
}

function saveMaintenanceItem_(item) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.MAINTENANCE);
  const values = sheet.getDataRange().getValues();

  const id = item.id ? String(item.id) : 'mnt_' + Date.now();
  const row = [
    id,
    String(item.name || '').trim(),
    String(item.category || 'maintenance'),
    Math.max(0, Math.round(toNum_(item.intervalKm))),
    Math.max(0, Math.round(toNum_(item.intervalMonths))),
    Math.max(0, Math.round(toNum_(item.lastKm))),
    normalizeDateCell_(item.lastDate) || formatDateISO_(new Date()),
    Math.max(0, Math.round(toNum_(item.warnKm))),
    Math.max(0, Math.round(toNum_(item.warnDays))),
    String(item.partSpec || '').trim(),
    typeof item.active === 'undefined' ? true : toBool_(item.active),
    normalizeDateCell_(item.lastNotified) || '',
  ];

  let foundRow = -1;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === id) {
      foundRow = i + 1;
      break;
    }
  }

  if (foundRow !== -1) {
    sheet.getRange(foundRow, 1, 1, MAINTENANCE_HEADERS.length).setValues([row]);
    sheet.getRange(foundRow, 7).setNumberFormat('@');
  } else {
    sheet.appendRow(row);
    const lastRow = sheet.getLastRow();
    sheet.getRange(lastRow, 7).setNumberFormat('@');
  }

  return getFullState_();
}

function deleteMaintenanceItem_(id) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.MAINTENANCE);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) {
      sheet.deleteRow(i + 1);
      return getFullState_();
    }
  }
  throw new Error('Пункт регламента ТО не найден');
}

function completeMaintenance_(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.MAINTENANCE);
  const values = sheet.getDataRange().getValues();
  const targetId = String(data.id || '');

  let rowIndex = -1;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === targetId) {
      rowIndex = i + 1;
      break;
    }
  }
  if (rowIndex === -1) throw new Error('Пункт ТО не найден');

  const doneKm = Math.max(0, Math.round(toNum_(data.odometer)));
  const doneDate = normalizeDateCell_(data.date) || formatDateISO_(new Date());

  sheet.getRange(rowIndex, 6).setValue(doneKm);
  sheet.getRange(rowIndex, 7).setNumberFormat('@').setValue(doneDate);
  sheet.getRange(rowIndex, 12).setValue('');

  if (data.partSpec !== undefined && String(data.partSpec).trim() !== '') {
    sheet.getRange(rowIndex, 10).setValue(String(data.partSpec).trim());
  }

  if (doneKm > 0) {
    maybeUpdateCarOdometer_(ss, doneKm);
  }

  if (toBool_(data.createExpense) && toNum_(data.amount) > 0) {
    const itemName = String(values[rowIndex - 1][1] || 'ТО');
    const itemCat = String(values[rowIndex - 1][2] || 'maintenance');
    addExpense_({
      date: doneDate,
      category: itemCat,
      amount: toNum_(data.amount),
      odometer: doneKm,
      title: itemName,
      partNumber: String(data.partNumber || ''),
      vendor: String(data.vendor || ''),
      comment: String(data.comment || ''),
    });
  }

  return getFullState_();
}

function readCarProfile_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.CAR_PROFILE);
  const values = sheet.getDataRange().getValues();
  const main = {
    brand: '',
    model: '',
    year: '',
    plate: '',
    vin: '',
    engine: '',
    transmission: '',
    fuelType: 'АИ-95',
    odometer: 0,
    purchaseDate: '',
  };
  const specs = [];

  for (let i = 1; i < values.length; i++) {
    const section = String(values[i][0] || '');
    const key = String(values[i][1] || '');
    const label = String(values[i][2] || '');
    const val = String(values[i][3] === undefined || values[i][3] === null ? '' : values[i][3]);
    if (!key && !label) continue;

    if (section === 'main') {
      if (key === 'odometer') {
        main.odometer = Math.max(0, Math.round(toNum_(val)));
      } else {
        main[key] = val;
      }
    } else if (section === 'spec') {
      specs.push({
        id: key || ('spec_' + i),
        label: label,
        value: val,
      });
    }
  }

  return { main: main, specs: specs };
}

function saveCarProfile_(profile) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.CAR_PROFILE);

  const main = profile.main || {};
  const specs = Array.isArray(profile.specs) ? profile.specs : [];

  const mainLabels = {
    brand: 'Марка',
    model: 'Модель',
    year: 'Год выпуска',
    plate: 'Госномер',
    vin: 'VIN-код',
    engine: 'Двигатель',
    transmission: 'КПП',
    fuelType: 'Топливо по умолчанию',
    odometer: 'Текущий пробег (км)',
    purchaseDate: 'Дата покупки',
  };

  const rows = [PROFILE_HEADERS];
  const mainKeys = Object.keys(mainLabels);
  for (let i = 0; i < mainKeys.length; i++) {
    const k = mainKeys[i];
    const v = k === 'odometer' ? String(Math.max(0, Math.round(toNum_(main[k])))) : String(main[k] || '').trim();
    rows.push(['main', k, mainLabels[k], v]);
  }

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    if (!sp || !String(sp.label || '').trim()) continue;
    rows.push([
      'spec',
      String(sp.id || ('spec_' + Date.now() + '_' + i)),
      String(sp.label).trim(),
      String(sp.value || '').trim(),
    ]);
  }

  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, 4).setNumberFormat('@').setValues(rows);
  styleHeaderRow_(sheet, 4);

  return getFullState_();
}

function maybeUpdateCarOdometer_(ss, newOdometer) {
  const sheet = ss.getSheetByName(SHEET_NAMES.CAR_PROFILE);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === 'main' && String(values[i][1]) === 'odometer') {
      const current = Math.round(toNum_(values[i][3]));
      if (newOdometer > current) {
        sheet.getRange(i + 1, 4).setNumberFormat('@').setValue(String(newOdometer));
      }
      return;
    }
  }
}

function readSettings_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  const values = sheet.getDataRange().getValues();
  const settings = {
    currency: 'KZT',
    currencySymbol: '₸',
    defaultFuelType: 'АИ-95',
    timezone: TZ,
    reminderDay: 'SATURDAY',
    reminderHour: '19',
    weeklyDigestAlways: false,
  };
  for (let i = 1; i < values.length; i++) {
    const k = String(values[i][0] || '');
    const v = values[i][1];
    if (!k) continue;
    if (k === 'weeklyDigestAlways') {
      settings[k] = toBool_(v);
    } else {
      settings[k] = String(v === undefined || v === null ? '' : v);
    }
  }
  return settings;
}

function saveSettings_(newSettings) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  const values = sheet.getDataRange().getValues();
  const mapIndex = {};
  for (let i = 1; i < values.length; i++) {
    mapIndex[String(values[i][0])] = i + 1;
  }

  const allowedKeys = ['defaultFuelType', 'weeklyDigestAlways'];
  for (let i = 0; i < allowedKeys.length; i++) {
    const k = allowedKeys[i];
    if (typeof newSettings[k] === 'undefined') continue;
    const valStr = typeof newSettings[k] === 'boolean' ? String(newSettings[k]) : String(newSettings[k]);
    if (mapIndex[k]) {
      sheet.getRange(mapIndex[k], 2).setValue(valStr);
    } else {
      sheet.appendRow([k, valStr, '']);
    }
  }

  return getFullState_();
}

// ============================================================================
// 5. ЕЖЕНЕДЕЛЬНЫЕ НАПОМИНАНИЯ (СУББОТА 19:00 UTC+5)
// ============================================================================

function sendWeeklyMaintenanceReminder(forceSend) {
  const cfg = getConfig_();
  if (!cfg.botToken || !cfg.allowedUserId) return;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);

  const maintenance = readMaintenance_(ss);
  const profile = readCarProfile_(ss);
  const expenses = readExpenses_(ss);
  const settings = readSettings_(ss);
  const currentKm = profile.main.odometer || 0;
  const todayStr = formatDateISO_(new Date());

  const overdue = [];
  const warning = [];

  for (let i = 0; i < maintenance.length; i++) {
    const m = maintenance[i];
    if (!m.active) continue;
    const st = evaluateMaintenanceItem_(m, currentKm, todayStr);
    if (st.status === 'overdue') {
      overdue.push({ item: m, eval: st });
    } else if (st.status === 'warning') {
      warning.push({ item: m, eval: st });
    }
  }

  const shouldSend = Boolean(forceSend) || overdue.length > 0 || warning.length > 0 || settings.weeklyDigestAlways;
  if (!shouldSend) return;

  const now = new Date();
  const weekAgoMs = now.getTime() - 7 * 86400000;
  const currentMonthPrefix = Utilities.formatDate(now, TZ, 'yyyy-MM');
  let weekSum = 0;
  let monthSum = 0;

  for (let i = 0; i < expenses.length; i++) {
    const ex = expenses[i];
    if (ex.date && ex.date.indexOf(currentMonthPrefix) === 0) {
      monthSum += ex.amount;
    }
    const exDate = parseISODate_(ex.date);
    if (exDate && exDate.getTime() >= weekAgoMs) {
      weekSum += ex.amount;
    }
  }

  const carTitle = [profile.main.brand, profile.main.model].filter(Boolean).join(' ') || 'Ваш автомобиль';
  const lines = [];
  lines.push('🚗 <b>Напоминание АвтоУчёт KZ</b>');
  lines.push('<i>' + escapeHtml_(carTitle) + (currentKm > 0 ? ' • ' + formatNum_(currentKm) + ' км' : '') + '</i>');
  lines.push('');

  if (overdue.length > 0) {
    lines.push('🔴 <b>Просрочено / пора делать:</b>');
    for (let i = 0; i < overdue.length; i++) {
      lines.push('• <b>' + escapeHtml_(overdue[i].item.name) + '</b> — ' + overdue[i].eval.summaryText);
    }
    lines.push('');
  }

  if (warning.length > 0) {
    lines.push('🟡 <b>Скоро по регламенту:</b>');
    for (let i = 0; i < warning.length; i++) {
      lines.push('• <b>' + escapeHtml_(warning[i].item.name) + '</b> — ' + warning[i].eval.summaryText);
    }
    lines.push('');
  }

  if (overdue.length === 0 && warning.length === 0) {
    lines.push('🟢 <b>По регламенту ТО всё в норме!</b> Просроченных и ближайших работ нет.');
    lines.push('');
  }

  lines.push('📊 <b>Расходы:</b>');
  lines.push('• За 7 дней: <b>' + formatNum_(Math.round(weekSum)) + ' ₸</b>');
  lines.push('• За этот месяц: <b>' + formatNum_(Math.round(monthSum)) + ' ₸</b>');

  sendTgMessage_(cfg.botToken, cfg.allowedUserId, lines.join('\n'), buildOpenAppKeyboard_(cfg));
}

function evaluateMaintenanceItem_(m, currentKm, todayStr) {
  let remKm = null;
  let remDays = null;

  if (m.intervalKm > 0 && currentKm > 0 && m.lastKm >= 0) {
    const nextKm = m.lastKm + m.intervalKm;
    remKm = nextKm - currentKm;
  }

  if (m.intervalMonths > 0 && m.lastDate) {
    const base = parseISODate_(m.lastDate);
    const today = parseISODate_(todayStr);
    if (base && today) {
      const nextDate = new Date(base.getTime());
      nextDate.setMonth(nextDate.getMonth() + m.intervalMonths);
      remDays = Math.round((nextDate.getTime() - today.getTime()) / 86400000);
    }
  }

  let status = 'ok';
  if ((remKm !== null && remKm <= 0) || (remDays !== null && remDays <= 0)) {
    status = 'overdue';
  } else if (
    (remKm !== null && remKm <= (m.warnKm || 500)) ||
    (remDays !== null && remDays <= (m.warnDays || 14))
  ) {
    status = 'warning';
  }

  const parts = [];
  if (remKm !== null) {
    parts.push(remKm <= 0 ? 'перепробег ' + formatNum_(Math.abs(remKm)) + ' км' : 'осталось ' + formatNum_(remKm) + ' км');
  }
  if (remDays !== null) {
    parts.push(remDays <= 0 ? 'просрочено на ' + Math.abs(remDays) + ' дн.' : 'осталось ' + remDays + ' дн.');
  }

  return {
    status: status,
    remKm: remKm,
    remDays: remDays,
    summaryText: parts.join(' / ') || 'интервал не задан',
  };
}

// ============================================================================
// 6. TELEGRAM-БОТ (БЫСТРЫЙ ВВОД РАСХОДОВ + КОМАНДЫ + INLINE-КНОПКИ)
// ============================================================================

function handleTelegramUpdate_(update) {
  const cfg = getConfig_();
  if (!cfg.botToken || !cfg.allowedUserId) return;

  if (update.callback_query) {
    const cq = update.callback_query;
    if (String(cq.from.id) !== String(cfg.allowedUserId).trim()) {
      tgApi_(cfg.botToken, 'answerCallbackQuery', {
        callback_query_id: cq.id,
        text: '⛔ Доступ запрещён',
        show_alert: true,
      });
      return;
    }

    const cbData = String(cq.data || '');
    const chatId = cq.message.chat.id;
    const msgId = cq.message.message_id;

    if (cbData.indexOf('del:') === 0) {
      const expId = cbData.slice(4);
      try {
        const lock = LockService.getScriptLock();
        lock.waitLock(10000);
        try {
          deleteExpense_(expId);
        } finally {
          lock.releaseLock();
        }
        tgApi_(cfg.botToken, 'editMessageText', {
          chat_id: chatId,
          message_id: msgId,
          text: '🗑 Запись удалена из таблицы.',
        });
        tgApi_(cfg.botToken, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Удалено' });
      } catch (err) {
        tgApi_(cfg.botToken, 'answerCallbackQuery', {
          callback_query_id: cq.id,
          text: 'Не удалось удалить: ' + err.message,
          show_alert: true,
        });
      }
      return;
    }

    if (cbData.indexOf('cat:') === 0) {
      const parts = cbData.split(':');
      const expId = parts[1];
      const newCat = parts[2];
      try {
        const lock = LockService.getScriptLock();
        lock.waitLock(10000);
        try {
          const ss = SpreadsheetApp.getActiveSpreadsheet();
          const exList = readExpenses_(ss);
          const found = exList.filter(function (x) { return x.id === expId; })[0];
          if (found) {
            found.category = newCat;
            updateExpense_(found);
          }
        } finally {
          lock.releaseLock();
        }
        tgApi_(cfg.botToken, 'answerCallbackQuery', {
          callback_query_id: cq.id,
          text: 'Категория: ' + (CATEGORY_LABELS[newCat] || newCat),
        });
        tgApi_(cfg.botToken, 'editMessageReplyMarkup', {
          chat_id: chatId,
          message_id: msgId,
          reply_markup: {
            inline_keyboard: [[{ text: '❌ Удалить запись', callback_data: 'del:' + expId }]],
          },
        });
      } catch (err) {
        tgApi_(cfg.botToken, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Ошибка: ' + err.message });
      }
      return;
    }
    return;
  }

  if (!update.message || !update.message.from) return;
  const msg = update.message;
  const fromId = String(msg.from.id);
  const chatId = msg.chat.id;

  if (fromId !== String(cfg.allowedUserId).trim()) {
    sendTgMessage_(cfg.botToken, chatId, '⛔ Этот бот закрыт и предназначен только для личного использования.');
    return;
  }

  const text = String(msg.text || '').trim();
  if (!text) return;

  if (text === '/start') {
    sendTgMessage_(
      cfg.botToken,
      chatId,
      '🚗 <b>АвтоУчёт KZ</b>\n\nНажмите кнопку ниже, чтобы открыть мини-приложение, или просто напишите расход в чат.\n\n<i>Примеры быстрого ввода:</i>\n• <code>бенз 15000 55 145200 полный</code>\n• <code>мойка 4000</code>\n• <code>дороги 1400 трасса</code>\n• <code>запчасти 18500 колодки</code>\n• или отправьте ссылку из QR-кода чека ОФД',
      buildOpenAppKeyboard_(cfg)
    );
    return;
  }

  if (text === '/help') {
    sendTgMessage_(
      cfg.botToken,
      chatId,
      '📖 <b>Быстрый ввод расходов в чат:</b>\n\n' +
        '<b>Топливо (АИ-95 по умолчанию):</b>\n' +
        '<code>бенз [сумма ₸] [литры] [пробег] [полный]</code>\n' +
        '• <code>бенз 12500 48.5 145200 полный</code>\n' +
        '• <code>азс 10000 38л</code>\n' +
        '• <code>92 8000</code>\n\n' +
        '<b>Другие категории:</b>\n' +
        '• <code>то 32000 замена масла 145500</code>\n' +
        '• <code>запчасти 18500 фильтр салона</code>\n' +
        '• <code>ремонт 45000 СТО ходовка</code>\n' +
        '• <code>мойка 4000 кузов салон</code>\n' +
        '• <code>шины 12000 переобувка</code>\n' +
        '• <code>дороги 1400 платная Астана</code>\n' +
        '• <code>страховка 38000 ОГПО</code>\n' +
        '• <code>парковка 500</code> / <code>штраф 18460</code>\n\n' +
        '<b>Чек ОФД РК:</b>\n' +
        'Просто вставьте ссылку из QR-кода чека (<code>oofd.kz</code> / <code>kofd.kz</code> и др.) — бот сам вытащит сумму и дату!'
    );
    return;
  }

  if (text === '/status') {
    sendStatusSummary_(cfg, chatId);
    return;
  }

  if (text === '/to') {
    sendMaintenanceSummary_(cfg, chatId);
    return;
  }

  if (text === '/remind') {
    sendWeeklyMaintenanceReminder(true);
    return;
  }

  const parsed = parseQuickExpenseMessage_(text);
  if (!parsed) {
    sendTgMessage_(
      cfg.botToken,
      chatId,
      '🤔 Не удалось распознать сумму.\nНапишите, например: <code>бенз 15000 55 145200</code> или <code>мойка 4000</code>.\nПолная справка: /help'
    );
    return;
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let state;
  let savedId = 'exp_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  parsed.id = savedId;

  try {
    state = addExpense_(parsed);
  } finally {
    lock.releaseLock();
  }

  const saved = state.expenses.filter(function (x) { return x.id === savedId; })[0] || parsed;
  const lines = [];
  lines.push('✅ <b>Расход записан!</b>');
  lines.push((CATEGORY_LABELS[saved.category] || saved.category) + ': <b>' + formatNum_(Math.round(saved.amount)) + ' ₸</b>');
  if (saved.title) lines.push('📝 ' + escapeHtml_(saved.title));
  if (saved.category === 'fuel') {
    const fuelParts = [saved.fuelType || 'АИ-95'];
    if (saved.liters > 0) fuelParts.push(saved.liters + ' л');
    if (saved.pricePerLiter > 0) fuelParts.push(saved.pricePerLiter + ' ₸/л');
    if (saved.fullTank) fuelParts.push('полный бак');
    lines.push('⛽ ' + fuelParts.join(' • '));
    if (saved.consumption > 0) {
      lines.push('📈 Расход: <b>' + saved.consumption + ' л/100 км</b>');
    }
  }
  if (saved.odometer > 0) lines.push('🧭 Пробег: ' + formatNum_(saved.odometer) + ' км');
  if (saved.receiptUrl) lines.push('🧾 <a href="' + escapeHtml_(saved.receiptUrl) + '">Электронный чек ОФД</a>');

  const keyboard = [];
  if (parsed._fromQrOnly) {
    keyboard.push([
      { text: '⛽ Топливо', callback_data: 'cat:' + savedId + ':fuel' },
      { text: '⚙️ Запчасти', callback_data: 'cat:' + savedId + ':parts' },
      { text: '🧼 Мойка', callback_data: 'cat:' + savedId + ':wash' },
    ]);
    keyboard.push([
      { text: '🛢 ТО', callback_data: 'cat:' + savedId + ':maintenance' },
      { text: '🛣 Дороги', callback_data: 'cat:' + savedId + ':toll' },
      { text: '🔧 СТО', callback_data: 'cat:' + savedId + ':repair' },
    ]);
  }
  keyboard.push([{ text: '❌ Удалить запись', callback_data: 'del:' + savedId }]);

  sendTgMessage_(cfg.botToken, chatId, lines.join('\n'), { inline_keyboard: keyboard });
}

function parseQuickExpenseMessage_(rawText) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const profile = readCarProfile_(ss);
  const settings = readSettings_(ss);
  const currentOdo = profile.main.odometer || 0;
  const defaultFuel = settings.defaultFuelType || profile.main.fuelType || 'АИ-95';

  const urlMatch = rawText.match(/https?:\/\/[^\s]+/i);
  if (urlMatch) {
    const url = urlMatch[0];
    const qr = parseKzOfdUrl_(url);
    if (qr && qr.amount > 0) {
      const restText = rawText.replace(url, '').trim();
      const catGuess = detectCategory_(restText);
      return {
        date: qr.date || formatDateISO_(new Date()),
        category: catGuess.matched ? catGuess.category : 'other',
        amount: qr.amount,
        odometer: 0,
        title: restText || 'Чек ОФД',
        fuelType: catGuess.fuelType || defaultFuel,
        liters: 0,
        fullTank: false,
        receiptUrl: url,
        _fromQrOnly: !catGuess.matched,
      };
    }
  }

  const lower = rawText.toLowerCase();
  const catInfo = detectCategory_(rawText);
  const fullTank = /(полн|до\s*полн|фул|full|бак)/i.test(lower);

  const cleanTokens = rawText
    .replace(/,/g, '.')
    .split(/\s+/)
    .filter(Boolean);

  let amount = 0;
  let liters = 0;
  let odometer = 0;
  const textWords = [];
  const plainNumbers = [];

  for (let i = 0; i < cleanTokens.length; i++) {
    const tok = cleanTokens[i];
    const tokLow = tok.toLowerCase();

    if (i === 0 && catInfo.matchedFirstWord) {
      continue;
    }
    if (/^(полн|полный|бак|фул|full)$/i.test(tokLow)) {
      continue;
    }

    const mLiters = tokLow.match(/^(\d+(?:\.\d+)?)(л|l|литр\w*)$/);
    if (mLiters) {
      liters = parseFloat(mLiters[1]);
      continue;
    }

    const mKm = tokLow.match(/^(\d+)(км|km)$/);
    if (mKm) {
      odometer = parseInt(mKm[1], 10);
      continue;
    }

    const mTenge = tokLow.match(/^(\d+(?:\.\d+)?)(₸|тг|т|kzt)$/);
    if (mTenge) {
      amount = parseFloat(mTenge[1]);
      continue;
    }

    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      plainNumbers.push(parseFloat(tok));
      continue;
    }

    textWords.push(tok);
  }

  if (catInfo.category === 'fuel') {
    if (amount === 0 && plainNumbers.length >= 1) {
      amount = plainNumbers.shift();
    }
    if (liters === 0 && plainNumbers.length >= 1) {
      const candidate = plainNumbers[0];
      if (candidate > 0 && candidate <= 200) {
        liters = plainNumbers.shift();
      }
    }
    if (odometer === 0 && plainNumbers.length >= 1) {
      const candidate = plainNumbers[0];
      if (candidate >= 500) {
        odometer = Math.round(plainNumbers.shift());
      }
    }
  } else {
    if (amount === 0 && plainNumbers.length >= 1) {
      amount = plainNumbers.shift();
    }
    if (odometer === 0 && plainNumbers.length >= 1) {
      const candidate = plainNumbers[plainNumbers.length - 1];
      if (candidate >= 1000 && (currentOdo === 0 || candidate >= currentOdo - 5000)) {
        odometer = Math.round(candidate);
      }
    }
  }

  if (amount <= 0) return null;

  return {
    date: formatDateISO_(new Date()),
    category: catInfo.category,
    amount: amount,
    odometer: odometer,
    title: textWords.join(' ').trim(),
    fuelType: catInfo.category === 'fuel' ? (catInfo.fuelType || defaultFuel) : '',
    liters: liters,
    fullTank: catInfo.category === 'fuel' ? fullTank : false,
    receiptUrl: '',
  };
}

function detectCategory_(text) {
  const first = (text.trim().split(/\s+/)[0] || '').toLowerCase();
  const fuelMap = {
    '92': 'АИ-92',
    'аи92': 'АИ-92',
    'аи-92': 'АИ-92',
    '95': 'АИ-95',
    'аи95': 'АИ-95',
    'аи-95': 'АИ-95',
    '98': 'АИ-98',
    'аи98': 'АИ-98',
    'аи-98': 'АИ-98',
    'дт': 'ДТ',
    'дизель': 'ДТ',
    'газ': 'Газ',
  };
  if (fuelMap[first]) {
    return { category: 'fuel', fuelType: fuelMap[first], matched: true, matchedFirstWord: true };
  }

  const rules = [
    { cat: 'fuel', re: /^(бенз|бензин|азс|топлив|заправ)/i },
    { cat: 'maintenance', re: /^(то|масло|фильтр|регламент|т\.о\.)/i },
    { cat: 'parts', re: /^(запчаст|детал|колодк|свеч|расходник)/i },
    { cat: 'repair', re: /^(ремонт|сто|сервис|работ)/i },
    { cat: 'wash', re: /^(мойк|химчист|химия|омывай|незамерз)/i },
    { cat: 'tires', re: /^(шин|резин|шиномонтаж|переобув|колес)/i },
    { cat: 'toll', re: /^(дорог|трасс|платн|казАвтоЖол|бакад)/i },
    { cat: 'docs', re: /^(страхов|огпо|каско|налог|техосмотр)/i },
    { cat: 'parking', re: /^(парков|штраф|стоянк|сергек)/i },
    { cat: 'other', re: /^(проче|другое|разное)/i },
  ];

  for (let i = 0; i < rules.length; i++) {
    if (rules[i].re.test(first)) {
      return { category: rules[i].cat, fuelType: '', matched: true, matchedFirstWord: true };
    }
  }
  return { category: 'other', fuelType: '', matched: false, matchedFirstWord: false };
}

function parseKzOfdUrl_(url) {
  try {
    const qIdx = url.indexOf('?');
    if (qIdx === -1) return null;
    const query = url.slice(qIdx + 1);
    const params = {};
    const parts = query.split('&');
    for (let i = 0; i < parts.length; i++) {
      const eq = parts[i].indexOf('=');
      if (eq === -1) continue;
      const k = decodeURIComponent(parts[i].slice(0, eq)).toLowerCase();
      const v = decodeURIComponent(parts[i].slice(eq + 1));
      params[k] = v;
    }

    const rawSum = params.s || params.sum || params.total || '';
    const amount = parseFloat(String(rawSum).replace(',', '.').replace(/[^\d.]/g, '')) || 0;
    const rawDate = params.t || params.fndate || params.date || '';
    let dateStr = '';
    const m = String(rawDate).match(/^(\d{4})(\d{2})(\d{2})/);
    if (m) {
      dateStr = m[1] + '-' + m[2] + '-' + m[3];
    }
    return { amount: amount, date: dateStr };
  } catch (e) {
    return null;
  }
}

function sendStatusSummary_(cfg, chatId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const expenses = readExpenses_(ss);
  const profile = readCarProfile_(ss);

  const now = new Date();
  const monthPrefix = Utilities.formatDate(now, TZ, 'yyyy-MM');
  const yearPrefix = Utilities.formatDate(now, TZ, 'yyyy');
  let monthSum = 0;
  let yearSum = 0;
  let totalSum = 0;
  let consSum = 0;
  let consCount = 0;

  for (let i = 0; i < expenses.length; i++) {
    const ex = expenses[i];
    totalSum += ex.amount;
    if (ex.date.indexOf(monthPrefix) === 0) monthSum += ex.amount;
    if (ex.date.indexOf(yearPrefix) === 0) yearSum += ex.amount;
    if (ex.category === 'fuel' && ex.consumption > 0) {
      consSum += ex.consumption;
      consCount++;
    }
  }

  const carTitle = [profile.main.brand, profile.main.model].filter(Boolean).join(' ') || 'Ваш автомобиль';
  const lines = [
    '📊 <b>Сводка: ' + escapeHtml_(carTitle) + '</b>',
    '',
    '🧭 Текущий пробег: <b>' + formatNum_(profile.main.odometer || 0) + ' км</b>',
    '📅 За этот месяц: <b>' + formatNum_(Math.round(monthSum)) + ' ₸</b>',
    '📆 За ' + yearPrefix + ' год: <b>' + formatNum_(Math.round(yearSum)) + ' ₸</b>',
    '💰 За всё время: <b>' + formatNum_(Math.round(totalSum)) + ' ₸</b> (' + expenses.length + ' зап.)',
  ];
  if (consCount > 0) {
    lines.push('⛽ Средний расход: <b>' + round2_(consSum / consCount) + ' л/100 км</b>');
  }

  sendTgMessage_(cfg.botToken, chatId, lines.join('\n'), buildOpenAppKeyboard_(cfg));
}

function sendMaintenanceSummary_(cfg, chatId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const maintenance = readMaintenance_(ss);
  const profile = readCarProfile_(ss);
  const currentKm = profile.main.odometer || 0;
  const todayStr = formatDateISO_(new Date());

  const lines = ['🔧 <b>Регламент ТО и документы</b>', '<i>Пробег: ' + formatNum_(currentKm) + ' км</i>', ''];
  for (let i = 0; i < maintenance.length; i++) {
    const m = maintenance[i];
    if (!m.active) continue;
    const st = evaluateMaintenanceItem_(m, currentKm, todayStr);
    const icon = st.status === 'overdue' ? '🔴' : (st.status === 'warning' ? '🟡' : '🟢');
    lines.push(icon + ' <b>' + escapeHtml_(m.name) + '</b> — ' + st.summaryText);
  }

  sendTgMessage_(cfg.botToken, chatId, lines.join('\n'), buildOpenAppKeyboard_(cfg));
}

// ============================================================================
// 7. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================================================

function getConfig_() {
  const props = PropertiesService.getScriptProperties();
  return {
    botToken: (props.getProperty('BOT_TOKEN') || '').trim(),
    allowedUserId: (props.getProperty('ALLOWED_USER_ID') || '').trim(),
    webAppUrl: (props.getProperty('WEBAPP_URL') || '').trim(),
    gasWebappUrl: (props.getProperty('GAS_WEBAPP_URL') || '').trim(),
  };
}

function buildMiniAppUrl_(webAppUrl, gasWebappUrl) {
  if (!webAppUrl) return '';
  if (!gasWebappUrl) return webAppUrl;
  const sep = webAppUrl.indexOf('?') === -1 ? '?' : '&';
  return webAppUrl + sep + 'api=' + encodeURIComponent(gasWebappUrl);
}

function buildOpenAppKeyboard_(cfg) {
  if (!cfg.webAppUrl || cfg.webAppUrl.indexOf('YOUR_GITHUB_USER') !== -1) return null;
  return {
    inline_keyboard: [[
      {
        text: '📱 Открыть АвтоУчёт KZ',
        web_app: { url: buildMiniAppUrl_(cfg.webAppUrl, cfg.gasWebappUrl) },
      },
    ]],
  };
}

function tgApi_(botToken, method, payload) {
  const url = 'https://api.telegram.org/bot' + botToken + '/' + method;
  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload || {}),
    muteHttpExceptions: true,
  });
  return JSON.parse(res.getContentText() || '{}');
}

function sendTgMessage_(botToken, chatId, htmlText, replyMarkup) {
  const payload = {
    chat_id: chatId,
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }
  return tgApi_(botToken, 'sendMessage', payload);
}

function ensureInitialized_(ss) {
  if (!ss.getSheetByName(SHEET_NAMES.EXPENSES) || !ss.getSheetByName(SHEET_NAMES.MAINTENANCE)) {
    initSpreadsheet();
  }
}

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    styleHeaderRow_(sheet, headers.length);
  }
  return sheet;
}

function styleHeaderRow_(sheet, colCount) {
  sheet.setFrozenRows(1);
  const range = sheet.getRange(1, 1, 1, colCount);
  range.setFontWeight('bold');
  range.setBackground('#1e293b');
  range.setFontColor('#ffffff');
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function formatDateISO_(d) {
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}

function normalizeDateCell_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TZ, 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : s;
}

function parseISODate_(str) {
  if (!str) return null;
  const m = String(str).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

function toNum_(v) {
  if (typeof v === 'number') return isNaN(v) ? 0 : v;
  const n = parseFloat(String(v || '').replace(/\s+/g, '').replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

function toBool_(v) {
  if (typeof v === 'boolean') return v;
  const s = String(v || '').toLowerCase().trim();
  return s === 'true' || s === '1' || s === 'да' || s === 'yes';
}

function round2_(n) {
  return Math.round(n * 100) / 100;
}

function formatNum_(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function escapeHtml_(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
