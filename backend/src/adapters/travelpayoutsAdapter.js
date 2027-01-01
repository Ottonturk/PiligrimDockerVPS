import { config } from '../config/env.js';
import { redis } from '../db/redis.js';
import { getAirlineNameFromDirectory } from '../services/locationsService.js';
import { buildFlightHash, minutesToIsoDuration, normalizeFlightNumber } from '../utils/flightHash.js';

const CALENDAR_CACHE_TTL_SEC = 21600; // 6 часов для кэшированных цен календаря

/**
 * Карта мегаполисов с несколькими пассажирскими аэропортами.
 * Travelpayouts Data API v3 кэширует one-way билеты отдельно по каждому аэропорту,
 * поэтому опрос конкретных аэропортов хаба заметно расширяет выборку рейсов.
 */
const MULTI_AIRPORT_HUBS = {
  MOW: ['SVO', 'VKO', 'DME'],
  IST: ['IST', 'SAW'],
  DXB: ['DXB', 'DWC'],
  LON: ['LHR', 'LGW', 'STN'],
  PAR: ['CDG', 'ORY'],
  NYC: ['JFK', 'EWR', 'LGA'],
  TYO: ['HND', 'NRT'],
  MIL: ['MXP', 'BGY', 'LIN'],
  ROM: ['FCO', 'CIA'],
  BKK: ['BKK', 'DMK'],
  SEL: ['ICN', 'GMP'],
  SHA: ['PVG', 'SHA'],
  BJS: ['PEK', 'PKX'],
};

/**
 * Возвращает список дополнительных пар (аэропорт вылета -> аэропорт прилёта)
 * для мульти-аэропортовых мегаполисов (ограничено maxPairs для высокой скорости).
 */
export function getHubAirportPairs(origin, destination, maxPairs = 6) {
  const o = String(origin || '').trim().toUpperCase();
  const d = String(destination || '').trim().toUpperCase();
  const originAirports = MULTI_AIRPORT_HUBS[o] || [o];
  const destAirports = MULTI_AIRPORT_HUBS[d] || [d];

  if (originAirports.length === 1 && destAirports.length === 1) {
    return [];
  }

  const pairs = [];
  for (const oa of originAirports) {
    for (const da of destAirports) {
      if (oa === o && da === d) continue;
      if (oa === da) continue;
      pairs.push({ origin: oa, destination: da });
      if (pairs.length >= maxPairs) return pairs;
    }
  }
  return pairs;
}

/**
 * Формирует ссылку на полный живой поиск рейсов по маршруту и дате:
 * - если настроен White Label поддомен (TRAVELPAYOUTS_WHITELABEL_HOST, например tickets.piligrim.io),
 *   ведёт на https://<whitelabel>/flights/<slug>;
 * - иначе ведёт через партнёрский роутер tp.media/r (или aviasales.ru/search/<slug>?marker=...).
 */
