import { buildFlightHash, minutesToIsoDuration, normalizeFlightNumber } from '../utils/flightHash.js';

/**
 * Адаптер Яндекс Путешествий (партнёрская программа Яндекс Дистрибуции:
 * https://yandex.ru/support/travel-distr/ru/steps).
 *
 * Режимы работы (YANDEX_TRAVEL_ENV):
 *  - 'mock': тестовая выдача с пересекающимися flightHash для проверки склейки и ранжирования;
 *  - 'live': живой запрос к партнёрскому API (при наличии YANDEX_TRAVEL_API_URL + YANDEX_TRAVEL_API_KEY);
 *  - 'auto' (по умолчанию): 'live', если заданы API URL и ключ; иначе 'mock' в test/development,
 *    а в production без ключей API безопасно возвращает [] (не подмешивает тестовые цены в прод!).
 */

function isSafeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function isYandexTravelMockMode(env = process.env) {
  const mode = String(env.YANDEX_TRAVEL_ENV || 'auto').trim().toLowerCase();
  if (mode === 'mock') return true;
  if (mode === 'live') return false;
  const hasLiveApi = Boolean(
    String(env.YANDEX_TRAVEL_API_URL || '').trim() &&
      String(env.YANDEX_TRAVEL_API_KEY || '').trim()
  );
  if (hasLiveApi) return false;
  const nodeEnv = String(env.NODE_ENV || '').trim().toLowerCase();
  return nodeEnv === 'test' || nodeEnv === 'development';
}

/**
 * Формирует корректную реферальную ссылку Яндекс Дистрибуции на travel.yandex.ru/avia/
 * с поддержкой affiliate_clid, affiliate_vid, опционального erid и кастомного шаблона.
 */
export function buildYandexAffiliateUrl({
  origin,
  destination,
  departureDate,
  returnDate = null,
  adults = 1,
  clid = '',
  vid = '',
  erid = '',
  template = '',
  rawUrl = '',
} = {}) {
  const cleanClid = String(clid || process.env.YANDEX_TRAVEL_CLID || '').trim();
  const cleanVid = String(vid || process.env.YANDEX_TRAVEL_VID || '').trim();
  const cleanErid = String(erid || process.env.YANDEX_TRAVEL_ERID || '').trim();
  const cleanTemplate = String(template || process.env.YANDEX_TRAVEL_AFFILIATE_TEMPLATE || '').trim();

  // 1. Если живой API Яндекса вернул прямую ссылку на оффер — бережно добавляем партнёрские метки
  if (rawUrl) {
    const validRaw = isSafeHttpUrl(rawUrl);
    if (validRaw) {
      const parsed = new URL(validRaw);
      if (cleanClid && !parsed.searchParams.has('affiliate_clid')) {
        parsed.searchParams.set('affiliate_clid', cleanClid);
      }
      if (cleanVid && !parsed.searchParams.has('affiliate_vid')) {
        parsed.searchParams.set('affiliate_vid', cleanVid);
      }
      if (cleanErid && !parsed.searchParams.has('erid')) {
        parsed.searchParams.set('erid', cleanErid);
      }
      return parsed.toString();
    }
  }

  const o = String(origin || '').trim().toUpperCase();
  const d = String(destination || '').trim().toUpperCase();
  const dep = String(departureDate || '').trim();
  const ret = returnDate ? String(returnDate).trim() : '';
  const pax = String(Math.max(1, Number(adults) || 1));

  // 2. Если задан кастомный шаблон из генератора ссылок Яндекс Дистрибуции (вкл. ya.cc или диплинки)
  if (cleanTemplate) {
    const tokens = {
      origin: o,
      destination: d,
      departureDate: dep,
      returnDate: ret,
      adults: pax,
      clid: encodeURIComponent(cleanClid),
      vid: encodeURIComponent(cleanVid),
      erid: encodeURIComponent(cleanErid),
    };
    const rendered = cleanTemplate.replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, key) =>
      Object.prototype.hasOwnProperty.call(tokens, key) ? tokens[key] : ''
    );
    const validTemplateUrl = isSafeHttpUrl(rendered);
    if (validTemplateUrl) {
      const parsed = new URL(validTemplateUrl);
      if (cleanClid && !parsed.searchParams.has('affiliate_clid') && !cleanTemplate.includes('{clid}')) {
        parsed.searchParams.set('affiliate_clid', cleanClid);
      }
      if (cleanVid && !parsed.searchParams.has('affiliate_vid') && !cleanTemplate.includes('{vid}')) {
        parsed.searchParams.set('affiliate_vid', cleanVid);
      }
      if (cleanErid && !parsed.searchParams.has('erid') && !cleanTemplate.includes('{erid}')) {
        parsed.searchParams.set('erid', cleanErid);
      }
      return parsed.toString();
    }
  }

  // 3. Базовый реферальный URL поиска авиабилетов Яндекс Путешествий
  const url = new URL('https://travel.yandex.ru/avia/search/');
  if (o) url.searchParams.set('pointFrom', o);
  if (d) url.searchParams.set('pointTo', d);
  if (dep) url.searchParams.set('date', dep);
  if (ret) url.searchParams.set('returnDate', ret);
  url.searchParams.set('adults', pax);
  if (cleanClid) url.searchParams.set('affiliate_clid', cleanClid);
  if (cleanVid) url.searchParams.set('affiliate_vid', cleanVid);
  if (cleanErid) url.searchParams.set('erid', cleanErid);

  return url.toString();
}

