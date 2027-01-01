import { config } from '../config/env.js';
import { redis } from '../db/redis.js';

const LOCATIONS_REDIS_KEY = 'locations:tp:ru:v2';
const AIRLINES_REDIS_KEY = 'airlines:tp:ru:v1';
const DIRECTORY_TTL_SEC = 86400; // 24 часа

/**
 * Базовый справочник популярных городов и аэропортов РФ, СНГ и зарубежья.
 * Служит мгновенным fallback и задаёт приоритет популярности в выдаче автокомплита.
 */
const SEED_LOCATIONS = [
  { code: 'MOW', type: 'city', nameRu: 'Москва', nameEn: 'Moscow', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'SVO', type: 'airport', nameRu: 'Шереметьево', nameEn: 'Sheremetyevo', cityRu: 'Москва', cityCode: 'MOW', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'DME', type: 'airport', nameRu: 'Домодедово', nameEn: 'Domodedovo', cityRu: 'Москва', cityCode: 'MOW', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'VKO', type: 'airport', nameRu: 'Внуково', nameEn: 'Vnukovo', cityRu: 'Москва', cityCode: 'MOW', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'LED', type: 'city', nameRu: 'Санкт-Петербург', nameEn: 'Saint Petersburg', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'AER', type: 'city', nameRu: 'Сочи', nameEn: 'Sochi', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'KZN', type: 'city', nameRu: 'Казань', nameEn: 'Kazan', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'SVX', type: 'city', nameRu: 'Екатеринбург', nameEn: 'Yekaterinburg', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'OVB', type: 'city', nameRu: 'Новосибирск', nameEn: 'Novosibirsk', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'KGD', type: 'city', nameRu: 'Калининград', nameEn: 'Kaliningrad', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'MRV', type: 'city', nameRu: 'Минеральные Воды', nameEn: 'Mineralnye Vody', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'UFA', type: 'city', nameRu: 'Уфа', nameEn: 'Ufa', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'KUF', type: 'city', nameRu: 'Самара', nameEn: 'Samara', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'MCX', type: 'city', nameRu: 'Махачкала', nameEn: 'Makhachkala', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'KJA', type: 'city', nameRu: 'Красноярск', nameEn: 'Krasnoyarsk', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'IKT', type: 'city', nameRu: 'Иркутск', nameEn: 'Irkutsk', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'VVO', type: 'city', nameRu: 'Владивосток', nameEn: 'Vladivostok', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'KHV', type: 'city', nameRu: 'Хабаровск', nameEn: 'Khabarovsk', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'YKS', type: 'city', nameRu: 'Якутск', nameEn: 'Yakutsk', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'GOJ', type: 'city', nameRu: 'Нижний Новгород', nameEn: 'Nizhny Novgorod', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'CEK', type: 'city', nameRu: 'Челябинск', nameEn: 'Chelyabinsk', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'PEE', type: 'city', nameRu: 'Пермь', nameEn: 'Perm', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'TJM', type: 'city', nameRu: 'Тюмень', nameEn: 'Tyumen', countryRu: 'Россия', countryCode: 'RU', popular: true },
  { code: 'EVN', type: 'city', nameRu: 'Ереван', nameEn: 'Yerevan', countryRu: 'Армения', countryCode: 'AM', popular: true },
  { code: 'TBS', type: 'city', nameRu: 'Тбилиси', nameEn: 'Tbilisi', countryRu: 'Грузия', countryCode: 'GE', popular: true },
  { code: 'BUS', type: 'city', nameRu: 'Батуми', nameEn: 'Batumi', countryRu: 'Грузия', countryCode: 'GE', popular: true },
  { code: 'ALA', type: 'city', nameRu: 'Алматы', nameEn: 'Almaty', countryRu: 'Казахстан', countryCode: 'KZ', popular: true },
  { code: 'NQZ', type: 'city', nameRu: 'Астана', nameEn: 'Astana', countryRu: 'Казахстан', countryCode: 'KZ', popular: true },
  { code: 'TAS', type: 'city', nameRu: 'Ташкент', nameEn: 'Tashkent', countryRu: 'Узбекистан', countryCode: 'UZ', popular: true },
  { code: 'SKD', type: 'city', nameRu: 'Самарканд', nameEn: 'Samarkand', countryRu: 'Узбекистан', countryCode: 'UZ', popular: true },
  { code: 'GYD', type: 'city', nameRu: 'Баку', nameEn: 'Baku', countryRu: 'Азербайджан', countryCode: 'AZ', popular: true },
  { code: 'MSQ', type: 'city', nameRu: 'Минск', nameEn: 'Minsk', countryRu: 'Беларусь', countryCode: 'BY', popular: true },
  { code: 'FRU', type: 'city', nameRu: 'Бишкек', nameEn: 'Bishkek', countryRu: 'Кыргызстан', countryCode: 'KG', popular: true },
  { code: 'IST', type: 'city', nameRu: 'Стамбул', nameEn: 'Istanbul', countryRu: 'Турция', countryCode: 'TR', popular: true },
  { code: 'SAW', type: 'airport', nameRu: 'Сабиха Гёкчен', nameEn: 'Sabiha Gokcen', cityRu: 'Стамбул', cityCode: 'IST', countryRu: 'Турция', countryCode: 'TR', popular: true },
  { code: 'AYT', type: 'city', nameRu: 'Анталья', nameEn: 'Antalya', countryRu: 'Турция', countryCode: 'TR', popular: true },
  { code: 'DXB', type: 'city', nameRu: 'Дубай', nameEn: 'Dubai', countryRu: 'ОАЭ', countryCode: 'AE', popular: true },
  { code: 'AUH', type: 'city', nameRu: 'Абу-Даби', nameEn: 'Abu Dhabi', countryRu: 'ОАЭ', countryCode: 'AE', popular: true },
  { code: 'BKK', type: 'city', nameRu: 'Бангкок', nameEn: 'Bangkok', countryRu: 'Таиланд', countryCode: 'TH', popular: true },
  { code: 'HKT', type: 'city', nameRu: 'Пхукет', nameEn: 'Phuket', countryRu: 'Таиланд', countryCode: 'TH', popular: true },
  { code: 'BEG', type: 'city', nameRu: 'Белград', nameEn: 'Belgrade', countryRu: 'Сербия', countryCode: 'RS', popular: true },
  { code: 'CAI', type: 'city', nameRu: 'Каир', nameEn: 'Cairo', countryRu: 'Египет', countryCode: 'EG', popular: true },
  { code: 'SSH', type: 'city', nameRu: 'Шарм-эль-Шейх', nameEn: 'Sharm El Sheikh', countryRu: 'Египет', countryCode: 'EG', popular: true },
  { code: 'HRG', type: 'city', nameRu: 'Хургада', nameEn: 'Hurghada', countryRu: 'Египет', countryCode: 'EG', popular: true },
  { code: 'PEK', type: 'city', nameRu: 'Пекин', nameEn: 'Beijing', countryRu: 'Китай', countryCode: 'CN', popular: true },
  { code: 'SHA', type: 'city', nameRu: 'Шанхай', nameEn: 'Shanghai', countryRu: 'Китай', countryCode: 'CN', popular: true },
  { code: 'DPS', type: 'city', nameRu: 'Бали (Денпасар)', nameEn: 'Bali Denpasar', countryRu: 'Индонезия', countryCode: 'ID', popular: true },
  { code: 'PAR', type: 'city', nameRu: 'Париж', nameEn: 'Paris', countryRu: 'Франция', countryCode: 'FR', popular: true },
  { code: 'ROM', type: 'city', nameRu: 'Рим', nameEn: 'Rome', countryRu: 'Италия', countryCode: 'IT', popular: true },
  { code: 'LON', type: 'city', nameRu: 'Лондон', nameEn: 'London', countryRu: 'Великобритания', countryCode: 'GB', popular: true },
  { code: 'SEZ', type: 'city', nameRu: 'Маэ (Сейшелы)', nameEn: 'Mahe Seychelles', countryRu: 'Сейшелы', countryCode: 'SC', popular: true },
  { code: 'MLE', type: 'city', nameRu: 'Мале (Мальдивы)', nameEn: 'Male Maldives', countryRu: 'Мальдивы', countryCode: 'MV', popular: true },
  { code: 'DAR', type: 'city', nameRu: 'Дар-эс-Салам', nameEn: 'Dar es Salaam', countryRu: 'Танзания', countryCode: 'TZ', popular: true },
  { code: 'ADD', type: 'city', nameRu: 'Аддис-Абеба', nameEn: 'Addis Ababa', countryRu: 'Эфиопия', countryCode: 'ET', popular: true },
  { code: 'JNB', type: 'city', nameRu: 'Йоханнесбург', nameEn: 'Johannesburg', countryRu: 'ЮАР', countryCode: 'ZA', popular: true },
  { code: 'TYO', type: 'city', nameRu: 'Токио', nameEn: 'Tokyo', countryRu: 'Япония', countryCode: 'JP', popular: true },
  { code: 'SLL', type: 'city', nameRu: 'Салала', nameEn: 'Salalah', countryRu: 'Оман', countryCode: 'OM', popular: true },
  { code: 'SCT', type: 'city', nameRu: 'Сокотра', nameEn: 'Socotra', countryRu: 'Йемен', countryCode: 'YE', popular: true },
  { code: 'TNR', type: 'city', nameRu: 'Антананариву', nameEn: 'Antananarivo', countryRu: 'Мадагаскар', countryCode: 'MG', popular: true },
  { code: 'MNL', type: 'city', nameRu: 'Манила', nameEn: 'Manila', countryRu: 'Филиппины', countryCode: 'PH', popular: true },
  { code: 'KUL', type: 'city', nameRu: 'Куала-Лумпур', nameEn: 'Kuala Lumpur', countryRu: 'Малайзия', countryCode: 'MY', popular: true },
  { code: 'FNJ', type: 'city', nameRu: 'Пхеньян', nameEn: 'Pyongyang', countryRu: 'КНДР', countryCode: 'KP', popular: true },
  { code: 'SEL', type: 'city', nameRu: 'Сеул', nameEn: 'Seoul', countryRu: 'Южная Корея', countryCode: 'KR', popular: true },
  { code: 'SGN', type: 'city', nameRu: 'Хошимин', nameEn: 'Ho Chi Minh City', countryRu: 'Вьетнам', countryCode: 'VN', popular: true },
  { code: 'PNH', type: 'city', nameRu: 'Пномпень', nameEn: 'Phnom Penh', countryRu: 'Камбоджа', countryCode: 'KH', popular: true },
  { code: 'VTE', type: 'city', nameRu: 'Вьентьян', nameEn: 'Vientiane', countryRu: 'Лаос', countryCode: 'LA', popular: true },
  { code: 'RGN', type: 'city', nameRu: 'Янгон', nameEn: 'Yangon', countryRu: 'Мьянма', countryCode: 'MM', popular: true },
  { code: 'SIN', type: 'city', nameRu: 'Сингапур', nameEn: 'Singapore', countryRu: 'Сингапур', countryCode: 'SG', popular: true },
];

