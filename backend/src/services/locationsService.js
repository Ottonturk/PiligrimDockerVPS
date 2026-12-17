import { config } from '../config/env.js';
import { redis } from '../db/redis.js';

const LOCATIONS_REDIS_KEY = 'locations:tp:ru:v1';
const LOCATIONS_TTL_SEC = 86400; // 24 часа

/**
 * Встроенный справочник популярных городов и аэропортов РФ, СНГ и зарубежья.
 * Используется мгновенно без расхода квот Amadeus и как базовый fallback.
 */
const SEED_LOCATIONS = [
  // Россия — ключевые города и аэропорты
  { code: 'MOW', type: 'city', nameRu: 'Москва', nameEn: 'Moscow', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'SVO', type: 'airport', nameRu: 'Шереметьево', nameEn: 'Sheremetyevo', cityRu: 'Москва', cityCode: 'MOW', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'DME', type: 'airport', nameRu: 'Домодедово', nameEn: 'Domodedovo', cityRu: 'Москва', cityCode: 'MOW', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'VKO', type: 'airport', nameRu: 'Внуково', nameEn: 'Vnukovo', cityRu: 'Москва', cityCode: 'MOW', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'LED', type: 'city', nameRu: 'Санкт-Петербург', nameEn: 'Saint Petersburg', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'AER', type: 'city', nameRu: 'Сочи', nameEn: 'Sochi', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'KZN', type: 'city', nameRu: 'Казань', nameEn: 'Kazan', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'SVX', type: 'city', nameRu: 'Екатеринбург', nameEn: 'Yekaterinburg', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'OVB', type: 'city', nameRu: 'Новосибирск', nameEn: 'Novosibirsk', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'KGD', type: 'city', nameRu: 'Калининград', nameEn: 'Kaliningrad', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'MRV', type: 'city', nameRu: 'Минеральные Воды', nameEn: 'Mineralnye Vody', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'UFA', type: 'city', nameRu: 'Уфа', nameEn: 'Ufa', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'KUF', type: 'city', nameRu: 'Самара', nameEn: 'Samara', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'MCX', type: 'city', nameRu: 'Махачкала', nameEn: 'Makhachkala', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'KJA', type: 'city', nameRu: 'Красноярск', nameEn: 'Krasnoyarsk', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'IKT', type: 'city', nameRu: 'Иркутск', nameEn: 'Irkutsk', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'VVO', type: 'city', nameRu: 'Владивосток', nameEn: 'Vladivostok', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'GOJ', type: 'city', nameRu: 'Нижний Новгород', nameEn: 'Nizhny Novgorod', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'CEK', type: 'city', nameRu: 'Челябинск', nameEn: 'Chelyabinsk', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'PEE', type: 'city', nameRu: 'Пермь', nameEn: 'Perm', countryRu: 'Россия', countryCode: 'RU' },
  { code: 'TJM', type: 'city', nameRu: 'Тюмень', nameEn: 'Tyumen', countryRu: 'Россия', countryCode: 'RU' },

  // СНГ и ближнее зарубежье
  { code: 'EVN', type: 'city', nameRu: 'Ереван', nameEn: 'Yerevan', countryRu: 'Армения', countryCode: 'AM' },
  { code: 'TBS', type: 'city', nameRu: 'Тбилиси', nameEn: 'Tbilisi', countryRu: 'Грузия', countryCode: 'GE' },
  { code: 'BUS', type: 'city', nameRu: 'Батуми', nameEn: 'Batumi', countryRu: 'Грузия', countryCode: 'GE' },
  { code: 'ALA', type: 'city', nameRu: 'Алматы', nameEn: 'Almaty', countryRu: 'Казахстан', countryCode: 'KZ' },
  { code: 'NQZ', type: 'city', nameRu: 'Астана', nameEn: 'Astana', countryRu: 'Казахстан', countryCode: 'KZ' },
  { code: 'TAS', type: 'city', nameRu: 'Ташкент', nameEn: 'Tashkent', countryRu: 'Узбекистан', countryCode: 'UZ' },
  { code: 'SKD', type: 'city', nameRu: 'Самарканд', nameEn: 'Samarkand', countryRu: 'Узбекистан', countryCode: 'UZ' },
  { code: 'GYD', type: 'city', nameRu: 'Баку', nameEn: 'Baku', countryRu: 'Азербайджан', countryCode: 'AZ' },
  { code: 'MSQ', type: 'city', nameRu: 'Минск', nameEn: 'Minsk', countryRu: 'Беларусь', countryCode: 'BY' },
  { code: 'FRU', type: 'city', nameRu: 'Бишкек', nameEn: 'Bishkek', countryRu: 'Кыргызстан', countryCode: 'KG' },

  // Популярные зарубежные направления
  { code: 'IST', type: 'city', nameRu: 'Стамбул', nameEn: 'Istanbul', countryRu: 'Турция', countryCode: 'TR' },
  { code: 'SAW', type: 'airport', nameRu: 'Сабиха Гёкчен', nameEn: 'Sabiha Gokcen', cityRu: 'Стамбул', cityCode: 'IST', countryRu: 'Турция', countryCode: 'TR' },
  { code: 'AYT', type: 'city', nameRu: 'Анталья', nameEn: 'Antalya', countryRu: 'Турция', countryCode: 'TR' },
  { code: 'DXB', type: 'city', nameRu: 'Дубай', nameEn: 'Dubai', countryRu: 'ОАЭ', countryCode: 'AE' },
  { code: 'AUH', type: 'city', nameRu: 'Абу-Даби', nameEn: 'Abu Dhabi', countryRu: 'ОАЭ', countryCode: 'AE' },
  { code: 'BKK', type: 'city', nameRu: 'Бангкок', nameEn: 'Bangkok', countryRu: 'Таиланд', countryCode: 'TH' },
  { code: 'HKT', type: 'city', nameRu: 'Пхукет', nameEn: 'Phuket', countryRu: 'Таиланд', countryCode: 'TH' },
  { code: 'BEG', type: 'city', nameRu: 'Белград', nameEn: 'Belgrade', countryRu: 'Сербия', countryCode: 'RS' },
  { code: 'CAI', type: 'city', nameRu: 'Каир', nameEn: 'Cairo', countryRu: 'Египет', countryCode: 'EG' },
  { code: 'SSH', type: 'city', nameRu: 'Шарм-эль-Шейх', nameEn: 'Sharm El Sheikh', countryRu: 'Египет', countryCode: 'EG' },
  { code: 'HRG', type: 'city', nameRu: 'Хургада', nameEn: 'Hurghada', countryRu: 'Египет', countryCode: 'EG' },
  { code: 'PEK', type: 'city', nameRu: 'Пекин', nameEn: 'Beijing', countryRu: 'Китай', countryCode: 'CN' },
  { code: 'SHA', type: 'city', nameRu: 'Шанхай', nameEn: 'Shanghai', countryRu: 'Китай', countryCode: 'CN' },
  { code: 'DPS', type: 'city', nameRu: 'Бали (Денпасар)', nameEn: 'Bali Denpasar', countryRu: 'Индонезия', countryCode: 'ID' },
  { code: 'PAR', type: 'city', nameRu: 'Париж', nameEn: 'Paris', countryRu: 'Франция', countryCode: 'FR' },
  { code: 'ROM', type: 'city', nameRu: 'Рим', nameEn: 'Rome', countryRu: 'Италия', countryCode: 'IT' },
  { code: 'LON', type: 'city', nameRu: 'Лондон', nameEn: 'London', countryRu: 'Великобритания', countryCode: 'GB' },
];