export function buildLiveSearchFallback({ origin, destination, departureDate, returnDate = null, adults = 1 }) {
  const slug = makeFallbackSlug({ origin, destination, departureDate, returnDate, adults });
  const wlHost = (process.env.TRAVELPAYOUTS_WHITELABEL_HOST || config.travelpayouts.whiteLabelHost || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .toLowerCase();

  if (wlHost) {
    const wlUrl = new URL(`https://${wlHost}/flights/${slug}`);
    const marker = (process.env.TRAVELPAYOUTS_MARKER || config.travelpayouts.marker || '').trim();
    if (marker) {
      wlUrl.searchParams.set('marker', marker);
    }
    return {
      url: wlUrl.toString(),
      label: wlHost,
      isWhiteLabel: true,
    };
  }

  return {
    url: buildAviasalesAffiliateUrl(`/search/${slug}`, slug),
    label: 'Aviasales',
    isWhiteLabel: false,
  };
}

function getTravelpayoutsToken() {
  return (process.env.TRAVELPAYOUTS_TOKEN || config.travelpayouts.token || '').trim();
}

export function isTravelpayoutsMockMode() {
  const mode = (process.env.TRAVELPAYOUTS_ENV || config.travelpayouts.env || 'auto').trim().toLowerCase();
  if (mode === 'mock') return true;
  if (mode === 'live') return false;
  const token = getTravelpayoutsToken();
  if (!token || token.length < 16) return true;
  const lower = token.toLowerCase();
  return lower.startsWith('your_') || lower.includes('placeholder') || lower.includes('changeme');
}

export function getAirlineName(code) {
  return getAirlineNameFromDirectory(code);
}

/**
 * Формирование партнёрской ссылки Aviasales из поля `link` Data API v3:
 * - если заданы `TRAVELPAYOUTS_MARKER` и `TRAVELPAYOUTS_TRS`, оборачиваем в официальный
 *   роутер `https://tp.media/r?marker=...&trs=...&p=4114&u=...` (полная атрибуция по проекту и sub_id);
 * - если задан только `TRAVELPAYOUTS_MARKER`, отдаём прямую ссылку `https://www.aviasales.ru/...?marker=...`.
 */
export function buildAviasalesAffiliateUrl(rawLink, fallbackSlug = '') {
  let target;
  const trimmed = String(rawLink || '').trim();

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    target = new URL(trimmed);
  } else if (trimmed.startsWith('/')) {
    target = new URL(`https://www.aviasales.ru${trimmed}`);
  } else if (fallbackSlug) {
    target = new URL(`https://www.aviasales.ru/search/${fallbackSlug}`);
  } else {
    target = new URL('https://www.aviasales.ru/');
  }

  const marker = (process.env.TRAVELPAYOUTS_MARKER || config.travelpayouts.marker || '').trim();
  const trs = (process.env.TRAVELPAYOUTS_TRS || config.travelpayouts.trs || '').trim();
  const programId = (process.env.TRAVELPAYOUTS_AVIASALES_PROGRAM_ID || '4114').trim();

  if (marker && trs) {
    const tpUrl = new URL('https://tp.media/r');
    tpUrl.searchParams.set('marker', marker);
    tpUrl.searchParams.set('trs', trs);
    tpUrl.searchParams.set('p', programId);
    tpUrl.searchParams.set('u', target.toString());
    return tpUrl.toString();
  }

  if (marker && !target.searchParams.has('marker')) {
    target.searchParams.set('marker', marker);
  }

  return target.toString();
}

/**
 * Рассчитывает время прилёта с сохранением исходного смещения часового пояса
 * (например, '2026-07-15T13:00:00+03:00' + 200 мин -> '2026-07-15T16:20:00+03:00').
 */
export function estimateArrivalIso(departureAt, durationMin) {
  if (!departureAt || !durationMin) return null;
  const depDate = new Date(departureAt);
  if (Number.isNaN(depDate.getTime())) return null;

  const arrivalMs = depDate.getTime() + Number(durationMin) * 60_000;
  const offsetMatch = String(departureAt).match(/([+-])(\d{2}):(\d{2})$/);
  if (!offsetMatch) {
    return new Date(arrivalMs).toISOString();
  }

  const sign = offsetMatch[1] === '-' ? -1 : 1;
  const offsetMinutes = sign * (parseInt(offsetMatch[2], 10) * 60 + parseInt(offsetMatch[3], 10));
  const shifted = new Date(arrivalMs + offsetMinutes * 60_000);
  const isoLocal = shifted.toISOString().slice(0, 19);
  return `${isoLocal}${offsetMatch[0]}`;
}

function makeFallbackSlug({ origin, destination, departureDate, returnDate = null, adults = 1 }) {
  const o = String(origin).toUpperCase();
  const d = String(destination).toUpperCase();
  const outDdMm = `${departureDate.slice(8, 10)}${departureDate.slice(5, 7)}`;
  let slug = `${o}${outDdMm}${d}`;
  if (returnDate) {
    slug += `${returnDate.slice(8, 10)}${returnDate.slice(5, 7)}`;
  }
  slug += String(Math.max(1, Number(adults) || 1));
  return slug;
}

/**
 * Приведение сырого билета Travelpayouts Data API v3 к единой схеме метапоисковика
 */
