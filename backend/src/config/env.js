const DEFAULT_FR24_URL = 'https://fr24api.flightradar24.com/api';

const adminIds = (process.env.ADMIN_TELEGRAM_IDS || '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);

const defaultAllowedRedirectHosts = [
  'aviasales.ru',
  'aviasales.com',
  'tp.media',
  'tp.st',
  'trip.com',
  'kupibilet.ru',
  'cpa.kupibilet.ru',
  'travel.yandex.ru',
  'ya.cc',
  'kiwi.com',
];

const whiteLabelHost = (process.env.TRAVELPAYOUTS_WHITELABEL_HOST || '')
  .trim()
  .replace(/^https?:\/\//i, '')
  .replace(/\/.*$/, '')
  .toLowerCase();

const extraRedirectHosts = (process.env.ALLOWED_REDIRECT_HOSTS || '')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

if (whiteLabelHost) {
  extraRedirectHosts.push(whiteLabelHost);
}

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  domainName: (process.env.DOMAIN_NAME || 'http://localhost:8081').replace(/\/$/, ''),
  databaseUrl: process.env.DATABASE_URL || '',
  databaseUrlRu: process.env.DATABASE_URL_RU || '',
  redisUrl: process.env.REDIS_URL || '',
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
  botUsername: process.env.BOT_USERNAME || '',
  adminIds,
  rateLimit: {
    perMinute: Number(process.env.RATE_LIMIT_PER_MINUTE) || 30,
    perDay: Number(process.env.RATE_LIMIT_PER_DAY) || 200,
    calendarPerMinute: Number(process.env.CALENDAR_RATE_LIMIT_PER_MINUTE) || 60,
  },
  providers: {
    enableYandexTravel: String(process.env.ENABLE_YANDEX_TRAVEL || 'false').trim().toLowerCase() === 'true',
    enableAmadeus: String(process.env.ENABLE_AMADEUS || 'false').trim().toLowerCase() === 'true',
  },
  yandexTravel: {
    env: (process.env.YANDEX_TRAVEL_ENV || 'auto').toLowerCase(),
    clid: process.env.YANDEX_TRAVEL_CLID || '',
    vid: process.env.YANDEX_TRAVEL_VID || '',
    erid: process.env.YANDEX_TRAVEL_ERID || '',
    affiliateTemplate: process.env.YANDEX_TRAVEL_AFFILIATE_TEMPLATE || '',
    apiUrl: process.env.YANDEX_TRAVEL_API_URL || '',
    apiKey: process.env.YANDEX_TRAVEL_API_KEY || '',
  },
  amadeus: {
    env: (process.env.AMADEUS_ENV || 'mock').toLowerCase(),
    clientId: process.env.AMADEUS_CLIENT_ID || '',
    clientSecret: process.env.AMADEUS_CLIENT_SECRET || '',
  },
  travelpayouts: {
    env: (process.env.TRAVELPAYOUTS_ENV || 'auto').toLowerCase(), // 'auto' | 'mock' | 'live'
    apiBase: (process.env.TRAVELPAYOUTS_API_BASE || 'https://api.travelpayouts.com').replace(/\/$/, ''),
    token: process.env.TRAVELPAYOUTS_TOKEN || '',
    marker: process.env.TRAVELPAYOUTS_MARKER || '',
    trs: process.env.TRAVELPAYOUTS_TRS || '',
    whiteLabelHost,
  },
  fx: {
    autoSync: String(process.env.FX_AUTO_SYNC || 'true').trim().toLowerCase() !== 'false',
    cbrUrl: process.env.FX_CBR_URL || 'https://www.cbr.ru/scripts/XML_daily.asp',
    cacheTtlSec: Number(process.env.FX_CACHE_TTL_SEC) || 43200, // 12 часов
  },
  fxRatesToRub: {
    RUB: 1,
    EUR: Number(process.env.FX_EUR_RUB) || 100,
    USD: Number(process.env.FX_USD_RUB) || 92,
    GBP: Number(process.env.FX_GBP_RUB) || 117,
    TRY: Number(process.env.FX_TRY_RUB) || 2.8,
    AED: Number(process.env.FX_AED_RUB) || 25,
    KZT: Number(process.env.FX_KZT_RUB) || 0.19,
  },
  locations: {
    syncRemote: String(process.env.LOCATIONS_SYNC_REMOTE || 'true').trim().toLowerCase() !== 'false',
  },
  allowedRedirectHosts: Array.from(new Set([...defaultAllowedRedirectHosts, ...extraRedirectHosts])),
  fr24: {
    baseUrl: (process.env.FR24_API_BASE_URL || DEFAULT_FR24_URL).replace(/\/$/, ''),
    token: process.env.FR24_API_TOKEN || '',
    timeoutMs: 10000,
    cacheTtlMs: 60000,
  },
};