function normalizeSegment(seg = {}, fallbackOrigin = '', fallbackDest = '', fallbackDate = '') {
  const carrierCode = String(seg.carrierCode || seg.airline || seg.companyCode || 'SU')
    .trim()
    .toUpperCase();
  const rawNum = normalizeFlightNumber(seg.number || seg.flightNumber || '000');
  const flightNumber = rawNum.startsWith(`${carrierCode}-`) ? rawNum : `${carrierCode}-${rawNum}`;
  const durationIso =
    typeof seg.duration === 'string' && seg.duration.startsWith('P')
      ? seg.duration
      : minutesToIsoDuration(Number(seg.durationMin || seg.durationMinutes || 180));

  return {
    carrierCode,
    carrierName: String(seg.carrierName || seg.airlineName || carrierCode).trim(),
    flightNumber,
    origin: String(seg.origin || seg.from || fallbackOrigin).trim().toUpperCase(),
    destination: String(seg.destination || seg.to || fallbackDest).trim().toUpperCase(),
    departureAt: seg.departureAt || seg.departure || `${fallbackDate}T10:00:00`,
    arrivalAt: seg.arrivalAt || seg.arrival || `${fallbackDate}T13:00:00`,
    duration: durationIso,
  };
}

/**
 * Приводит сырой оффер Яндекс Путешествий к единой схеме метапоисковика.
 */
export function normalizeYandexOffer(
  rawOffer = {},
  { origin, destination, departureDate, returnDate = null, adults = 1 } = {}
) {
  const rawLegs = Array.isArray(rawOffer.itineraries)
    ? rawOffer.itineraries
    : Array.isArray(rawOffer.legs)
      ? rawOffer.legs
      : [];

  if (rawLegs.length === 0) return null;

  const itineraries = rawLegs.map((leg, idx) => {
    const legOrigin = idx === 0 ? origin : destination;
    const legDest = idx === 0 ? destination : origin;
    const legDate = idx === 0 ? departureDate : returnDate || departureDate;
    const segments = (leg.segments || []).map((seg) =>
      normalizeSegment(seg, legOrigin, legDest, legDate)
    );
    const durationIso =
      typeof leg.duration === 'string' && leg.duration.startsWith('P')
        ? leg.duration
        : minutesToIsoDuration(Number(leg.durationMin || leg.durationMinutes || 210));

    return {
      duration: durationIso,
      stops: Math.max((segments.length || 1) - 1, Number(leg.stops) || 0),
      segments,
    };
  });

  if (!itineraries[0]?.segments?.length) return null;

  const priceOriginal = Number(
    rawOffer.price?.value ?? rawOffer.price?.amount ?? rawOffer.priceRub ?? rawOffer.price ?? 0
  );
  if (!Number.isFinite(priceOriginal) || priceOriginal <= 0) return null;

  const currency = String(rawOffer.price?.currency || rawOffer.currency || 'RUB')
    .trim()
    .toUpperCase();
  const baggageIncluded = Boolean(rawOffer.baggageIncluded ?? rawOffer.baggage?.included ?? false);
  const checkedBagsCount = baggageIncluded ? Math.max(1, Number(rawOffer.checkedBagsCount) || 1) : 0;

  const flightHash = buildFlightHash(itineraries);
  const offerKey = String(rawOffer.id || rawOffer.offerId || flightHash).slice(0, 80);

  return {
    flightHash,
    itineraries,
    offer: {
      offerId: `yandex_${offerKey}`,
      source: 'yandex',
      bookingPartner: 'yandex',
      isReferencePrice: false,
      priceOriginal,
      currency,
      baggageIncluded,
      checkedBagsCount,
      paymentRegion: 'RU',
      affiliateUrl: buildYandexAffiliateUrl({
        origin,
        destination,
        departureDate,
        returnDate,
        adults,
        rawUrl: rawOffer.deepLink || rawOffer.url || '',
      }),
    },
  };
}

/**
 * Тестовые (mock) предложения Яндекс Путешествий:
 * - SU-2130 (13:00) намеренно совпадает по flightHash с mock Aviasales и Amadeus для проверки склейки и сравнения цен;
 * - S7-3741 и TK-418 проверяют межагрегаторное ранжирование (smart_score / price_asc / duration_asc).
 */