let cachedDirectory = SEED_LOCATIONS;
let directoryLoadedAt = 0;

function shouldSyncRemote() {
  if (process.env.NODE_ENV === 'test') return false;
  if (process.env.LOCATIONS_SYNC_REMOTE !== undefined) {
    return String(process.env.LOCATIONS_SYNC_REMOTE).trim().toLowerCase() === 'true';
  }
  return config.locations.syncRemote;
}

async function getLocationsDirectory() {
  if (!shouldSyncRemote()) {
    return SEED_LOCATIONS;
  }

  const now = Date.now();
  if (cachedDirectory.length > SEED_LOCATIONS.length && now - directoryLoadedAt < 3600_000) {
    return cachedDirectory;
  }

  try {
    const fromRedis = await redis.get(LOCATIONS_REDIS_KEY);
    if (fromRedis) {
      const parsed = JSON.parse(fromRedis);
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedDirectory = parsed;
        directoryLoadedAt = now;
        return cachedDirectory;
      }
    }
  } catch {
    // Продолжаем загрузку
  }

  try {
    const res = await fetch(`${config.travelpayouts.apiBase}/data/ru/cities.json`, {
      headers: { 'Accept-Encoding': 'gzip, deflate', Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const remoteCities = await res.json();
      if (Array.isArray(remoteCities)) {
        const byCode = new Map(SEED_LOCATIONS.map((loc) => [loc.code, loc]));
        for (const c of remoteCities) {
          if (!c?.code || !c?.name) continue;
          const code = String(c.code).toUpperCase();
          if (byCode.has(code)) continue;
          byCode.set(code, {
            code,
            type: 'city',
            nameRu: c.name,
            nameEn: c.name_translations?.en || c.name,
            countryRu: c.country_code || '',
            countryCode: c.country_code || '',
          });
        }
        const merged = Array.from(byCode.values());
        await redis.setEx(LOCATIONS_REDIS_KEY, LOCATIONS_TTL_SEC, JSON.stringify(merged));
        cachedDirectory = merged;
        directoryLoadedAt = now;
        return cachedDirectory;
      }
    }
  } catch (err) {
    console.warn('Locations remote sync skipped:', err?.message || 'Unknown error');
  }

  return SEED_LOCATIONS;
}

function scoreLocation(loc, queryLower) {
  const code = loc.code.toLowerCase();
  const nameRu = (loc.nameRu || '').toLowerCase();
  const nameEn = (loc.nameEn || '').toLowerCase();
  const cityRu = (loc.cityRu || '').toLowerCase();
  const countryRu = (loc.countryRu || '').toLowerCase();

  if (code === queryLower) return 100;
  if (nameRu.startsWith(queryLower) || nameEn.startsWith(queryLower)) return loc.type === 'city' ? 90 : 80;
  if (code.startsWith(queryLower)) return 75;
  if (cityRu.startsWith(queryLower)) return 70;
  if (nameRu.includes(queryLower) || nameEn.includes(queryLower)) return 55;
  if (countryRu.startsWith(queryLower)) return 40;
  return 0;
}

/**
 * Поиск городов и аэропортов для автокомплита (поддержка RU, EN и IATA-кодов)
 */
export async function searchLocations(query, limit = 8) {
  const clean = String(query || '').trim().toLowerCase();
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 8));
  const directory = await getLocationsDirectory();

  if (!clean) {
    return directory.filter((loc) => loc.type === 'city').slice(0, safeLimit);
  }

  return directory
    .map((loc) => ({ loc, score: scoreLocation(loc, clean) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.loc.code.localeCompare(b.loc.code))
    .slice(0, safeLimit)
    .map((entry) => entry.loc);
}

export async function getLocationByIata(code) {
  const upper = String(code || '').trim().toUpperCase();
  if (!upper) return null;
  const directory = await getLocationsDirectory();
  return directory.find((loc) => loc.code === upper) || null;
}