const SEED_AIRLINES = {
  SU: 'Аэрофлот',
  S7: 'S7 Airlines',
  DP: 'Победа',
  U6: 'Уральские авиалинии',
  UT: 'UTair',
  N4: 'Nordwind Airlines',
  '5N': 'Smartavia',
  FV: 'Россия',
  A4: 'Азимут',
  WZ: 'Red Wings',
  IO: 'ИрАэро',
  TK: 'Turkish Airlines',
  PC: 'Pegasus Airlines',
  FZ: 'flydubai',
  EK: 'Emirates',
  EY: 'Etihad Airways',
  QR: 'Qatar Airways',
  G9: 'Air Arabia',
  HY: 'Uzbekistan Airways',
  KC: 'Air Astana',
  J2: 'AZAL',
  B2: 'Белавиа',
  JU: 'Air Serbia',
};

// Таблица исправления раскладки EN <-> RU (например, "vjcrdf" -> "москва", "cnfv,ek" -> "стамбул")
const EN_TO_RU_MAP = {
  q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з', '[': 'х', ']': 'ъ',
  a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л', l: 'д', ';': 'ж', "'": 'э',
  z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь', ',': 'б', '.': 'ю',
};

const RU_TO_EN_MAP = Object.fromEntries(Object.entries(EN_TO_RU_MAP).map(([en, ru]) => [ru, en]));

