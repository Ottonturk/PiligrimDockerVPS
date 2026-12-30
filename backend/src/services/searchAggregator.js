import { redis } from '../db/redis.js';
import { isTravelpayoutsMockMode, searchTravelpayoutsFlights } from '../adapters/travelpayoutsAdapter.js';
import { isYandexTravelMockMode, searchYandexFlights } from '../adapters/yandexTravelAdapter.js';
import { searchAmadeusFlights } from '../adapters/amadeusAdapter.js';

const FLIGHT_ADAPTERS = {
  aviasales: searchTravelpayoutsFlights,
  yandex: searchYandexFlights,
  amadeus: searchAmadeusFlights,
};

const CACHE_TTL_SECONDS = 900; // 15 минут

/**
 * Возвращает список активных провайдеров с учётом приоритета РФ-источников.
 * По умолчанию активен Travelpayouts / Aviasales; Яндекс Путешествия (ENABLE_YANDEX_TRAVEL=true)
 * и Amadeus (ENABLE_AMADEUS=true) включаются явными флагами в .env.
 */
export function getEnabledProviderKeys(env = process.env) {
  const keys = ['aviasales'];
  const enableYandex = String(env.ENABLE_YANDEX_TRAVEL || 'false').trim().toLowerCase() === 'true';
  if (enableYandex) {
    keys.push('yandex');
  }
  const enableAmadeus = String(env.ENABLE_AMADEUS || 'false').trim().toLowerCase() === 'true';
  if (enableAmadeus) {
    keys.push('amadeus');
  }
  return keys;
}

function buildCacheKey({ origin, destination, departureDate, returnDate, adults, travelClass }, activeProviders) {
  const o = String(origin).trim().toUpperCase();
  const d = String(destination).trim().toUpperCase();
  const ret = returnDate ? String(returnDate).trim() : 'ow';
  const pax = Number(adults) || 1;
  const cls = String(travelClass || 'ECONOMY').toUpperCase();
  const providersStr = [...activeProviders]
    .sort()
    .map((p) => {
      if (p === 'aviasales') return `aviasales:${isTravelpayoutsMockMode() ? 'mock' : 'live'}`;
      if (p === 'yandex') return `yandex:${isYandexTravelMockMode() ? 'mock' : 'live'}`;
      if (p === 'amadeus') return `amadeus:${(process.env.AMADEUS_ENV || 'mock').toLowerCase()}`;
      return p;
    })
    .join(',');

  return `flights:v3:${providersStr}:${o}:${d}:${departureDate}:${ret}:${pax}:${cls}`;
}

/**
 * Склеивает офферы разных провайдеров в единую карточку рейса по flightHash
 */
function mergeOffersIntoMap(groupedMap, normalizedItems) {
  for (const item of normalizedItems) {
    if (!item || !item.flightHash || !item.offer) continue;

    const existing = groupedMap.get(item.flightHash);
    if (existing) {
      const isDuplicate = existing.offers.some((o) => o.offerId === item.offer.offerId);
      if (!isDuplicate) {
        existing.offers.push(item.offer);
      }
    } else {
      groupedMap.set(item.flightHash, {
        flightHash: item.flightHash,
        itineraries: item.itineraries,
        offers: [item.offer],
      });
    }
  }
}

/**
 * Агрегатор поиска авиабилетов с кэшированием в Redis и поддержкой SSE-стриминга
 */
export async function aggregateFlightSearch(
  {
    origin,
    destination,
    departureDate,
    returnDate = null,
    adults = 1,
    travelClass = 'ECONOMY',
    providers = [],
    bypassCache = false,
  },
  onProgress = null
) {
  if (!origin || !destination || !departureDate) {
    throw new Error('Missing required flight search parameters: origin, destination, departureDate');
  }

  const enabledKeys = getEnabledProviderKeys();
  const enabledSet = new Set(enabledKeys);

  // Защита квот: клиент может выбрать только среди разрешённых на сервере провайдеров
  const activeKeys =
    Array.isArray(providers) && providers.length > 0
      ? providers.filter((p) => enabledSet.has(p) && FLIGHT_ADAPTERS[p])
      : enabledKeys;

  if (activeKeys.length === 0) return [];

  const cacheKey = buildCacheKey(
    { origin, destination, departureDate, returnDate, adults, travelClass },
    activeKeys
  );

  // 1. Проверяем кэш Redis (если не запрошено принудительное обновление bypassCache)
  if (!bypassCache) {
    const cached = await redis.get(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (typeof onProgress === 'function') {
          await onProgress(parsed, {
            fromCache: true,
            completedProviders: [...activeKeys],
            totalProviders: activeKeys.length,
          });
        }
        return parsed;
      } catch {
        // Если кэш повреждён, продолжаем живой опрос
      }
    }
  }

  // 2. Опрашиваем провайдеров параллельно с прогрессивной отдачей (SSE)
  const groupedFlights = new Map();
  const completedProviders = [];

  const searchParams = {
    origin: String(origin).trim().toUpperCase(),
    destination: String(destination).trim().toUpperCase(),
    departureDate: String(departureDate).trim(),
    returnDate: returnDate ? String(returnDate).trim() : null,
    adults: Number(adults) || 1,
    travelClass: String(travelClass || 'ECONOMY').toUpperCase(),
  };

  const tasks = activeKeys.map(async (providerKey) => {
    try {
      const items = await FLIGHT_ADAPTERS[providerKey](searchParams);
      if (Array.isArray(items) && items.length > 0) {
        mergeOffersIntoMap(groupedFlights, items);
      }
      completedProviders.push(providerKey);

      if (typeof onProgress === 'function') {
        await onProgress(Array.from(groupedFlights.values()), {
          fromCache: false,
          provider: providerKey,
          completedProviders: [...completedProviders],
          totalProviders: activeKeys.length,
        });
      }
    } catch (err) {
      completedProviders.push(providerKey);
      console.warn(`Flight adapter [${providerKey}] failed:`, err?.message || 'Unknown error');
      if (typeof onProgress === 'function') {
        await onProgress(Array.from(groupedFlights.values()), {
          fromCache: false,
          provider: providerKey,
          error: true,
          completedProviders: [...completedProviders],
          totalProviders: activeKeys.length,
        });
      }
    }
  });

  await Promise.allSettled(tasks);

  const combined = Array.from(groupedFlights.values());

  // 3. Сохраняем непустую выдачу в Redis
  if (combined.length > 0) {
    await redis.setEx(cacheKey, CACHE_TTL_SECONDS, JSON.stringify(combined));
  }

  return combined;
}
