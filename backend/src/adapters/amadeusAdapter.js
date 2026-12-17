import crypto from 'node:crypto';
import { redis } from '../db/redis.js';

const AMADEUS_HOSTS = {
  test: 'https://test.api.amadeus.com',
  production: 'https://api.amadeus.com',
};

function getEnvMode() {
  return (process.env.AMADEUS_ENV || 'mock').trim().toLowerCase();
}

function getBaseUrl(envMode) {
  return AMADEUS_HOSTS[envMode] || AMADEUS_HOSTS.test;
}

/**
 * Получение и кэширование OAuth2-токена Amadeus в Redis
 */
async function getAccessToken(envMode) {
  const tokenCacheKey = `amadeus:oauth_token:${envMode}`;
  const cachedToken = await redis.get(tokenCacheKey);
  if (cachedToken) return cachedToken;

  const clientId = process.env.AMADEUS_CLIENT_ID;
  const clientSecret = process.env.AMADEUS_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('AMADEUS_CLIENT_ID or AMADEUS_CLIENT_SECRET is missing');
  }

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
  });

  const baseUrl = getBaseUrl(envMode);
  const response = await fetch(`${baseUrl}/v1/security/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`Amadeus Auth failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  const ttl = Math.max((data.expires_in || 1799) - 120, 60);
  await redis.setEx(tokenCacheKey, ttl, data.access_token);

  return data.access_token;
}

/**
 * Нормализация номера рейса (убирает ведущие нули: '0414' -> '414')
 */
function normalizeFlightNumber(num) {
  const raw = String(num || '').trim().toUpperCase();
  if (/^\d+$/.test(raw)) {
    return String(parseInt(raw, 10));
  }
  return raw;
}

/**
 * Нормализация локального времени вылета до YYYY-MM-DDTHH:MM (без таймзоны)
 * для стабильной дедупликации между Amadeus и Travelpayouts/Aviasales.
 */
function normalizeLocalDepartureMinute(isoDateTime = '') {
  const match = String(isoDateTime).match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  return match ? match[1] : String(isoDateTime).slice(0, 16);
}

/**
 * Генерация уникального отпечатка рейса для дедупликации между провайдерами
 */
export function buildFlightHash(itineraries) {
  const segmentsKey = (itineraries || [])
    .map((it) =>
      (it.segments || [])
        .map((seg) => {
          const carrier = String(seg.carrierCode || '').trim().toUpperCase();
          const number = normalizeFlightNumber(seg.number);
          const depIata = String(seg.departure?.iataCode || seg.origin || '').trim().toUpperCase();
          const arrIata = String(seg.arrival?.iataCode || seg.destination || '').trim().toUpperCase();
          const depMinute = normalizeLocalDepartureMinute(seg.departure?.at || seg.departureAt);
          return `${carrier}_${number}_${depIata}_${arrIata}_${depMinute}`;
        })
        .join('|')
    )
    .join('::');

  return crypto.createHash('sha256').update(segmentsKey).digest('hex').slice(0, 16);
}

/**
 * Формирование корректной партнёрской ссылки на поиск маршрута Aviasales
 * (формат пути: /search/ORIGIN + DDMM + DEST + [RET_DDMM] + PAX)
 */
export function buildPartnerFallbackUrl(itineraries, adults = 1) {
  const outbound = itineraries?.[0];
  if (!outbound?.segments?.length) {
    return 'https://www.aviasales.ru/';
  }

  const firstSeg = outbound.segments[0];
  const lastSeg = outbound.segments[outbound.segments.length - 1];

  // Из YYYY-MM-DD получаем DDMM
  const outDate = String(firstSeg.departureAt || '').slice(0, 10);
  const outDdMm = `${outDate.slice(8, 10)}${outDate.slice(5, 7)}`;

  let searchSlug = `${firstSeg.origin}${outDdMm}${lastSeg.destination}`;

  if (itineraries[1]?.segments?.length > 0) {
    const retDate = String(itineraries[1].segments[0].departureAt || '').slice(0, 10);
    const retDdMm = `${retDate.slice(8, 10)}${retDate.slice(5, 7)}`;
    searchSlug += retDdMm;
  }

  searchSlug += String(Math.max(1, Number(adults) || 1));

  const url = new URL(`https://www.aviasales.ru/search/${searchSlug}`);
  const marker = (process.env.TRAVELPAYOUTS_MARKER || '').trim();
  const trs = (process.env.TRAVELPAYOUTS_TRS || '').trim();

  if (marker) {
    url.searchParams.set('marker', marker);
  }
  if (trs) {
    url.searchParams.set('trs', trs);
  }

  return url.toString();
}

/**
 * Приведение сырого оффера Amadeus к единой схеме метапоисковика
 */