export function convertEnToRuLayout(text = '') {
  return String(text || '')
    .toLowerCase()
    .split('')
    .map((ch) => EN_TO_RU_MAP[ch] || ch)
    .join('');
}

export function convertRuToEnLayout(text = '') {
  return String(text || '')
    .toLowerCase()
    .split('')
    .map((ch) => RU_TO_EN_MAP[ch] || ch)
    .join('');
}

function indexLocationEntry(loc) {
  return {
    ...loc,
    _code: String(loc.code || '').toLowerCase(),
    _nameRu: String(loc.nameRu || '').toLowerCase(),
    _nameEn: String(loc.nameEn || '').toLowerCase(),
    _cityRu: String(loc.cityRu || '').toLowerCase(),
    _countryRu: String(loc.countryRu || '').toLowerCase(),
  };
}

function stripIndexFields(loc) {
  const { _code, _nameRu, _nameEn, _cityRu, _countryRu, popular, ...publicFields } = loc;
  return publicFields;
}

let cachedDirectory = SEED_LOCATIONS.map(indexLocationEntry);
let cachedAirlines = { ...SEED_AIRLINES };
let directoryLoadedAt = 0;
let remoteSynced = false;
let inflightSync = null;

function shouldSyncRemote() {
  if (process.env.NODE_ENV === 'test') return false;
  if (process.env.LOCATIONS_SYNC_REMOTE !== undefined) {
    return String(process.env.LOCATIONS_SYNC_REMOTE).trim().toLowerCase() !== 'false';
  }
  return config.locations.syncRemote;
}

