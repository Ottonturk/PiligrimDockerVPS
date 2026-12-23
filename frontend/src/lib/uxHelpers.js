/**
 * Чистые UX-утилиты для истории недавних поисков, клиентских фильтров рейсов
 * (время вылета, авиакомпании) и столбчатой диаграммы динамики цен.
 */

export const RECENT_SEARCHES_KEY = 'piligrim_recent_searches_v1';
export const MAX_RECENT_SEARCHES = 6;

export const TIME_SLOTS = [
  { key: 'morning', label: 'Утро', range: '06–12', minHour: 6, maxHour: 11 },
  { key: 'day', label: 'День', range: '12–18', minHour: 12, maxHour: 17 },
  { key: 'evening', label: 'Вечер', range: '18–24', minHour: 18, maxHour: 23 },
  { key: 'night', label: 'Ночь', range: '00–06', minHour: 0, maxHour: 5 },
];

export function normalizeRecentSearchEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const origin = String(entry.origin || '').trim().toUpperCase();
  const destination = String(entry.destination || '').trim().toUpperCase();
  const departureDate = String(entry.departureDate || '').trim();
  const returnDate = String(entry.returnDate || '').trim();

  if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination) || origin === destination) {
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
    return null;
  }
  if (returnDate && !/^\d{4}-\d{2}-\d{2}$/.test(returnDate)) {
    return null;
  }

  const adults = Math.min(6, Math.max(1, Number(entry.adults) || 1));
  const travelClass = String(entry.travelClass || 'ECONOMY').toUpperCase() === 'BUSINESS'
    ? 'BUSINESS'
    : 'ECONOMY';

  return {
    id: `${origin}-${destination}-${departureDate}-${returnDate || 'ow'}`,
    origin,
    originLabel: String(entry.originLabel || origin).trim() || origin,
    destination,
    destinationLabel: String(entry.destinationLabel || destination).trim() || destination,
    departureDate,
    returnDate,
    adults,
    travelClass,
    savedAt: Number(entry.savedAt) || Date.now(),
  };
}

export function upsertRecentSearch(existingList = [], rawEntry, limit = MAX_RECENT_SEARCHES) {
  const normalized = normalizeRecentSearchEntry(rawEntry);
  if (!normalized) return Array.isArray(existingList) ? existingList : [];

  const filtered = (Array.isArray(existingList) ? existingList : [])
    .map(normalizeRecentSearchEntry)
    .filter((item) => item && item.id !== normalized.id);

  return [normalized, ...filtered].slice(0, limit);
}

export function loadRecentSearches() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeRecentSearchEntry).filter(Boolean).slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function saveRecentSearch(rawEntry) {
  if (typeof window === 'undefined') return [];
  try {
    const next = upsertRecentSearch(loadRecentSearches(), rawEntry, MAX_RECENT_SEARCHES);
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function removeRecentSearch(id) {
  if (typeof window === 'undefined') return [];
  try {
    const next = loadRecentSearches().filter((item) => item.id !== id);
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function clearRecentSearches() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getDepartureTimeSlot(isoDateTime = '') {
  const match = String(isoDateTime || '').match(/T(\d{2}):\d{2}/);
  if (!match) return null;
  const hour = Number(match[1]);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;

  for (const slot of TIME_SLOTS) {
    if (hour >= slot.minHour && hour <= slot.maxHour) {
      return slot.key;
    }
  }
  return null;
}

export function getFlightDepartureTimeSlot(flight) {
  const firstSeg = flight?.itineraries?.[0]?.segments?.[0];
  return firstSeg ? getDepartureTimeSlot(firstSeg.departureAt) : null;
}

export function getFlightPrimaryAirline(flight) {
  const firstSeg = flight?.itineraries?.[0]?.segments?.[0];
  if (!firstSeg) return null;
  const code = String(firstSeg.carrierCode || '').trim().toUpperCase();
  const name = String(firstSeg.carrierName || code).trim();
  if (!code && !name) return null;
  return {
    code: code || name.toUpperCase(),
    name: name || code,
  };
}

/**
 * Собирает список авиакомпаний из текущей выдачи с минимальной ценой и количеством рейсов,
 * отсортированный от самых дешёвых к более дорогим.
 */
export function extractAirlinesSummary(rawFlights = []) {
  const map = new Map();

  for (const flight of rawFlights || []) {
    const airline = getFlightPrimaryAirline(flight);
    if (!airline) continue;

    const offers = flight.offers || [];
    const priceCandidates = offers
      .map((o) => Number(o.priceBaseRub ?? o.priceOriginal))
      .filter((n) => Number.isFinite(n) && n > 0);
    const flightPrice =
      priceCandidates.length > 0
        ? Math.min(...priceCandidates)
        : Number(flight.bestPriceRub || flight.bestPrice || 0);

    const existing = map.get(airline.code);
    if (!existing) {
      map.set(airline.code, {
        code: airline.code,
        name: airline.name,
        count: 1,
        minPriceRub: flightPrice > 0 ? Math.round(flightPrice) : null,
      });
    } else {
      existing.count += 1;
      if (airline.name.length > existing.name.length) {
        existing.name = airline.name;
      }
      if (flightPrice > 0 && (existing.minPriceRub === null || flightPrice < existing.minPriceRub)) {
        existing.minPriceRub = Math.round(flightPrice);
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      (a.minPriceRub ?? Number.MAX_SAFE_INTEGER) - (b.minPriceRub ?? Number.MAX_SAFE_INTEGER) ||
      a.name.localeCompare(b.name, 'ru')
  );
}

/**
 * Подготавливает данные столбчатой диаграммы минимальных цен по дням месяца.
 */
export function buildPriceChartBars(days = []) {
  const validDays = (Array.isArray(days) ? days : [])
    .filter((d) => d && d.date && Number.isFinite(Number(d.price)) && Number(d.price) > 0)
    .slice()
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  if (validDays.length === 0) return [];

  const prices = validDays.map((d) => Number(d.price));
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const spread = maxPrice - minPrice;

  return validDays.map((day) => {
    const price = Number(day.price);
    const ratio = spread > 0 ? (price - minPrice) / spread : 0.35;
    // Диапазон высоты 22%..100%, чтобы даже самый дешёвый столбец был чётко виден и удобен для клика
    const heightPct = Math.round(22 + ratio * 78);
    const dayNum = String(day.date).slice(8, 10).replace(/^0/, '');

    return {
      date: day.date,
      dayNum,
      price,
      currency: day.currency || 'RUB',
      airline: day.airlineName || day.airline || '',
      transfers: Number(day.transfers) || 0,
      heightPct,
      isBest: price <= minPrice * 1.05,
    };
  });
}
