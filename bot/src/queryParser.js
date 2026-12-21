/**
 * Утилиты разбора пользовательских запросов в Telegram-чате:
 * - "MOW IST 2026-07-15"
 * - "MOW IST 15.07"
 * - "Москва Стамбул 15.07.2026"
 * - "Москва - Сочи"
 * - "/alert MOW IST 2026-07-15 15000"
 */

export function getDefaultDateIso(daysAhead = 14) {
  const dt = new Date(Date.now() + daysAhead * 86400_000);
  return dt.toISOString().slice(0, 10);
}

/**
 * Преобразует строку даты YYYY-MM-DD, DD.MM.YYYY или DD.MM в валидный YYYY-MM-DD.
 */
export function parseDateToken(token, referenceDate = new Date()) {
  const raw = String(token || '').trim();

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
      return raw;
    }
    return null;
  }

  // DD.MM.YYYY
  const dmyMatch = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
  }

  // DD.MM (подставляем текущий или следующий год, если дата уже прошла)
  const dmMatch = raw.match(/^(\d{1,2})\.(\d{1,2})$/);
  if (dmMatch) {
    const d = Number(dmMatch[1]);
    const m = Number(dmMatch[2]);
    let y = referenceDate.getUTCFullYear();
    const todayIso = referenceDate.toISOString().slice(0, 10);
    let candidate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (candidate < todayIso) {
      y += 1;
      candidate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
      return candidate;
    }
    return null;
  }

  return null;
}

/**
 * Определяет, похож ли токен на дату (даже с ошибкой вроде 2027-13-13 или 32.01),
 * чтобы не склеивать ошибочную дату с названием города.
 */
export function looksLikeDateToken(token = '') {
  const raw = String(token || '').trim();
  return /^\d{4}-\d{1,2}-\d{1,2}$/.test(raw) || /^\d{1,2}\.\d{1,2}(?:\.\d{2,4})?$/.test(raw);
}

/**
 * Разбирает текст поиска рейса на { originToken, destinationToken, departureDate, returnDate }
 */
export function parseFlightSearchText(text = '', referenceDate = new Date()) {
  const cleaned = String(text || '')
    .replace(/\s+[—–-]+\s+|[→—–]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;

  const tokens = cleaned.split(' ');
  const dates = [];
  const placeTokens = [];

  for (const tok of tokens) {
    const parsedDate = parseDateToken(tok, referenceDate);
    if (parsedDate) {
      dates.push(parsedDate);
    } else if (looksLikeDateToken(tok)) {
      return { error: 'invalid_date', badToken: tok };
    } else {
      placeTokens.push(tok);
    }
  }

  if (placeTokens.length < 2) {
    return null;
  }

  const originToken = placeTokens[0];
  const destinationToken = placeTokens.slice(1).join(' ');

  return {
    originToken,
    destinationToken,
    departureDate: dates[0] || getDefaultDateIso(14),
    returnDate: dates[1] || null,
  };
}

/**
 * Разбирает команду создания подписки:
 * "/alert MOW IST 2026-07-15 15000" или "Москва Стамбул 15.07 18000"
 */
export function parseAlertCommandText(text = '', referenceDate = new Date()) {
  const withoutCmd = String(text || '')
    .replace(/^\/alert(?:@\w+)?\s*/i, '')
    .replace(/\s+[—–-]+\s+|[→—–]+/g, ' ')
    .replace(/₽|руб\.?|rub/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!withoutCmd) return null;

  const tokens = withoutCmd.split(' ');
  let targetPriceRub = null;
  let departureDate = null;
  const placeTokens = [];

  for (const tok of tokens) {
    const parsedDate = parseDateToken(tok, referenceDate);
    if (parsedDate && !departureDate) {
      departureDate = parsedDate;
      continue;
    }
    if (looksLikeDateToken(tok)) {
      return { error: 'invalid_date', badToken: tok };
    }
    if (/^\d{3,7}$/.test(tok)) {
      targetPriceRub = Number(tok);
      continue;
    }
    placeTokens.push(tok);
  }

  if (placeTokens.length < 2 || !targetPriceRub) {
    return null;
  }

  return {
    originToken: placeTokens[0],
    destinationToken: placeTokens.slice(1).join(' '),
    departureDate: departureDate || getDefaultDateIso(14),
    targetPriceRub,
  };
}

/**
 * Разбирает deep-link payload команды /start с сайта:
 * alert_MOW_IST_2027-02-15_15000 (или alert_MOW_IST_20270215_15000)
 */
export function parseAlertDeepLinkPayload(rawPayload = '') {
  const clean = String(rawPayload || '').trim();
  const match = clean.match(/^alert_([A-Za-z]{3})_([A-Za-z]{3})_(\d{4}-\d{2}-\d{2}|\d{8})_(\d{3,7})$/);
  if (!match) return null;

  const origin = match[1].toUpperCase();
  const destination = match[2].toUpperCase();
  if (origin === destination) return null;

  const rawDate = match[3].includes('-')
    ? match[3]
    : `${match[3].slice(0, 4)}-${match[3].slice(4, 6)}-${match[3].slice(6, 8)}`;
  const departureDate = parseDateToken(rawDate);
  if (!departureDate) return null;

  const targetPriceRub = Number(match[4]);
  if (!Number.isFinite(targetPriceRub) || targetPriceRub < 500 || targetPriceRub > 2_000_000) {
    return null;
  }

  return { origin, destination, departureDate, targetPriceRub };
}

export function formatShortRuDate(isoDate = '') {
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  return `${parseInt(match[3], 10)} ${months[parseInt(match[2], 10) - 1] || match[2]}`;
}

export function formatMinutesRu(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}м`;
  if (m === 0) return `${h}ч`;
  return `${h}ч ${m}м`;
}