/**
 * Чистая функция сборки единого русифицированного справочника локаций и авиакомпаний
 * из JSON-дампов Travelpayouts (countries.json, cities.json, airports.json, airlines.json).
 */
export function mergeRemoteReferenceData({ countries = [], cities = [], airports = [], airlines = [] }) {
  const countryByCode = new Map();
  for (const country of countries || []) {
    if (!country?.code) continue;
    const code = String(country.code).toUpperCase();
    countryByCode.set(code, country.name || country.name_translations?.en || code);
  }

  const byCode = new Map(SEED_LOCATIONS.map((loc) => [loc.code, { ...loc }]));
  const cityNameByCode = new Map(
    SEED_LOCATIONS.filter((l) => l.type === 'city').map((l) => [l.code, l.nameRu])
  );

  // 1. Все города мира на русском
  for (const city of cities || []) {
    if (!city?.code) continue;
    const code = String(city.code).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) continue;

    const nameRu = String(city.name || city.name_translations?.en || '').trim();
    if (!nameRu) continue;
    const nameEn = String(city.name_translations?.en || nameRu).trim();
    const countryCode = String(city.country_code || '').trim().toUpperCase();
    const countryRu = countryByCode.get(countryCode) || countryCode;

    cityNameByCode.set(code, nameRu);

    if (!byCode.has(code)) {
      byCode.set(code, {
        code,
        type: 'city',
        nameRu,
        nameEn,
        countryRu,
        countryCode,
        popular: false,
      });
    }
  }

  // 2. Все коммерческие пассажирские аэропорты мира (flightable !== false)
  for (const airport of airports || []) {
    if (!airport?.code) continue;
    if (airport.flightable === false) continue;
    if (airport.iata_type && airport.iata_type !== 'airport') continue;

    const code = String(airport.code).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || byCode.has(code)) continue;

    const nameRu = String(airport.name || airport.name_translations?.en || '').trim();
    if (!nameRu) continue;
    const nameEn = String(airport.name_translations?.en || nameRu).trim();
    const cityCode = String(airport.city_code || '').trim().toUpperCase();
    const cityRu = cityNameByCode.get(cityCode) || '';
    const countryCode = String(airport.country_code || '').trim().toUpperCase();
    const countryRu = countryByCode.get(countryCode) || countryCode;

    byCode.set(code, {
      code,
      type: 'airport',
      nameRu,
      nameEn,
      cityRu,
      cityCode,
      countryRu,
      countryCode,
      popular: false,
    });
  }

  // 3. Все авиакомпании мира на русском / английском
  const airlinesMap = { ...SEED_AIRLINES };
  for (const airline of airlines || []) {
    if (!airline?.code) continue;
    const code = String(airline.code).trim().toUpperCase();
    if (airlinesMap[code]) continue;
    const name = String(airline.name || airline.name_translations?.en || '').trim();
    if (name) {
      airlinesMap[code] = name;
    }
  }

  return {
    locations: Array.from(byCode.values()),
    airlines: airlinesMap,
  };
}