function getMockYandexOffers({ origin, destination, departureDate, returnDate = null, adults = 1 }) {
  const o = String(origin).toUpperCase();
  const d = String(destination).toUpperCase();

  const buildReturnLeg = (carrierCode, carrierName, number) => {
    if (!returnDate) return [];
    return [
      {
        duration: 'PT3H50M',
        stops: 0,
        segments: [
          {
            carrierCode,
            carrierName,
            number,
            origin: d,
            destination: o,
            departureAt: `${returnDate}T16:10:00+03:00`,
            arrivalAt: `${returnDate}T20:00:00+03:00`,
            duration: 'PT3H50M',
          },
        ],
      },
    ];
  };

  const mockRaw = [
    {
      id: `su2130_${departureDate}`,
      price: { value: 18900, currency: 'RUB' },
      baggageIncluded: true,
      itineraries: [
        {
          duration: 'PT3H20M',
          stops: 0,
          segments: [
            {
              carrierCode: 'SU',
              carrierName: 'Аэрофлот',
              number: '2130',
              origin: o,
              destination: d,
              departureAt: `${departureDate}T13:00:00+03:00`,
              arrivalAt: `${departureDate}T16:20:00+03:00`,
              duration: 'PT3H20M',
            },
          ],
        },
        ...buildReturnLeg('SU', 'Аэрофлот', '2131'),
      ],
    },
    {
      id: `s73741_${departureDate}`,
      price: { value: 14950, currency: 'RUB' },
      baggageIncluded: false,
      itineraries: [
        {
          duration: 'PT3H25M',
          stops: 0,
          segments: [
            {
              carrierCode: 'S7',
              carrierName: 'S7 Airlines',
              number: '3741',
              origin: o,
              destination: d,
              departureAt: `${departureDate}T08:40:00+03:00`,
              arrivalAt: `${departureDate}T12:05:00+03:00`,
              duration: 'PT3H25M',
            },
          ],
        },
        ...buildReturnLeg('S7', 'S7 Airlines', '3742'),
      ],
    },
    {
      id: `tk418_${departureDate}`,
      price: { value: 21400, currency: 'RUB' },
      baggageIncluded: true,
      itineraries: [
        {
          duration: 'PT3H15M',
          stops: 0,
          segments: [
            {
              carrierCode: 'TK',
              carrierName: 'Turkish Airlines',
              number: '418',
              origin: o,
              destination: d,
              departureAt: `${departureDate}T15:20:00+03:00`,
              arrivalAt: `${departureDate}T18:35:00+03:00`,
              duration: 'PT3H15M',
            },
          ],
        },
        ...buildReturnLeg('TK', 'Turkish Airlines', '419'),
      ],
    },
  ];

  return mockRaw
    .map((raw) => normalizeYandexOffer(raw, { origin: o, destination: d, departureDate, returnDate, adults }))
    .filter(Boolean);
}

/**
 * Основной метод поиска авиабилетов в Яндекс Путешествиях (аналогичен searchTravelpayoutsFlights / searchAmadeusFlights).
 */
export async function searchYandexFlights({
  origin,
  destination,
  departureDate,
  returnDate = null,
  adults = 1,
  travelClass = 'ECONOMY',
}) {
  if (isYandexTravelMockMode()) {
    return getMockYandexOffers({ origin, destination, departureDate, returnDate, adults });
  }

  const apiUrl = String(process.env.YANDEX_TRAVEL_API_URL || '').trim();
  const apiKey = String(process.env.YANDEX_TRAVEL_API_KEY || '').trim();
  if (!apiUrl || !apiKey) {
    // В production без выданных Яндексом API-ключей не отдаём mock-цены и не роняем выдачу Aviasales
    return [];
  }

  const query = new URLSearchParams({
    from: String(origin).trim().toUpperCase(),
    to: String(destination).trim().toUpperCase(),
    date: String(departureDate).trim(),
    adults: String(Math.max(1, Number(adults) || 1)),
    klass: String(travelClass || 'ECONOMY').trim().toLowerCase(),
  });
  if (returnDate) {
    query.set('return_date', String(returnDate).trim());
  }
  const clid = String(process.env.YANDEX_TRAVEL_CLID || '').trim();
  if (clid) {
    query.set('affiliate_clid', clid);
  }

  const separator = apiUrl.includes('?') ? '&' : '?';
  const response = await fetch(`${apiUrl}${separator}${query.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: apiKey.includes(' ') ? apiKey : `OAuth ${apiKey}`,
      'X-Api-Key': apiKey,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(7000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Yandex Travel API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const payload = await response.json();
  const rawList = Array.isArray(payload?.offers)
    ? payload.offers
    : Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.items)
        ? payload.items
        : [];

  return rawList
    .map((raw) => normalizeYandexOffer(raw, { origin, destination, departureDate, returnDate, adults }))
    .filter(Boolean);
}
