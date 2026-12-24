export function normalizeSiteUrl(raw) {
  const cleaned = String(raw || '').trim().replace(/\/$/, '');
  if (!cleaned) return 'https://piligrim.io';
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) return cleaned;
  return `https://${cleaned}`;
}

export function getRuntimeSiteUrl() {
  return normalizeSiteUrl(process.env.DOMAIN_NAME || process.env.NEXT_PUBLIC_SITE_URL);
}

export const SITE_CONFIG = {
  brandName: process.env.NEXT_PUBLIC_BRAND_NAME || 'Piligrim Flights',
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'support@piligrim.io',
  siteUrl: normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL),
};

const CURRENCY_SYMBOLS = {
  RUB: '₽',
  EUR: '€',
  USD: '$',
  GBP: '£',
  TRY: '₺',
  AED: 'AED',
  KZT: '₸',
};

export function formatPrice(amount, currency = 'RUB', locale = 'ru') {
  const numeric = Math.round(Number(amount) || 0);
  const numLocale = locale === 'en' ? 'en-GB' : 'ru-RU';
  const formatted = numeric.toLocaleString(numLocale);
  const code = String(currency || 'RUB').toUpperCase();
  const symbol = CURRENCY_SYMBOLS[code] || code;
  return `${formatted} ${symbol}`;
}

export function formatMinutes(totalMinutes, locale = 'ru') {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (locale === 'en') {
    if (hours === 0) return `${rem}m`;
    if (rem === 0) return `${hours}h`;
    return `${hours}h ${rem}m`;
  }
  if (hours === 0) return `${rem} мин`;
  if (rem === 0) return `${hours} ч`;
  return `${hours} ч ${rem} мин`;
}

export function formatIsoDuration(isoDuration = '', locale = 'ru') {
  const match = String(isoDuration).match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/);
  if (!match || (!match[1] && !match[2] && !match[3])) return '—';
  const days = parseInt(match[1] || '0', 10);
  const hours = parseInt(match[2] || '0', 10) + days * 24;
  const minutes = parseInt(match[3] || '0', 10);
  return formatMinutes(hours * 60 + minutes, locale);
}

export function formatTime(isoDateTime = '') {
  const match = String(isoDateTime).match(/T(\d{2}:\d{2})/);
  return match ? match[1] : '—';
}

export function formatShortDate(isoDate = '', locale = 'ru') {
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const months =
    locale === 'en'
      ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      : ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const day = parseInt(match[3], 10);
  const monthIdx = parseInt(match[2], 10) - 1;
  return `${day} ${months[monthIdx] || match[2]}`;
}

export function getDefaultSearchDate(daysAhead = 14) {
  const dt = new Date(Date.now() + daysAhead * 86400_000);
  return dt.toISOString().slice(0, 10);
}

export function getDefaultCalendarMonth(monthsAhead = 1) {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthsAhead, 1));
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthTitle(yyyyMm = '', locale = 'ru') {
  const match = String(yyyyMm).match(/^(\d{4})-(\d{2})$/);
  if (!match) return yyyyMm;
  const months =
    locale === 'en'
      ? [
          'January',
          'February',
          'March',
          'April',
          'May',
          'June',
          'July',
          'August',
          'September',
          'October',
          'November',
          'December',
        ]
      : [
          'Январь',
          'Февраль',
          'Март',
          'Апрель',
          'Май',
          'Июнь',
          'Июль',
          'Август',
          'Сентябрь',
          'Октябрь',
          'Ноябрь',
          'Декабрь',
        ];
  const idx = parseInt(match[2], 10) - 1;
  return `${months[idx] || match[2]} ${match[1]}`;
}

export function getStopsLabel(stops, locale = 'ru') {
  const count = Number(stops) || 0;
  if (locale === 'en') {
    if (count === 0) return 'Direct';
    if (count === 1) return '1 stop';
    return `${count} stops`;
  }
  if (count === 0) return 'Прямой';
  if (count === 1) return '1 пересадка';
  return `${count} пересадки`;
}

export function pluralizeRu(count, one, few, many) {
  const n = Math.abs(Number(count) || 0);
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function getProviderLabel(source = '', locale = 'ru') {
  const map =
    locale === 'en'
      ? {
          aviasales: 'Aviasales (RU partners)',
          amadeus: 'Amadeus GDS (Global)',
          yandex: 'Yandex Travel',
        }
      : {
          aviasales: 'Aviasales (партнёры РФ)',
          amadeus: 'Amadeus GDS (Global)',
          yandex: 'Яндекс Путешествия',
        };
  return map[String(source).toLowerCase()] || source;
}