function normalizeTravelpayoutsTicket(ticket, { currency = 'RUB', adults = 1 } = {}) {
  const carrierCode = String(ticket.airline || 'XX').trim().toUpperCase();
  const flightNum = normalizeFlightNumber(ticket.flight_number || '0');
  const originIata = String(ticket.origin_airport || ticket.origin || '').trim().toUpperCase();
  const destIata = String(ticket.destination_airport || ticket.destination || '').trim().toUpperCase();
  const departureAt = String(ticket.departure_at || '');
  const durationToMin = Number(ticket.duration_to || ticket.duration || 0);
  const outboundTransfers = Math.max(0, Number(ticket.transfers) || 0);

  const outboundLeg = {
    duration: minutesToIsoDuration(durationToMin || 180),
    stops: outboundTransfers,
    segments: [
      {
        carrierCode,
        carrierName: getAirlineName(carrierCode),
        flightNumber: `${carrierCode}-${flightNum}`,
        origin: originIata,
        destination: destIata,
        departureAt,
        arrivalAt: ticket.arrival_at || estimateArrivalIso(departureAt, durationToMin),
        duration: minutesToIsoDuration(durationToMin || 180),
      },
    ],
  };

  const itineraries = [outboundLeg];

  if (ticket.return_at) {
    const returnDurationMin = Number(ticket.duration_back || durationToMin || 180);
    const returnTransfers = Math.max(0, Number(ticket.return_transfers) || 0);
    const returnFlightNum = normalizeFlightNumber(ticket.return_flight_number || String(Number(flightNum) + 1 || flightNum));

    itineraries.push({
      duration: minutesToIsoDuration(returnDurationMin),
      stops: returnTransfers,
      segments: [
        {
          carrierCode,
          carrierName: getAirlineName(carrierCode),
          flightNumber: `${carrierCode}-${returnFlightNum}`,
          origin: destIata,
          destination: originIata,
          departureAt: String(ticket.return_at),
          arrivalAt: estimateArrivalIso(ticket.return_at, returnDurationMin),
          duration: minutesToIsoDuration(returnDurationMin),
        },
      ],
    });
  }

  const flightHash = buildFlightHash(itineraries);
  const priceTotal = Number(ticket.price || 0);
  const normalizedCurrency = String(currency || 'RUB').toUpperCase();
  const fallbackSlug = makeFallbackSlug({
    origin: ticket.origin || originIata,
    destination: ticket.destination || destIata,
    departureDate: departureAt.slice(0, 10),
    returnDate: ticket.return_at ? String(ticket.return_at).slice(0, 10) : null,
    adults,
  });

  const hasExplicitBaggage = typeof ticket.baggage === 'boolean';
  const baggageIncluded = hasExplicitBaggage ? ticket.baggage : false;

  return {
    flightHash,
    itineraries,
    offer: {
      offerId: `aviasales_${originIata}_${destIata}_${carrierCode}${flightNum}_${departureAt.slice(0, 16)}_${priceTotal}`,
      source: 'aviasales',
      bookingPartner: 'aviasales',
      isReferencePrice: false,
      priceOriginal: priceTotal,
      currency: normalizedCurrency,
      baggageIncluded,
      baggageUnknown: !hasExplicitBaggage,
      checkedBagsCount: baggageIncluded ? 1 : 0,
      paymentRegion: 'RU',
      affiliateUrl: buildAviasalesAffiliateUrl(ticket.link, fallbackSlug),
    },
  };
}

/**
 * Mock-данные Travelpayouts / Aviasales для CI и локальной разработки.
 * Рейс SU-2130 намеренно совпадает по flightHash с mock Amadeus для проверки дедупликации.
 */
function getMockTravelpayoutsFlights({ origin, destination, departureDate, returnDate = null, adults = 1 }) {
  const o = String(origin).toUpperCase();
  const d = String(destination).toUpperCase();
  const outDdMm = `${departureDate.slice(8, 10)}${departureDate.slice(5, 7)}`;
  const retDdMm = returnDate ? `${returnDate.slice(8, 10)}${returnDate.slice(5, 7)}` : '';
  const pax = Math.max(1, Number(adults) || 1);
  const baseSlug = `${o}${outDdMm}${d}${retDdMm}${pax}`;

  const rawTickets = [
    {
      origin: o,
      destination: d,
      price: 19400 * pax,
      airline: 'SU',
      flight_number: '2130',
      return_flight_number: '2131',
      departure_at: `${departureDate}T13:00:00+03:00`,
      return_at: returnDate ? `${returnDate}T16:10:00+03:00` : null,
      transfers: 0,
      return_transfers: 0,
      duration_to: 200,
      duration_back: 230,
      baggage: true,
      link: `/search/${baseSlug}?t=SU1752584400`,
    },
    {
      origin: o,
      destination: d,
      price: 14200 * pax,
      airline: 'DP',
      flight_number: '883',
      return_flight_number: '884',
      departure_at: `${departureDate}T08:40:00+03:00`,
      return_at: returnDate ? `${returnDate}T12:15:00+03:00` : null,
      transfers: 0,
      return_transfers: 0,
      duration_to: 215,
      duration_back: 220,
      baggage: false,
      link: `/search/${baseSlug}?t=DP1752568800`,
    },
    {
      origin: o,
      destination: d,
      price: 12950 * pax,
      airline: 'S7',
      flight_number: '3741',
      return_flight_number: '3742',
      departure_at: `${departureDate}T05:20:00+03:00`,
      return_at: returnDate ? `${returnDate}T09:10:00+03:00` : null,
      transfers: 1,
      return_transfers: 1,
      duration_to: 350,
      duration_back: 365,
      baggage: true,
      link: `/search/${baseSlug}?t=S71752556800`,
    },
  ];

  return rawTickets.map((t) => normalizeTravelpayoutsTicket(t, { currency: 'RUB', adults: pax }));
}