function normalizeOffer(offer, dictionaries = {}, adults = 1) {
  const flightHash = buildFlightHash(offer.itineraries);
  const priceTotal = parseFloat(offer.price?.grandTotal || offer.price?.total || '0');
  const currency = String(offer.price?.currency || 'EUR').toUpperCase();

  const fareDetails = offer.travelerPricings?.[0]?.fareDetailsBySegment?.[0];
  const checkedBags = fareDetails?.includedCheckedBags?.quantity || 0;

  const itineraries = (offer.itineraries || []).map((it) => ({
    duration: it.duration,
    stops: Math.max((it.segments?.length || 1) - 1, 0),
    segments: (it.segments || []).map((seg) => ({
      carrierCode: seg.carrierCode,
      carrierName: dictionaries.carriers?.[seg.carrierCode] || seg.carrierCode,
      flightNumber: `${seg.carrierCode}-${normalizeFlightNumber(seg.number)}`,
      origin: seg.departure.iataCode,
      destination: seg.arrival.iataCode,
      departureAt: seg.departure.at,
      arrivalAt: seg.arrival.at,
      duration: seg.duration,
    })),
  }));

  return {
    flightHash,
    itineraries,
    offer: {
      offerId: `amadeus_${offer.id}`,
      source: 'amadeus',
      bookingPartner: 'aviasales',
      isReferencePrice: true,
      priceOriginal: priceTotal,
      currency,
      baggageIncluded: checkedBags > 0,
      checkedBagsCount: checkedBags,
      paymentRegion: 'GLOBAL',
      affiliateUrl: buildPartnerFallbackUrl(itineraries, adults),
    },
  };
}

/**
 * Mock-данные для CI/CD-тестов и локальной отладки без траты квот API
 */
function getMockOffers({ origin, destination, departureDate, returnDate = null, adults = 1 }) {
  const o = String(origin).toUpperCase();
  const d = String(destination).toUpperCase();
  const carriers = {
    TK: 'TURKISH AIRLINES',
    PC: 'PEGASUS AIRLINES',
    SU: 'AEROFLOT',
  };

  const buildReturnLeg = (carrierCode, number) => {
    if (!returnDate) return [];
    return [
      {
        duration: 'PT3H50M',
        segments: [
          {
            carrierCode,
            number,
            departure: { iataCode: d, at: `${returnDate}T16:10:00` },
            arrival: { iataCode: o, at: `${returnDate}T20:00:00` },
            duration: 'PT3H50M',
          },
        ],
      },
    ];
  };

  const mockRawOffers = [
    {
      id: 'mock-1',
      itineraries: [
        {
          duration: 'PT3H45M',
          segments: [
            {
              carrierCode: 'TK',
              number: '414',
              departure: { iataCode: o, at: `${departureDate}T10:15:00` },
              arrival: { iataCode: d, at: `${departureDate}T14:00:00` },
              duration: 'PT3H45M',
            },
          ],
        },
        ...buildReturnLeg('TK', '415'),
      ],
      price: { currency: 'EUR', grandTotal: '245.50' },
      travelerPricings: [{ fareDetailsBySegment: [{ includedCheckedBags: { quantity: 1 } }] }],
    },
    {
      id: 'mock-2',
      itineraries: [
        {
          duration: 'PT6H20M',
          segments: [
            {
              carrierCode: 'PC',
              number: '387',
              departure: { iataCode: o, at: `${departureDate}T06:30:00` },
              arrival: { iataCode: 'SAW', at: `${departureDate}T10:10:00` },
              duration: 'PT3H40M',
            },
            {
              carrierCode: 'PC',
              number: '1182',
              departure: { iataCode: 'SAW', at: `${departureDate}T11:30:00` },
              arrival: { iataCode: d, at: `${departureDate}T12:50:00` },
              duration: 'PT1H20M',
            },
          ],
        },
        ...buildReturnLeg('PC', '388'),
      ],
      price: { currency: 'EUR', grandTotal: '179.00' },
      travelerPricings: [{ fareDetailsBySegment: [{ includedCheckedBags: { quantity: 0 } }] }],
    },
    {
      id: 'mock-3',
      itineraries: [
        {
          duration: 'PT3H20M',
          segments: [
            {
              carrierCode: 'SU',
              number: '2130',
              departure: { iataCode: o, at: `${departureDate}T13:00:00` },
              arrival: { iataCode: d, at: `${departureDate}T16:20:00` },
              duration: 'PT3H20M',
            },
          ],
        },
        ...buildReturnLeg('SU', '2131'),
      ],
      price: { currency: 'EUR', grandTotal: '310.00' },
      travelerPricings: [{ fareDetailsBySegment: [{ includedCheckedBags: { quantity: 1 } }] }],
    },
  ];

  return mockRawOffers.map((raw) => normalizeOffer(raw, { carriers }, adults));
}

/**
 * Основной метод поиска рейсов
 */
export async function searchAmadeusFlights({
  origin,
  destination,
  departureDate,
  returnDate = null,
  adults = 1,
  travelClass = 'ECONOMY',
  currencyCode = 'EUR',
  max = 20,
}) {
  const envMode = getEnvMode();
  if (envMode === 'mock') {
    return getMockOffers({ origin, destination, departureDate, returnDate, adults });
  }

  const token = await getAccessToken(envMode);
  const baseUrl = getBaseUrl(envMode);

  const query = new URLSearchParams({
    originLocationCode: origin.toUpperCase(),
    destinationLocationCode: destination.toUpperCase(),
    departureDate,
    adults: String(adults),
    travelClass,
    currencyCode,
    max: String(max),
  });

  if (returnDate) {
    query.set('returnDate', returnDate);
  }

  const response = await fetch(`${baseUrl}/v2/shopping/flight-offers?${query.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.amadeus+json',
    },
    signal: AbortSignal.timeout(7000),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Amadeus Search error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const payload = await response.json();
  const offers = payload.data || [];
  const dictionaries = payload.dictionaries || {};

  return offers.map((offer) => normalizeOffer(offer, dictionaries, adults));
}
