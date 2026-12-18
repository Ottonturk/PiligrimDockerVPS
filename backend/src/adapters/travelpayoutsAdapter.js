import { config } from '../config/env.js';
import { redis } from '../db/redis.js';
import { buildFlightHash, minutesToIsoDuration, normalizeFlightNumber } from '../utils/flightHash.js';

const CALENDAR_CACHE_TTL_SEC = 21600; // 6 часов для кэшированных цен календаря

const AIRLINE_NAMES = {
  SU: 'Аэрофлот',
  S7: 'S7 Airlines',
  DP: 'Победа',
  U6: 'Уральские авиалинии',
  UT: 'UTair',
  N4: 'Nordwind Airlines',
  '5N': 'Smartavia',
  FV: 'Россия',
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
  const normalized = String(code || '').trim().toUpperCase();
  return AIRLINE_NAMES[normalized] || normalized;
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
 * Основной метод поиска билетов через Travelpayouts Data API v3 (prices_for_dates)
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
  const query = new URLSearchParams({
    origin: String(origin).toUpperCase(),
    destination: String(destination).toUpperCase(),
    departure_at: departureDate,
    unique: 'false',
    sorting: 'price',
    direct: 'false',
    market: 'ru',
    currency: String(currencyCode || 'rub').toLowerCase(),
    limit: '30',
    page: '1',
    one_way: returnDate ? 'false' : 'true',
    token,
  });

  if (returnDate) {
    query.set('return_at', returnDate);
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
    const errText = await response.text();
    throw new Error(`Travelpayouts prices_for_dates error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const payload = await response.json();
  if (!payload?.success || !Array.isArray(payload.data)) {
    return [];
  }

  const responseCurrency = String(payload.currency || currencyCode || 'RUB').toUpperCase();
  return payload.data.map((ticket) =>
    normalizeTravelpayoutsTicket(ticket, { currency: responseCurrency, adults })
  );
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