/**
 * Собирает и дедуплицирует билеты в одну сторону из нескольких Data API эндпоинтов Travelpayouts:
 * - v3 prices_for_dates (direct=false + direct=true) — по 1 лучшему общему и прямому тарифу;
 * - v1 prices/cheap — отдельные тарифы для 0, 1 и 2 пересадок с номерами рейсов;
 * - v2 prices/latest — дополнительные найденные за 48ч варианты на точную дату.
 */
export function mergeOneWayTravelpayoutsSources({
  v3All = [],
  v3Direct = [],
  v1CheapMap = null,
  v2Latest = [],
  origin,
  destination,
  departureDate,
  currency = 'RUB',
  adults = 1,
}) {
  const o = String(origin).toUpperCase();
  const d = String(destination).toUpperCase();
  const candidates = [];

  for (const t of [...(v3All || []), ...(v3Direct || [])]) {
    if (t && Number(t.price) > 0) {
      candidates.push(normalizeTravelpayoutsTicket(t, { currency, adults }));
    }
  }

  // v1/prices/cheap: { "0": { price, airline, flight_number, departure_at }, "1": ..., "2": ... }
  const destBucket = v1CheapMap?.[d] || v1CheapMap;
  if (destBucket && typeof destBucket === 'object') {
    for (const [stopsKey, item] of Object.entries(destBucket)) {
      if (!item || typeof item !== 'object' || Number(item.price) <= 0) continue;
      const itemDate = String(item.departure_at || '').slice(0, 10);
      if (itemDate && itemDate !== departureDate) continue;

      const transfers = Number.isFinite(Number(stopsKey)) ? Number(stopsKey) : 0;
      const slug = makeFallbackSlug({ origin: o, destination: d, departureDate, adults });
      candidates.push(
        normalizeTravelpayoutsTicket(
          {
            origin: o,
            destination: d,
            price: Number(item.price),
            airline: item.airline || 'XX',
            flight_number: item.flight_number || '0',
            departure_at: item.departure_at || `${departureDate}T00:00:00`,
            transfers,
            duration_to: Number(item.duration || 0) || (transfers === 0 ? 210 : 360),
            link: item.link || `/search/${slug}`,
          },
          { currency, adults }
        )
      );
    }
  }

  // v2/prices/latest: отбираем записи на точную дату вылета
  for (const item of v2Latest || []) {
    if (!item || Number(item.value) <= 0) continue;
    const itemDate = String(item.depart_date || '').slice(0, 10);
    if (itemDate !== departureDate) continue;

    const transfers = Math.max(0, Number(item.number_of_changes) || 0);
    const durationMin = Number(item.duration || 0) || (transfers === 0 ? 210 : 360);
    const slug = makeFallbackSlug({ origin: o, destination: d, departureDate, adults });
    const carrier = item.airline ? String(item.airline).toUpperCase() : 'AV';

    candidates.push(
      normalizeTravelpayoutsTicket(
        {
          origin: o,
          destination: d,
          price: Number(item.value),
          airline: carrier,
          flight_number: item.flight_number || `L${transfers}${durationMin}`,
          departure_at: item.departure_at || `${departureDate}T12:00:00`,
          transfers,
          duration_to: durationMin,
          link: item.link || `/search/${slug}`,
        },
        { currency, adults }
      )
    );
  }

  // Дедупликация по flightHash и (авиакомпания + пересадки + цена), оставляя минимальную цену
  const byHash = new Map();
  const seenSignature = new Set();

  for (const item of candidates) {
    const seg = item.itineraries?.[0]?.segments?.[0];
    const stops = item.itineraries?.[0]?.stops ?? 0;
    const sig = `${seg?.carrierCode || ''}_${stops}_${Math.round(item.offer?.priceOriginal || 0)}`;

    const existing = byHash.get(item.flightHash);
    if (existing) {
      if ((item.offer?.priceOriginal || Infinity) < (existing.offer?.priceOriginal || Infinity)) {
        byHash.set(item.flightHash, item);
      }
      continue;
    }

    if (seenSignature.has(sig)) continue;
    seenSignature.add(sig);
    byHash.set(item.flightHash, item);
  }

  return Array.from(byHash.values()).sort(
    (a, b) => (a.offer?.priceOriginal || 0) - (b.offer?.priceOriginal || 0)
  );
}