async function fetchJsonGzip(url) {
  const res = await fetch(url, {
    headers: { 'Accept-Encoding': 'gzip, deflate', Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function syncDirectoriesIfNeeded() {
  if (!shouldSyncRemote()) return;

  const now = Date.now();
  if (remoteSynced && now - directoryLoadedAt < 3600_000) return;

  if (inflightSync) {
    return inflightSync;
  }

  inflightSync = (async () => {
    try {
      // 1. Сначала пробуем быстро поднять из Redis
      const [cachedLocsRaw, cachedAirlinesRaw] = await Promise.all([
        redis.get(LOCATIONS_REDIS_KEY),
        redis.get(AIRLINES_REDIS_KEY),
      ]);

      if (cachedLocsRaw) {
        const parsedLocs = JSON.parse(cachedLocsRaw);
        if (Array.isArray(parsedLocs) && parsedLocs.length > SEED_LOCATIONS.length) {
          cachedDirectory = parsedLocs.map(indexLocationEntry);
          if (cachedAirlinesRaw) {
            cachedAirlines = { ...SEED_AIRLINES, ...JSON.parse(cachedAirlinesRaw) };
          }
          directoryLoadedAt = Date.now();
          remoteSynced = true;
          return;
        }
      }

      // 2. Загружаем все 4 официальных русифицированных справочника Travelpayouts параллельно
      const base = config.travelpayouts.apiBase;
      const [countriesRes, citiesRes, airportsRes, airlinesRes] = await Promise.allSettled([
        fetchJsonGzip(`${base}/data/ru/countries.json`),
        fetchJsonGzip(`${base}/data/ru/cities.json`),
        fetchJsonGzip(`${base}/data/ru/airports.json`),
        fetchJsonGzip(`${base}/data/ru/airlines.json`),
      ]);

      const countries = countriesRes.status === 'fulfilled' ? countriesRes.value : [];
      const cities = citiesRes.status === 'fulfilled' ? citiesRes.value : [];
      const airports = airportsRes.status === 'fulfilled' ? airportsRes.value : [];
      const airlines = airlinesRes.status === 'fulfilled' ? airlinesRes.value : [];

      if (cities.length > 0 || airports.length > 0) {
        const merged = mergeRemoteReferenceData({ countries, cities, airports, airlines });
        cachedDirectory = merged.locations.map(indexLocationEntry);
        cachedAirlines = merged.airlines;
        directoryLoadedAt = Date.now();
        remoteSynced = true;

        await Promise.all([
          redis.setEx(LOCATIONS_REDIS_KEY, DIRECTORY_TTL_SEC, JSON.stringify(merged.locations)),
          redis.setEx(AIRLINES_REDIS_KEY, DIRECTORY_TTL_SEC, JSON.stringify(merged.airlines)),
        ]).catch(() => {});

        console.log(
          `Travelpayouts reference sync complete: ${merged.locations.length} locations, ${Object.keys(merged.airlines).length} airlines`
        );
      }
    } catch (err) {
      console.warn('Locations/airlines remote sync skipped:', err?.message || 'Unknown error');
    } finally {
      inflightSync = null;
    }
  })();

  return inflightSync;
}

/**
 * Фоновый прогрев справочников при старте сервера (не блокирует запуск).
 */
export function warmReferenceDirectories() {
  if (!shouldSyncRemote()) return;
  syncDirectoriesIfNeeded().catch(() => {});
}

export function getAirlineNameFromDirectory(code) {
  const upper = String(code || '').trim().toUpperCase();
  if (!upper) return '';
  return cachedAirlines[upper] || SEED_AIRLINES[upper] || upper;
}

export function getDirectoryStats() {
  return {
    locationsCount: cachedDirectory.length,
    airlinesCount: Object.keys(cachedAirlines).length,
    synced: remoteSynced,
  };
}

function scoreLocation(loc, queryLower) {
  let score = 0;

  if (loc._code === queryLower) score = 120;
  else if (loc._nameRu === queryLower || loc._nameEn === queryLower) score = loc.type === 'city' ? 110 : 95;
  else if (loc._nameRu.startsWith(queryLower) || loc._nameEn.startsWith(queryLower)) score = loc.type === 'city' ? 90 : 78;
  else if (loc._code.startsWith(queryLower)) score = 74;
  else if (loc._cityRu && loc._cityRu.startsWith(queryLower)) score = 70;
  else if (loc._nameRu.includes(queryLower) || loc._nameEn.includes(queryLower)) score = 52;
  else if (loc._countryRu.startsWith(queryLower)) score = 36;

  if (score > 0 && loc.popular) {
    score += 12;
  }

  return score;
}

/**
 * Поиск по всем городам и аэропортам мира (поддержка RU, EN, IATA и автоисправление раскладки)
 */
export async function searchLocations(query, limit = 8) {
  await syncDirectoriesIfNeeded();

  const clean = String(query || '').trim().toLowerCase();
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 8));

  if (!clean) {
    return cachedDirectory
      .filter((loc) => loc.popular && loc.type === 'city')
      .slice(0, safeLimit)
      .map(stripIndexFields);
  }

  // Поддержка исправления раскладки клавиатуры (например, "vjcrdf" -> "москва")
  const variants = [clean];
  const asRu = convertEnToRuLayout(clean);
  if (asRu && asRu !== clean) variants.push(asRu);
  const asEn = convertRuToEnLayout(clean);
  if (asEn && asEn !== clean) variants.push(asEn);

  const scored = [];
  for (const loc of cachedDirectory) {
    let best = 0;
    for (let i = 0; i < variants.length; i += 1) {
      const s = scoreLocation(loc, variants[i]);
      // Небольшой приоритет точному вводу пользователя над переключённой раскладкой
      const adjusted = i === 0 ? s : s > 0 ? s - 5 : 0;
      if (adjusted > best) best = adjusted;
    }
    if (best > 0) {
      scored.push({ loc, score: best });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.loc.code.localeCompare(b.loc.code))
    .slice(0, safeLimit)
    .map((entry) => stripIndexFields(entry.loc));
}

export async function getLocationByIata(code) {
  await syncDirectoriesIfNeeded();
  const upper = String(code || '').trim().toUpperCase();
  if (!upper) return null;
  const found = cachedDirectory.find((loc) => loc.code === upper);
  return found ? stripIndexFields(found) : null;
}