async function fetchTravelpayoutsJson(url, token) {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'X-Access-Token': token,
      'Accept-Encoding': 'gzip, deflate',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Travelpayouts HTTP ${response.status}: ${errText.slice(0, 200)}`);
  }

  return response.json();
}

/**
 * Основной метод поиска билетов через Travelpayouts Data API v3 (prices_for_dates).
 * Для билетов в одну сторону (one_way=true) дополняем выдачу параллельными запросами
 * (direct=true, v1/prices/cheap, v2/prices/latest), чтобы обходить ограничение группировки 1 запись/дата.
 */
export async function searchTravelpayoutsFlights({
  origin,
  destination,
  departureDate,
  returnDate = null,
  adults = 1,
  currencyCode = 'RUB',
}) {
  if (isTravelpayoutsMockMode()) {
    return getMockTravelpayoutsFlights({ origin, destination, departureDate, returnDate, adults });
  }

  const token = getTravelpayoutsToken();
  const o = String(origin).toUpperCase();
  const d = String(destination).toUpperCase();
  const cur = String(currencyCode || 'rub').toLowerCase();
  const base = config.travelpayouts.apiBase;

  const makeV3Url = (directFlag, reqOrigin = o, reqDest = d) => {
    const query = new URLSearchParams({
      origin: reqOrigin,
      destination: reqDest,
      departure_at: departureDate,
      unique: 'false',
      sorting: 'price',
      direct: directFlag ? 'true' : 'false',
      market: 'ru',
      currency: cur,
      limit: '30',
      page: '1',
      one_way: returnDate ? 'false' : 'true',
      token,
    });
    if (returnDate) {
      query.set('return_at', returnDate);
    }
    return `${base}/aviasales/v3/prices_for_dates?${query.toString()}`;
  };

  // Туда-обратно: v3 prices_for_dates сам возвращает множество комбинаций
  if (returnDate) {
    const payload = await fetchTravelpayoutsJson(makeV3Url(false), token);
    if (!payload?.success || !Array.isArray(payload.data)) {
      return [];
    }
    const responseCurrency = String(payload.currency || currencyCode || 'RUB').toUpperCase();
    return payload.data.map((ticket) =>
      normalizeTravelpayoutsTicket(ticket, { currency: responseCurrency, adults })
    );
  }

  // В одну сторону: параллельно собираем v3 (all + direct), аэропорты мегаполисов, v1/prices/cheap и v2/prices/latest
  const monthStart = `${departureDate.slice(0, 7)}-01`;
  const v1CheapParams = new URLSearchParams({
    origin: o,
    destination: d,
    depart_date: departureDate,
    currency: cur,
    token,
  });
  const v2LatestParams = new URLSearchParams({
    origin: o,
    destination: d,
    one_way: 'true',
    period_type: 'month',
    beginning_of_period: monthStart,
    currency: cur,
    limit: '100',
    sorting: 'price',
    show_to_affiliates: 'true',
    token,
  });

  const hubPairs = getHubAirportPairs(o, d, 6);
  const hubRequests = hubPairs.map((pair) => fetchTravelpayoutsJson(makeV3Url(false, pair.origin, pair.destination), token));

  const [v3AllRes, v3DirectRes, v1CheapRes, v2LatestRes, ...hubResults] = await Promise.allSettled([
    fetchTravelpayoutsJson(makeV3Url(false), token),
    fetchTravelpayoutsJson(makeV3Url(true), token),
    fetchTravelpayoutsJson(`${base}/v1/prices/cheap?${v1CheapParams.toString()}`, token),
    fetchTravelpayoutsJson(`${base}/v2/prices/latest?${v2LatestParams.toString()}`, token),
    ...hubRequests,
  ]);

  const anySucceeded = [v3AllRes, v3DirectRes, v1CheapRes, v2LatestRes, ...hubResults].some(
    (r) => r.status === 'fulfilled'
  );
  if (!anySucceeded) {
    throw v3AllRes.reason;
  }

  const hubTickets = hubResults.flatMap((r) =>
    r.status === 'fulfilled' && Array.isArray(r.value?.data) ? r.value.data : []
  );
  const v3All = [
    ...(v3AllRes.status === 'fulfilled' && Array.isArray(v3AllRes.value?.data) ? v3AllRes.value.data : []),
    ...hubTickets,
  ];
  const v3Direct =
    v3DirectRes.status === 'fulfilled' && Array.isArray(v3DirectRes.value?.data) ? v3DirectRes.value.data : [];
  const v1CheapMap = v1CheapRes.status === 'fulfilled' ? v1CheapRes.value?.data || null : null;
  const v2Latest =
    v2LatestRes.status === 'fulfilled' && Array.isArray(v2LatestRes.value?.data) ? v2LatestRes.value.data : [];

  const responseCurrency = String(
    (v3AllRes.status === 'fulfilled' && v3AllRes.value?.currency) || currencyCode || 'RUB'
  ).toUpperCase();

  return mergeOneWayTravelpayoutsSources({
    v3All,
    v3Direct,
    v1CheapMap,
    v2Latest,
    origin: o,
    destination: d,
    departureDate,
    currency: responseCurrency,
    adults,
  });
}

/**
 * Mock-данные календаря низких цен по дням месяца (для SSR-страниц и тестов)
 */
function getMockCalendarPrices({ origin, destination, month, direct = false }) {
  const [yearNum, monthNum] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
  const o = String(origin).toUpperCase();
  const d = String(destination).toUpperCase();
  const days = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayStr = String(day).padStart(2, '0');
    const date = `${month}-${dayStr}`;
    const isWeekend = [0, 5, 6].includes(new Date(Date.UTC(yearNum, monthNum - 1, day)).getUTCDay());
    const transfers = direct ? 0 : day % 3 === 0 ? 1 : 0;
    const basePrice = 13500 + ((day * 731) % 5200) + (isWeekend ? 2400 : 0) + (transfers === 0 ? 1200 : 0);
    const airline = transfers === 0 ? (day % 2 === 0 ? 'SU' : 'DP') : 'S7';
    const flightNumber = `${airline}-${100 + day * 7}`;
    const slug = `${o}${dayStr}${String(monthNum).padStart(2, '0')}${d}1`;

    days.push({
      date,
      price: basePrice,
      currency: 'RUB',
      airline,
      airlineName: getAirlineName(airline),
      flightNumber,
      transfers,
      durationMin: transfers === 0 ? 205 : 340,
      departureAt: `${date}T10:30:00+03:00`,
      affiliateUrl: buildAviasalesAffiliateUrl(`/search/${slug}`, slug),
    });
  }

  return days;
}

/**
 * Календарь минимальных цен по дням месяца (Travelpayouts Data API v3: grouped_prices)
 * Кэшируется в Redis на 6 часов.
 */
export async function getCalendarPrices({
  origin,
  destination,
  month, // YYYY-MM
  direct = false,
  currencyCode = 'RUB',
}) {
  const o = String(origin).toUpperCase();
  const d = String(destination).toUpperCase();
  const cur = String(currencyCode || 'RUB').toUpperCase();
  const mode = isTravelpayoutsMockMode() ? 'mock' : 'live';
  const cacheKey = `tp:calendar:v2:${mode}:${o}:${d}:${month}:${direct ? 'direct' : 'all'}:${cur}`;

  const cached = await redis.get(cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch {
      // Перезапрашиваем при битом кэше
    }
  }

  let days;
  if (isTravelpayoutsMockMode()) {
    days = getMockCalendarPrices({ origin: o, destination: d, month, direct });
  } else {
    const token = getTravelpayoutsToken();
    const query = new URLSearchParams({
      origin: o,
      destination: d,
      departure_at: month,
      group_by: 'departure_at',
      market: 'ru',
      currency: cur.toLowerCase(),
      direct: direct ? 'true' : 'false',
      token,
    });

    const url = `${config.travelpayouts.apiBase}/aviasales/v3/grouped_prices?${query.toString()}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Access-Token': token,
        'Accept-Encoding': 'gzip, deflate',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Travelpayouts grouped_prices error (${response.status}): ${errText.slice(0, 200)}`);
    }

    const payload = await response.json();
    const rawMap = payload?.data && typeof payload.data === 'object' ? payload.data : {};
    const respCur = String(payload?.currency || cur).toUpperCase();

    days = Object.entries(rawMap)
      .map(([dateKey, item]) => {
        const airline = String(item.airline || '').toUpperCase();
        const flightNum = normalizeFlightNumber(item.flight_number || '');
        const slug = makeFallbackSlug({
          origin: o,
          destination: d,
          departureDate: dateKey,
          adults: 1,
        });

        return {
          date: dateKey,
          price: Number(item.price || 0),
          currency: respCur,
          airline,
          airlineName: getAirlineName(airline),
          flightNumber: airline && flightNum ? `${airline}-${flightNum}` : airline,
          transfers: Math.max(0, Number(item.transfers) || 0),
          durationMin: Number(item.duration_to || item.duration || 0),
          departureAt: item.departure_at || null,
          affiliateUrl: buildAviasalesAffiliateUrl(item.link, slug),
        };
      })
      .filter((entry) => entry.price > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  const prices = days.map((x) => x.price).filter((p) => p > 0);
  const directPrices = days.filter((x) => x.transfers === 0).map((x) => x.price);
  const result = {
    origin: o,
    destination: d,
    month,
    currency: cur,
    stats: {
      daysCount: days.length,
      minPrice: prices.length > 0 ? Math.min(...prices) : null,
      avgPrice: prices.length > 0 ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : null,
      directMinPrice: directPrices.length > 0 ? Math.min(...directPrices) : null,
    },
    days,
  };

  if (days.length > 0) {
    await redis.setEx(cacheKey, CALENDAR_CACHE_TTL_SEC, JSON.stringify(result));
  }

  return result;
}

/**
 * Mock-подборка «Куда улететь из города» для локальной разработки и автотестов.
 */
function getMockExploreDeals({ origin, month = '', direct = false }) {
  const o = String(origin || 'MOW').toUpperCase();
  const baseDate = /^\d{4}-\d{2}$/.test(month)
    ? `${month}-14`
    : new Date(Date.now() + 21 * 86400_000).toISOString().slice(0, 10);

  const presets = [
    { destination: 'LED', price: 4800, transfers: 0, airline: 'DP', durationMin: 90 },
    { destination: 'AER', price: 6900, transfers: 0, airline: 'SU', durationMin: 215 },
    { destination: 'MSQ', price: 7400, transfers: 0, airline: 'B2', durationMin: 85 },
    { destination: 'KZN', price: 5400, transfers: 0, airline: 'S7', durationMin: 95 },
    { destination: 'MOW', price: 6200, transfers: 0, airline: 'SU', durationMin: 120 },
    { destination: 'EVN', price: 11800, transfers: 0, airline: 'A4', durationMin: 225 },
    { destination: 'GYD', price: 12900, transfers: 0, airline: 'J2', durationMin: 195 },
    { destination: 'IST', price: 15400, transfers: 0, airline: 'TK', durationMin: 295 },
    { destination: 'TAS', price: 16200, transfers: 0, airline: 'HY', durationMin: 245 },
    { destination: 'DXB', price: 21500, transfers: 0, airline: 'FZ', durationMin: 330 },
    { destination: 'AYT', price: 18400, transfers: 0, airline: 'PC', durationMin: 290 },
    { destination: 'PEK', price: 26800, transfers: 0, airline: 'SU', durationMin: 440 },
    { destination: 'BKK', price: 32900, transfers: 1, airline: 'S7', durationMin: 590 },
    { destination: 'HKT', price: 36500, transfers: 1, airline: 'SU', durationMin: 615 },
    { destination: 'TYO', price: 41200, transfers: 1, airline: 'CA', durationMin: 660 },
    { destination: 'MLE', price: 44900, transfers: 1, airline: 'EK', durationMin: 640 },
  ];

  // Небольшой сдвиг цены в зависимости от города вылета, чтобы города реалистично отличались
  const shift = ((o.charCodeAt(0) + o.charCodeAt(1) + o.charCodeAt(2)) % 7) * 450;

  return presets
    .filter((item) => item.destination !== o && (!direct || item.transfers === 0))
    .map((item, idx) => {
      const dayNum = String(Math.min(27, 8 + (idx % 18))).padStart(2, '0');
      const depDate = `${baseDate.slice(0, 7)}-${dayNum}`;
      return {
        origin: o,
        destination: item.destination,
        departureDate: depDate,
        price: item.price + shift,
        currency: 'RUB',
        airline: item.airline,
        airlineName: getAirlineName(item.airline),
        transfers: item.transfers,
        durationMin: item.durationMin,
      };
    })
    .sort((a, b) => a.price - b.price);
}

/**
 * Самые выгодные направления из выбранного города («Куда улететь из моего города»).
 * Travelpayouts Data API v3: /aviasales/v3/prices_for_dates без destination (unique=true, sorting=price).
 * Кэшируется в Redis на 6 часов.
 */
export async function getExploreDeals({
  origin,
  month = '', // YYYY-MM или '' для ближайших дат
  direct = false,
  limit = 24,
  currencyCode = 'RUB',
}) {
  const o = String(origin || '').trim().toUpperCase();
  const safeMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(month || '').trim())
    ? String(month).trim()
    : '';
  const cur = String(currencyCode || 'RUB').toUpperCase();
  const safeLimit = Math.min(30, Math.max(4, Number(limit) || 24));
  const mode = isTravelpayoutsMockMode() ? 'mock' : 'live';
  const cacheKey = `tp:explore:v1:${mode}:${o}:${safeMonth || 'any'}:${direct ? 'direct' : 'all'}:${cur}`;

  const cached = await redis.get(cacheKey);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      return { ...parsed, items: (parsed.items || []).slice(0, safeLimit) };
    } catch {
      // Перезапрашиваем при повреждённом кэше
    }
  }

  let items = [];
  if (isTravelpayoutsMockMode()) {
    items = getMockExploreDeals({ origin: o, month: safeMonth, direct });
  } else {
    const token = getTravelpayoutsToken();
    const fetchRaw = async (departureAtParam) => {
      const query = new URLSearchParams({
        origin: o,
        unique: 'true',
        sorting: 'price',
        direct: direct ? 'true' : 'false',
        limit: '30',
        market: 'ru',
        currency: cur.toLowerCase(),
        one_way: 'true',
        token,
      });
      if (departureAtParam) {
        query.set('departure_at', departureAtParam);
      }

      const url = `${config.travelpayouts.apiBase}/aviasales/v3/prices_for_dates?${query.toString()}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-Access-Token': token,
          'Accept-Encoding': 'gzip, deflate',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        throw new Error(`Travelpayouts explore error (${response.status})`);
      }
      const payload = await response.json();
      const respCur = String(payload?.currency || cur).toUpperCase();
      const rawList = Array.isArray(payload?.data) ? payload.data : [];

      return rawList
        .map((row) => {
          const dest = String(row.destination || '').trim().toUpperCase();
          const price = Math.round(Number(row.price || 0));
          const airline = String(row.airline || '').trim().toUpperCase();
          const depDate = String(row.departure_at || '').slice(0, 10);
          if (!dest || dest === o || !Number.isFinite(price) || price <= 0 || !depDate) return null;
          return {
            origin: o,
            destination: dest,
            departureDate: depDate,
            price,
            currency: respCur,
            airline,
            airlineName: getAirlineName(airline),
            transfers: Math.max(0, Number(row.transfers) || 0),
            durationMin: Number(row.duration_to || row.duration || 0),
          };
        })
        .filter(Boolean);
    };

    items = await fetchRaw(safeMonth);
    // Если для конкретного месяца данных мало (например, дальний региональный хаб), добираем ближайшие даты
    if (safeMonth && items.length < 6) {
      const anyDates = await fetchRaw('');
      const seenDest = new Set(items.map((x) => x.destination));
      for (const candidate of anyDates) {
        if (!seenDest.has(candidate.destination)) {
          seenDest.add(candidate.destination);
          items.push(candidate);
        }
      }
    }

    // Дедуплицируем по destination, оставляя минимальную цену
    const byDest = new Map();
    for (const item of items) {
      const existing = byDest.get(item.destination);
      if (!existing || item.price < existing.price) {
        byDest.set(item.destination, item);
      }
    }
    items = Array.from(byDest.values()).sort((a, b) => a.price - b.price);
  }

  const result = {
    origin: o,
    month: safeMonth || null,
    direct,
    currency: cur,
    items,
  };

  if (items.length > 0) {
    await redis.setEx(cacheKey, CALENDAR_CACHE_TTL_SEC, JSON.stringify(result));
  }

  return { ...result, items: items.slice(0, safeLimit) };
}
