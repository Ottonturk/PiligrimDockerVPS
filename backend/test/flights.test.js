import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { buildFlightHash, minutesToIsoDuration } from '../src/utils/flightHash.js';
import { signTelegramInitData, verifyTelegramInitData } from '../src/utils/telegramAuth.js';
import {
  SHARD_GLOBAL,
  SHARD_RU,
  getRequestResidencyHint,
  normalizeShard,
  resolveInitialShard,
  selectShardPool,
} from '../src/db/dbRouter.js';
import { isStrictRuLocalizationEnabled } from '../src/db/pool.js';
import { sanitizeLogFields } from '../src/utils/logger.js';
import { buildPartnerFallbackUrl } from '../src/adapters/amadeusAdapter.js';
import {
  buildYandexAffiliateUrl,
  isYandexTravelMockMode,
  normalizeYandexOffer,
} from '../src/adapters/yandexTravelAdapter.js';
import {
  buildAviasalesAffiliateUrl,
  buildLiveSearchFallback,
  estimateArrivalIso,
  getHubAirportPairs,
  isTravelpayoutsMockMode,
  mergeOneWayTravelpayoutsSources,
} from '../src/adapters/travelpayoutsAdapter.js';
import { convertToBaseRub, parseCbrXmlRates } from '../src/services/currencyService.js';
import { parseIsoDurationToMinutes, rankFlights } from '../src/services/rankingService.js';
import {
  convertEnToRuLayout,
  mergeRemoteReferenceData,
  searchLocations,
} from '../src/services/locationsService.js';
import { aggregateFlightSearch, getEnabledProviderKeys } from '../src/services/searchAggregator.js';
import {
  buildKupibiletSearchUrl,
  buildTripComSearchUrl,
  getConfiguredComparisonPartners,
} from '../src/services/partnerComparisons.js';

test('parseIsoDurationToMinutes and minutesToIsoDuration round-trip cleanly', () => {
  assert.equal(parseIsoDurationToMinutes('PT3H45M'), 225);
  assert.equal(parseIsoDurationToMinutes('PT50M'), 50);
  assert.equal(parseIsoDurationToMinutes('P1DT2H15M'), 1440 + 135);
  assert.equal(parseIsoDurationToMinutes('invalid'), 9999);

  assert.equal(minutesToIsoDuration(225), 'PT3H45M');
  assert.equal(minutesToIsoDuration(1575), 'P1DT2H15M');
});

test('buildFlightHash normalizes leading zeros and timezone suffixes across providers', () => {
  const amadeusItin = [
    {
      segments: [
        {
          carrierCode: 'tk',
          number: '0414',
          departure: { iataCode: 'mow', at: '2026-06-15T10:15:00' },
          arrival: { iataCode: 'ist', at: '2026-06-15T14:00:00' },
        },
      ],
    },
  ];
  const tpItin = [
    {
      segments: [
        {
          carrierCode: 'TK',
          number: '414',
          departure: { iataCode: 'MOW', at: '2026-06-15T10:15:00+03:00' },
          arrival: { iataCode: 'IST', at: '2026-06-15T14:00:00+03:00' },
        },
      ],
    },
  ];

  assert.equal(buildFlightHash(amadeusItin), buildFlightHash(tpItin));
});

test('affiliate URL builders preserve params, support tp.media/r with trs, and preserve TZ on arrival', () => {
  process.env.TRAVELPAYOUTS_MARKER = '123456';
  delete process.env.TRAVELPAYOUTS_TRS;

  const directUrl = buildAviasalesAffiliateUrl('/search/MOW1506IST1?t=SU123');
  assert.equal(directUrl, 'https://www.aviasales.ru/search/MOW1506IST1?t=SU123&marker=123456');

  // Когда указан TRS проекта, оборачиваем через официальный роутер tp.media/r
  process.env.TRAVELPAYOUTS_TRS = '98765';
  const tpRouterUrl = buildAviasalesAffiliateUrl('/search/MOW1506IST1?t=SU123');
  const parsedTp = new URL(tpRouterUrl);
  assert.equal(parsedTp.hostname, 'tp.media');
  assert.equal(parsedTp.pathname, '/r');
  assert.equal(parsedTp.searchParams.get('marker'), '123456');
  assert.equal(parsedTp.searchParams.get('trs'), '98765');
  assert.equal(parsedTp.searchParams.get('p'), '4114');
  assert.equal(parsedTp.searchParams.get('u'), 'https://www.aviasales.ru/search/MOW1506IST1?t=SU123');

  // Заглушки вроде your_tp_token в режиме auto должны безопасно оставаться в mock-режиме
  process.env.TRAVELPAYOUTS_ENV = 'auto';
  process.env.TRAVELPAYOUTS_TOKEN = 'your_tp_token';
  assert.equal(isTravelpayoutsMockMode(), true);

  // Расчёт времени прилёта сохраняет смещение часового пояса (+03:00)
  assert.equal(estimateArrivalIso('2026-07-15T13:00:00+03:00', 200), '2026-07-15T16:20:00+03:00');

  const roundTripUrl = buildPartnerFallbackUrl(
    [
      { segments: [{ origin: 'MOW', destination: 'IST', departureAt: '2026-06-15T10:15:00' }] },
      { segments: [{ origin: 'IST', destination: 'MOW', departureAt: '2026-06-22T18:00:00' }] },
    ],
    1
  );
  assert.equal(roundTripUrl, 'https://www.aviasales.ru/search/MOW1506IST22061?marker=123456&trs=98765');
  delete process.env.TRAVELPAYOUTS_TRS;
});

test('parseCbrXmlRates parses CBR daily XML with nominals and Russian commas', () => {
  const sampleXml = `
    <ValCurs Date="18.12.2026" name="Foreign Currency Market">
      <Valute ID="R01235">
        <CharCode>USD</CharCode>
        <Nominal>1</Nominal>
        <Value>91,4500</Value>
      </Valute>
      <Valute ID="R01239">
        <CharCode>EUR</CharCode>
        <Nominal>1</Nominal>
        <Value>99,8000</Value>
      </Valute>
      <Valute ID="R01335">
        <CharCode>KZT</CharCode>
        <Nominal>100</Nominal>
        <Value>18,7500</Value>
      </Valute>
    </ValCurs>
  `;
  const rates = parseCbrXmlRates(sampleXml);
  assert.equal(rates.RUB, 1);
  assert.equal(rates.USD, 91.45);
  assert.equal(rates.EUR, 99.8);
  assert.equal(rates.KZT, 0.1875);
});

test('rankFlights sorts multi-currency offers accurately using base RUB conversion', () => {
  const fxRates = { RUB: 1, EUR: 100 };
  assert.equal(convertToBaseRub(245.5, 'EUR', fxRates), 24550);

  const flights = [
    {
      flightHash: 'eur-flight',
      itineraries: [{ duration: 'PT3H45M', stops: 0, segments: [] }],
      offers: [
        {
          offerId: 'amadeus_1',
          source: 'amadeus',
          priceOriginal: 245,
          currency: 'EUR',
          baggageIncluded: true,
          paymentRegion: 'GLOBAL',
        },
      ],
    },
    {
      flightHash: 'rub-flight',
      itineraries: [{ duration: 'PT3H50M', stops: 0, segments: [] }],
      offers: [
        {
          offerId: 'aviasales_1',
          source: 'aviasales',
          priceOriginal: 18500,
          currency: 'RUB',
          baggageIncluded: false,
          paymentRegion: 'RU',
        },
      ],
    },
  ];

  const sortedByPrice = rankFlights(flights, { sortBy: 'price_asc', fxRates });
  assert.equal(sortedByPrice[0].flightHash, 'rub-flight');
  assert.equal(sortedByPrice[0].bestPriceRub, 18500);
  assert.equal(sortedByPrice[1].flightHash, 'eur-flight');
  assert.equal(sortedByPrice[1].bestPriceRub, 24500);
});

test('provider priority & cross-provider deduplication (Aviasales default, Amadeus opt-in)', async () => {
  process.env.TRAVELPAYOUTS_ENV = 'mock';
  process.env.AMADEUS_ENV = 'mock';
  process.env.ENABLE_AMADEUS = 'false';

  assert.deepEqual(getEnabledProviderKeys(), ['aviasales']);

  // При ENABLE_AMADEUS=false принудительный запрос только amadeus не проходит (защита квот)
  const blockedAmadeus = await aggregateFlightSearch({
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2026-08-10',
    providers: ['amadeus'],
  });
  assert.equal(blockedAmadeus.length, 0);

  // По умолчанию работает только aviasales (paymentRegion: 'RU')
  const ruOnlyResults = await aggregateFlightSearch({
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2026-08-10',
  });
  assert.equal(ruOnlyResults.length, 3);
  assert.ok(ruOnlyResults.every((f) => f.offers.every((o) => o.source === 'aviasales')));

  // При ENABLE_AMADEUS=true оба провайдера работают и склеивают SU-2130 в одну карточку с 2 офферами
  process.env.ENABLE_AMADEUS = 'true';
  assert.deepEqual(getEnabledProviderKeys(), ['aviasales', 'amadeus']);

  const mergedResults = await aggregateFlightSearch({
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2026-08-11',
  });
  // 3 рейса от Aviasales + 3 от Amadeus, из них SU-2130 склеился -> итого 5 уникальных карточек
  assert.equal(mergedResults.length, 5);

  const mergedSuCard = mergedResults.find(
    (card) => card.itineraries[0]?.segments[0]?.flightNumber === 'SU-2130'
  );
  assert.ok(mergedSuCard, 'SU-2130 must be present');
  assert.equal(mergedSuCard.offers.length, 2, 'SU-2130 should contain both Aviasales and Amadeus offers');

  const rankedMerged = rankFlights([mergedSuCard], { fxRates: { RUB: 1, EUR: 100 } });
  // 19400 RUB (Aviasales) дешевле 310 EUR = 31000 RUB (Amadeus)
  assert.equal(rankedMerged[0].offers[0].source, 'aviasales');
  assert.equal(rankedMerged[0].offers[1].source, 'amadeus');

  process.env.ENABLE_AMADEUS = 'false';
});

test('searchLocations finds Russian, English, exact IATA, and wrong keyboard layout queries', async () => {
  const byRu = await searchLocations('моск', 5);
  assert.equal(byRu[0].code, 'MOW');

  const byIata = await searchLocations('ist', 5);
  assert.equal(byIata[0].code, 'IST');

  const byEn = await searchLocations('dubai', 5);
  assert.equal(byEn[0].code, 'DXB');

  // Автоисправление раскладки клавиатуры: "vjcrdf" -> "москва", "cnfv,ek" -> "стамбул"
  assert.equal(convertEnToRuLayout('vjcrdf'), 'москва');
  const byWrongLayout = await searchLocations('vjcrdf', 5);
  assert.equal(byWrongLayout[0].code, 'MOW');

  const byWrongLayoutIst = await searchLocations('cnfv,ek', 5);
  assert.equal(byWrongLayoutIst[0].code, 'IST');
});

test('mergeRemoteReferenceData merges Russian countries, cities, flightable airports, and airlines', () => {
  const merged = mergeRemoteReferenceData({
    countries: [{ code: 'JP', name: 'Япония' }],
    cities: [{ code: 'TYO', name: 'Токио', name_translations: { en: 'Tokyo' }, country_code: 'JP' }],
    airports: [
      {
        code: 'NRT',
        name: 'Нарита',
        name_translations: { en: 'Narita' },
        city_code: 'TYO',
        country_code: 'JP',
        flightable: true,
        iata_type: 'airport',
      },
      {
        code: 'XXX',
        name: 'Закрытый аэродром',
        city_code: 'TYO',
        country_code: 'JP',
        flightable: false,
        iata_type: 'airport',
      },
    ],
    airlines: [{ code: 'JL', name: 'Japan Airlines' }],
  });

  const tokyo = merged.locations.find((l) => l.code === 'TYO');
  assert.ok(tokyo);
  assert.equal(tokyo.nameRu, 'Токио');
  assert.equal(tokyo.countryRu, 'Япония');

  const narita = merged.locations.find((l) => l.code === 'NRT');
  assert.ok(narita);
  assert.equal(narita.cityRu, 'Токио');
  assert.equal(narita.type, 'airport');

  // Нелетабельный аэропорт отфильтрован
  assert.equal(merged.locations.find((l) => l.code === 'XXX'), undefined);
  assert.equal(merged.airlines.JL, 'Japan Airlines');
});

test('mergeOneWayTravelpayoutsSources combines v3 all/direct, v1 cheap (0/1/2 stops), and v2 latest', () => {
  const results = mergeOneWayTravelpayoutsSources({
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2026-07-15',
    currency: 'RUB',
    v3All: [
      {
        origin: 'MOW',
        destination: 'IST',
        price: 12900,
        airline: 'PC',
        flight_number: '387',
        departure_at: '2026-07-15T06:30:00+03:00',
        transfers: 1,
        duration_to: 360,
        link: '/search/MOW1507IST1?t=PC',
      },
    ],
    v3Direct: [
      {
        origin: 'MOW',
        destination: 'IST',
        price: 16500,
        airline: 'SU',
        flight_number: '2130',
        departure_at: '2026-07-15T13:00:00+03:00',
        transfers: 0,
        duration_to: 210,
        link: '/search/MOW1507IST1?t=SU',
      },
    ],
    v1CheapMap: {
      IST: {
        0: {
          price: 16500, // дубль SU-2130 — должен схлопнуться
          airline: 'SU',
          flight_number: '2130',
          departure_at: '2026-07-15T13:00:00+03:00',
        },
        1: {
          price: 14100,
          airline: 'S7',
          flight_number: '3741',
          departure_at: '2026-07-15T08:15:00+03:00',
        },
        2: {
          price: 11800,
          airline: 'DP',
          flight_number: '883',
          departure_at: '2026-07-15T05:00:00+03:00',
        },
      },
    },
    v2Latest: [
      {
        depart_date: '2026-07-15',
        value: 15200,
        number_of_changes: 0,
        duration: 225,
        airline: 'TK',
        flight_number: '414',
      },
      {
        depart_date: '2026-07-16', // другая дата — должна быть отфильтрована
        value: 9999,
        number_of_changes: 0,
        duration: 210,
      },
    ],
  });

  // Итого 5 уникальных рейсов (вместо 1) и отсортированы по цене
  assert.equal(results.length, 5);
  const prices = results.map((r) => r.offer.priceOriginal);
  assert.deepEqual(prices, [11800, 12900, 14100, 15200, 16500]);
});

test('getHubAirportPairs expands multi-airport cities and buildLiveSearchFallback supports White Label', () => {
  const mowAerPairs = getHubAirportPairs('MOW', 'AER', 6);
  assert.deepEqual(
    mowAerPairs.map((p) => `${p.origin}-${p.destination}`),
    ['SVO-AER', 'VKO-AER', 'DME-AER']
  );

  const mowIstPairs = getHubAirportPairs('MOW', 'IST', 6);
  assert.equal(mowIstPairs.length, 6);
  assert.ok(mowIstPairs.some((p) => p.origin === 'VKO' && p.destination === 'SAW'));

  // Одиночные аэропорты не плодят лишние запросы
  assert.deepEqual(getHubAirportPairs('LED', 'AER', 6), []);

  // White Label режим
  process.env.TRAVELPAYOUTS_WHITELABEL_HOST = 'tickets.piligrim.io';
  process.env.TRAVELPAYOUTS_MARKER = '123456';
  const wl = buildLiveSearchFallback({
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2026-07-15',
    adults: 1,
  });
  assert.equal(wl.isWhiteLabel, true);
  assert.equal(wl.label, 'tickets.piligrim.io');
  assert.equal(wl.url, 'https://tickets.piligrim.io/flights/MOW1507IST1?marker=123456');

  // Без White Label — стандартный партнёрский Aviasales
  delete process.env.TRAVELPAYOUTS_WHITELABEL_HOST;
  delete process.env.TRAVELPAYOUTS_TRS;
  const standard = buildLiveSearchFallback({
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2026-07-15',
    adults: 1,
  });
  assert.equal(standard.isWhiteLabel, false);
  assert.equal(standard.label, 'Aviasales');
  assert.equal(standard.url, 'https://www.aviasales.ru/search/MOW1507IST1?marker=123456');
});

async function waitForHealth(baseUrl, proc, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      throw new Error(`Server exited early with code ${proc.exitCode}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Server did not become healthy in time');
}

test('verifyTelegramInitData validates HMAC-SHA256 signature, expiry, and rejects tampered payloads', () => {
  const token = '123456:test_bot_token_hmac';
  const nowSec = Math.floor(Date.now() / 1000);
  const validInitData = signTelegramInitData(
    { id: 777001, username: 'piligrim_tester', first_name: 'Tim' },
    token,
    nowSec - 60
  );

  const ok = verifyTelegramInitData(validInitData, token, { nowSec });
  assert.equal(ok.ok, true);
  assert.equal(ok.telegramId, 777001);
  assert.equal(ok.user.username, 'piligrim_tester');

  // Подделка user.id после подписания должна проваливать проверку
  const tampered = validInitData.replace('777001', '777002');
  const badSig = verifyTelegramInitData(tampered, token, { nowSec });
  assert.equal(badSig.ok, false);
  assert.equal(badSig.reason, 'invalid_signature');

  // Чужой токен бота
  const wrongToken = verifyTelegramInitData(validInitData, '999999:wrong_token', { nowSec });
  assert.equal(wrongToken.ok, false);
  assert.equal(wrongToken.reason, 'invalid_signature');

  // Просроченный auth_date (> 24 часов)
  const expiredInitData = signTelegramInitData({ id: 777001 }, token, nowSec - 90000);
  const expired = verifyTelegramInitData(expiredInitData, token, { nowSec });
  assert.equal(expired.ok, false);
  assert.equal(expired.reason, 'init_data_expired');
});

test('dbRouter resolves RU vs GLOBAL residency shards deterministically without desync', () => {
  assert.equal(normalizeShard('ru'), SHARD_RU);
  assert.equal(normalizeShard('GLOBAL'), SHARD_GLOBAL);
  assert.equal(normalizeShard('other'), null);

  // Явный флаг резидентства имеет высший приоритет
  assert.equal(resolveInitialShard({ explicitResidency: 'RU', language: 'en' }), SHARD_RU);
  assert.equal(resolveInitialShard({ explicitResidency: 'GLOBAL', language: 'ru' }), SHARD_GLOBAL);

  // По языку: en* -> GLOBAL (США), ru* -> RU (Москва)
  assert.equal(resolveInitialShard({ language: 'en-GB' }), SHARD_GLOBAL);
  assert.equal(resolveInitialShard({ language: 'en' }), SHARD_GLOBAL);
  assert.equal(resolveInitialShard({ language: 'ru' }), SHARD_RU);

  // По региону оплаты / Edge-узлу
  assert.equal(resolveInitialShard({ paymentRegion: 'GLOBAL' }), SHARD_GLOBAL);
  assert.equal(resolveInitialShard({ edgeRegion: 'RU' }), SHARD_RU);
  assert.equal(resolveInitialShard({}), SHARD_RU);

  // Парсинг HTTP-заголовков запроса
  const mockReq = {
    header(name) {
      const map = {
        'X-User-Residency': '',
        'Accept-Language': 'en-GB,en;q=0.9',
        'X-Edge-Node': 'msk-reg-1',
      };
      return map[name] || '';
    },
  };
  const hint = getRequestResidencyHint(mockReq);
  assert.equal(hint.language, 'en');
  assert.equal(hint.edgeRegion, SHARD_RU);
  assert.equal(resolveInitialShard(hint), SHARD_GLOBAL);

  // Строгий режим 152-ФЗ (STRICT_RU_LOCALIZATION): RU-шард НИКОГДА не откатывается на US-БД при аварии
  const fakeGlobal = { name: 'us-global' };
  const fakeRu = { name: 'msk-ru' };
  assert.equal(isStrictRuLocalizationEnabled({}), true);
  assert.equal(isStrictRuLocalizationEnabled({ STRICT_RU_LOCALIZATION: 'false' }), false);

  // Оба шарда живы
  assert.equal(selectShardPool(SHARD_RU, { globalDb: fakeGlobal, ruDb: fakeRu, ruAvailable: true, strictRu: true }), fakeRu);
  assert.equal(selectShardPool(SHARD_GLOBAL, { globalDb: fakeGlobal, ruDb: fakeRu, ruAvailable: true, strictRu: true }), fakeGlobal);

  // RU-шард упал при strictRu=true -> возвращает null (никакой записи RU-ПД в США!), GLOBAL продолжает работать
  assert.equal(selectShardPool(SHARD_RU, { globalDb: fakeGlobal, ruDb: fakeRu, ruAvailable: false, strictRu: true }), null);
  assert.equal(selectShardPool(SHARD_GLOBAL, { globalDb: fakeGlobal, ruDb: fakeRu, ruAvailable: false, strictRu: true }), fakeGlobal);

  // При явном strictRu=false разрешается fallback на globalDb
  assert.equal(selectShardPool(SHARD_RU, { globalDb: fakeGlobal, ruDb: fakeRu, ruAvailable: false, strictRu: false }), fakeGlobal);

  // Логгер автоматически маскирует секреты и ПД (152-ФЗ)
  const sanitized = sanitizeLogFields({
    origin: 'MOW',
    destination: 'TYO',
    token: 'secret_abc',
    botToken: '123:xyz',
    username: 'ivan_petrov',
    initData: 'auth_date=1&hash=abc',
  });
  assert.equal(sanitized.origin, 'MOW');
  assert.equal(sanitized.token, '[REDACTED]');
  assert.equal(sanitized.botToken, '[REDACTED]');
  assert.equal(sanitized.username, '[REDACTED]');
  assert.equal(sanitized.initData, '[REDACTED]');
});

test('partnerComparisons builds Kupibilet (cpa.kupibilet.ru) and Trip.com (Travelpayouts) links safely when enabled', () => {
  // По умолчанию выключены — ничего не возвращается и старая выдача не меняется
  assert.deepEqual(
    getConfiguredComparisonPartners(
      { origin: 'MOW', destination: 'IST', departureDate: '2027-07-15', adults: 1 },
      {}
    ),
    []
  );

  // Если флаг включён, но креды не заданы — битые/немонетизированные ссылки не отдаются
  assert.deepEqual(
    getConfiguredComparisonPartners(
      { origin: 'MOW', destination: 'IST', departureDate: '2027-07-15', adults: 1 },
      { ENABLE_KUPIBILET: 'true', ENABLE_TRIP_COM: 'true' }
    ),
    []
  );

  // Купибилет через partnerCode (туда и туда-обратно)
  const kbOneWay = buildKupibiletSearchUrl({
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2027-07-15',
    partnerCode: 'piligrim_cpa',
    subId: 'cmp_kb_web_MOW_IST',
  });
  assert.equal(
    kbOneWay,
    'https://www.kupibilet.ru/search/MOW-IST/15072027?partnerCode=piligrim_cpa&subCode=cmp_kb_web_MOW_IST'
  );

  const kbRoundTrip = buildKupibiletSearchUrl({
    origin: 'MOW',
    destination: 'TYO',
    departureDate: '2027-07-15',
    returnDate: '2027-07-25',
    adults: 2,
    partnerCode: 'piligrim_cpa',
  });
  assert.ok(kbRoundTrip.includes('/MOW-TYO/15072027/25072027'));
  assert.ok(kbRoundTrip.includes('adults=2'));

  // Купибилет через кастомный шаблон cpa.kupibilet.ru
  const kbCpa = buildKupibiletSearchUrl({
    origin: 'LED',
    destination: 'AER',
    departureDate: '2027-08-10',
    partnerCode: 'kp999',
    subId: 'test_sub',
    template: 'https://cpa.kupibilet.ru/click?partner={partnerCode}&from={origin}&to={destination}&date={departureDate}&sub={subId}',
  });
  assert.equal(
    kbCpa,
    'https://cpa.kupibilet.ru/click?partner=kp999&from=LED&to=AER&date=2027-08-10&sub=test_sub'
  );

  // Trip.com через Travelpayouts tp.media
  const tripUrl = buildTripComSearchUrl({
    origin: 'MOW',
    destination: 'TYO',
    departureDate: '2027-07-15',
    returnDate: '2027-07-25',
    adults: 1,
    marker: '813511',
    trs: '12345',
    tpProgramId: '4114',
    subId: 'cmp_trip_web_MOW_TYO',
  });
  assert.ok(tripUrl.startsWith('https://tp.media/r?'));
  assert.ok(tripUrl.includes('marker=813511'));
  assert.ok(tripUrl.includes('p=4114'));
  assert.ok(decodeURIComponent(tripUrl).includes('https://www.trip.com/flights/showfarefirst?'));

  // Оба провайдера одновременно при включённых флагах
  const enabledBoth = getConfiguredComparisonPartners(
    { origin: 'MOW', destination: 'TYO', departureDate: '2027-07-15', adults: 1, userSource: 'web' },
    {
      ENABLE_YANDEX_TRAVEL: 'true',
      YANDEX_TRAVEL_CLID: '2748100',
      ENABLE_KUPIBILET: 'true',
      KUPIBILET_PARTNER_CODE: 'piligrim_cpa',
      ENABLE_TRIP_COM: 'true',
      TRIP_COM_TP_P_ID: '4114',
      TRAVELPAYOUTS_MARKER: '813511',
    }
  );
  assert.equal(enabledBoth.length, 3);
  assert.deepEqual(
    enabledBoth.map((p) => p.marketplace),
    ['yandex', 'kupibilet', 'tripcom']
  );
});

test('yandexTravelAdapter builds referral links, deduplicates with Aviasales by flightHash, and ranks multi-provider results', async () => {
  // Режимы: в production без API URL/ключа не отдаёт mock-данные
  assert.equal(isYandexTravelMockMode({ NODE_ENV: 'production', YANDEX_TRAVEL_ENV: 'auto' }), false);
  assert.equal(isYandexTravelMockMode({ NODE_ENV: 'test', YANDEX_TRAVEL_ENV: 'auto' }), true);
  assert.equal(isYandexTravelMockMode({ NODE_ENV: 'production', YANDEX_TRAVEL_ENV: 'mock' }), true);

  // Реферальные ссылки Яндекс Дистрибуции (affiliate_clid, affiliate_vid, erid, ya.cc шаблон)
  const yaDefault = buildYandexAffiliateUrl({
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2027-07-15',
    returnDate: '2027-07-22',
    adults: 2,
    clid: '2748100',
    vid: 'piligrim_web',
    erid: '2VtzqwTEST',
  });
  assert.ok(yaDefault.startsWith('https://travel.yandex.ru/avia/search/?'));
  assert.ok(yaDefault.includes('pointFrom=MOW'));
  assert.ok(yaDefault.includes('pointTo=IST'));
  assert.ok(yaDefault.includes('affiliate_clid=2748100'));
  assert.ok(yaDefault.includes('affiliate_vid=piligrim_web'));
  assert.ok(yaDefault.includes('erid=2VtzqwTEST'));

  const yaTemplate = buildYandexAffiliateUrl({
    origin: 'MOW',
    destination: 'AER',
    departureDate: '2027-08-01',
    clid: '2748100',
    template: 'https://ya.cc/m/TestPartner?from={origin}&to={destination}&date={departureDate}',
  });
  assert.ok(yaTemplate.startsWith('https://ya.cc/m/TestPartner?'));
  assert.ok(yaTemplate.includes('affiliate_clid=2748100'));

  // Нормализация сырого оффера Яндекс Путешествий
  const norm = normalizeYandexOffer(
    {
      id: 'ya-101',
      price: { value: 13500, currency: 'RUB' },
      baggageIncluded: true,
      deepLink: 'https://travel.yandex.ru/avia/flights/SU-2130/',
      itineraries: [
        {
          durationMin: 205,
          stops: 0,
          segments: [
            {
              carrierCode: 'SU',
              carrierName: 'Аэрофлот',
              number: '2130',
              origin: 'MOW',
              destination: 'IST',
              departureAt: '2027-07-15T10:00:00',
              arrivalAt: '2027-07-15T13:25:00',
              durationMin: 205,
            },
          ],
        },
      ],
    },
    { origin: 'MOW', destination: 'IST', departureDate: '2027-07-15' }
  );
  assert.equal(norm.offer.source, 'yandex');
  assert.equal(norm.offer.paymentRegion, 'RU');
  assert.equal(norm.offer.baggageIncluded, true);
  assert.equal(norm.itineraries[0].segments[0].flightNumber, 'SU-2130');
  assert.match(norm.flightHash, /^[a-f0-9]{16}$/);

  // Интеграция в searchAggregator и rankingService (Aviasales + Yandex Travel)
  assert.deepEqual(getEnabledProviderKeys({ ENABLE_YANDEX_TRAVEL: 'false', ENABLE_AMADEUS: 'false' }), ['aviasales']);
  assert.deepEqual(getEnabledProviderKeys({ ENABLE_YANDEX_TRAVEL: 'true', ENABLE_AMADEUS: 'false' }), [
    'aviasales',
    'yandex',
  ]);

  const prevEnableYandex = process.env.ENABLE_YANDEX_TRAVEL;
  const prevYandexEnv = process.env.YANDEX_TRAVEL_ENV;
  const prevTpEnv = process.env.TRAVELPAYOUTS_ENV;
  try {
    process.env.ENABLE_YANDEX_TRAVEL = 'true';
    process.env.YANDEX_TRAVEL_ENV = 'mock';
    process.env.TRAVELPAYOUTS_ENV = 'mock';

    const combined = await aggregateFlightSearch({
      origin: 'MOW',
      destination: 'IST',
      departureDate: '2027-07-15',
      adults: 1,
      bypassCache: true,
    });

    const allSources = new Set(combined.flatMap((f) => f.offers.map((o) => o.source)));
    assert.ok(allSources.has('aviasales'));
    assert.ok(allSources.has('yandex'));

    // Рейс SU-2130 (13:00) присутствует у обоих провайдеров — должен склеиться в одну карточку с 2 офферами
    const mergedSu = combined.find((f) => f.itineraries?.[0]?.segments?.[0]?.flightNumber === 'SU-2130');
    assert.ok(mergedSu, 'SU-2130 should be present');
    assert.equal(mergedSu.offers.length, 2);

    // Ранжирование учитывает офферы Яндекс Путешествий (сортировка по цене и smart_score)
    const rankedByPrice = rankFlights(combined, { sortBy: 'price_asc', fxRates: { RUB: 1, EUR: 100 } });
    for (let i = 1; i < rankedByPrice.length; i += 1) {
      assert.ok(rankedByPrice[i - 1].bestPriceRub <= rankedByPrice[i].bestPriceRub);
    }
    const rankedSu = rankedByPrice.find((f) => f.itineraries?.[0]?.segments?.[0]?.flightNumber === 'SU-2130');
    assert.ok(rankedSu.availableSources.includes('yandex'));
    assert.ok(rankedSu.availableSources.includes('aviasales'));
    // Яндекс (18 900 ₽) дешевле Aviasales (19 400 ₽) — должен стоять первым в склеенной карточке
    assert.equal(rankedSu.offers[0].source, 'yandex');
    assert.ok(rankedSu.offers[0].priceBaseRub <= rankedSu.offers[1].priceBaseRub);

    const rankedSmart = rankFlights(combined, { sortBy: 'smart_score', fxRates: { RUB: 1, EUR: 100 } });
    assert.ok(rankedSmart.some((f) => f.offers[0].source === 'yandex'));
  } finally {
    if (prevEnableYandex === undefined) delete process.env.ENABLE_YANDEX_TRAVEL;
    else process.env.ENABLE_YANDEX_TRAVEL = prevEnableYandex;
    if (prevYandexEnv === undefined) delete process.env.YANDEX_TRAVEL_ENV;
    else process.env.YANDEX_TRAVEL_ENV = prevYandexEnv;
    if (prevTpEnv === undefined) delete process.env.TRAVELPAYOUTS_ENV;
    else process.env.TRAVELPAYOUTS_ENV = prevTpEnv;
  }
});

test('HTTP integration: Aviasales search, SSE, calendar, locations, and /go/:token compliance', async () => {
  const port = 3198;
  const baseUrl = `http://127.0.0.1:${port}`;
  const testBotToken = '123456:test_bot_token_secret';
  const proc = spawn(process.execPath, ['src/index.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      DATABASE_URL: '',
      REDIS_URL: '',
      TELEGRAM_BOT_TOKEN: testBotToken,
      ENABLE_AMADEUS: 'false',
      AMADEUS_ENV: 'mock',
      TRAVELPAYOUTS_ENV: 'mock',
      TRAVELPAYOUTS_MARKER: '999888',
      FX_AUTO_SYNC: 'false',
      DOMAIN_NAME: baseUrl,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForHealth(baseUrl, proc);

    // 1. Health endpoint reports default Russian provider priority
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-robots-tag'), 'noindex, nofollow');
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.dbShards.shardingEnabled, false);
    assert.equal(health.dbShards.strictRuLocalization, true);
    assert.equal(health.dbShards.ruCircuitOpen, false);
    assert.equal(health.service, 'piligrim-flights-backend');
    assert.deepEqual(health.providers, ['aviasales']);
    assert.equal(health.travelpayoutsMode, 'mock');
    assert.ok(health.directory.locationsCount >= 40);
    assert.ok(health.directory.airlinesCount >= 20);

    // 2. Locations autocomplete API
    const locRes = await fetch(`${baseUrl}/api/v1/locations?q=${encodeURIComponent('стамбул')}&limit=5`);
    assert.equal(locRes.status, 200);
    const locData = await locRes.json();
    assert.equal(locData.items[0].code, 'IST');

    // 3. Regular Web search returns Aviasales RU offers sorted by RUB price
    const webSearchRes = await fetch(`${baseUrl}/api/v1/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: 'MOW',
        destination: 'IST',
        departureDate: '2026-07-10',
        sortBy: 'price_asc',
      }),
    });
    assert.equal(webSearchRes.status, 200);
    const webData = await webSearchRes.json();
    assert.deepEqual(webData.activeProviders, ['aviasales']);
    assert.equal(webData.totalItems, 3);
    const pricesRub = webData.items.map((item) => item.bestPriceRub);
    assert.deepEqual(pricesRub, [...pricesRub].sort((a, b) => a - b));

    const firstOffer = webData.items[0].offers[0];
    assert.equal(firstOffer.source, 'aviasales');
    assert.equal(firstOffer.paymentRegion, 'RU');
    assert.equal(firstOffer.affiliateUrl, undefined);
    assert.ok(firstOffer.redirectUrl.startsWith(`${baseUrl}/go/`));
    assert.ok(webData.liveSearchRedirectUrl.startsWith(`${baseUrl}/go/`));
    assert.equal(webData.liveSearchLabel, 'Aviasales');

    // 4. Low-price calendar API (/api/v1/calendar)
    const calRes = await fetch(`${baseUrl}/api/v1/calendar?origin=MOW&destination=IST&month=2026-07`);
    assert.equal(calRes.status, 200);
    const calData = await calRes.json();
    assert.equal(calData.days.length, 31);
    assert.ok(calData.stats.minPrice > 0);
    assert.ok(calData.stats.avgPrice >= calData.stats.minPrice);
    assert.equal(calData.days[0].affiliateUrl, undefined);
    assert.ok(calData.days[0].redirectUrl.startsWith(`${baseUrl}/go/`));

    // Clicking a calendar day goes through /go/:token with cal_web_MOW_IST sub_id
    const calRedirect = await fetch(calData.days[0].redirectUrl, { redirect: 'manual' });
    assert.equal(calRedirect.status, 302);
    assert.equal(calRedirect.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.ok(calRedirect.headers.get('location').includes('marker=999888'));
    assert.ok(calRedirect.headers.get('location').includes('sub_id=cal_web_MOW_IST'));

    // 5. SSE streaming endpoint without custom headers
    const sseRes = await fetch(
      `${baseUrl}/api/v1/search/stream?origin=MOW&destination=IST&departureDate=2026-07-10&directOnly=true`
    );
    assert.equal(sseRes.status, 200);
    assert.ok(sseRes.headers.get('content-type').includes('text/event-stream'));
    const sseText = await sseRes.text();
    assert.ok(sseText.includes('event: partial'));
    assert.ok(sseText.includes('event: done'));

    // 6. Redirect tracker compliance (/go/:token)
    const redirectRes = await fetch(firstOffer.redirectUrl, { redirect: 'manual' });
    assert.equal(redirectRes.status, 302);
    assert.equal(redirectRes.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.ok(redirectRes.headers.get('cache-control').includes('no-store'));
    const location = redirectRes.headers.get('location');
    assert.ok(location.startsWith('https://www.aviasales.ru/search/MOW1007IST1'));
    assert.ok(location.includes('marker=999888'));
    assert.ok(location.includes('sub_id=web_MOW_IST'));

    // 7. Price alerts CRUD with HMAC-SHA256 initData + internal bot auth (/api/v1/alerts)
    const futureDate = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);

    // Анонимный запрос с поддельным X-Telegram-User-Id без подписи initData / внутреннего токена отклоняется (401)
    const spoofedAlertRes = await fetch(`${baseUrl}/api/v1/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-User-Id': '777001',
      },
      body: JSON.stringify({
        origin: 'MOW',
        destination: 'IST',
        departureDate: futureDate,
        targetPriceRub: 20000,
      }),
    });
    assert.equal(spoofedAlertRes.status, 401);

    // Невалидная подпись X-Telegram-Init-Data также отклоняется (401)
    const badInitDataRes = await fetch(`${baseUrl}/api/v1/alerts`, {
      headers: { 'X-Telegram-Init-Data': 'auth_date=1700000000&user=%7B%22id%22%3A777001%7D&hash=0000000000000000000000000000000000000000000000000000000000000000' },
    });
    assert.equal(badInitDataRes.status, 401);

    // Валидная подпись Telegram Mini App initData работает для создания, чтения и удаления
    const validInitData = signTelegramInitData({ id: 777001, username: 'tma_user' }, testBotToken);
    const createAlertRes = await fetch(`${baseUrl}/api/v1/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': validInitData,
      },
      body: JSON.stringify({
        origin: 'MOW',
        destination: 'IST',
        departureDate: futureDate,
        targetPriceRub: 20000,
      }),
    });
    assert.equal(createAlertRes.status, 201);
    const createdAlert = (await createAlertRes.json()).alert;
    assert.equal(createdAlert.origin, 'MOW');

    const listAlertsRes = await fetch(`${baseUrl}/api/v1/alerts`, {
      headers: { 'X-Telegram-Init-Data': validInitData },
    });
    assert.equal(listAlertsRes.status, 200);
    assert.equal((await listAlertsRes.json()).total, 1);

    // Внутренний вызов от бота с X-Internal-Token также видит ту же подписку
    const botListRes = await fetch(`${baseUrl}/api/v1/alerts`, {
      headers: {
        'X-Telegram-User-Id': '777001',
        'X-Internal-Service': 'bot',
        'X-Internal-Token': testBotToken,
      },
    });
    assert.equal(botListRes.status, 200);
    assert.equal((await botListRes.json()).total, 1);

    // Public call to /check without internal header is rejected
    const forbiddenCheck = await fetch(`${baseUrl}/api/v1/alerts/check`, { method: 'POST' });
    assert.equal(forbiddenCheck.status, 403);

    // Authorized internal check triggers notification with /go/:token
    const checkRes = await fetch(`${baseUrl}/api/v1/alerts/check`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Service': 'bot',
        'X-Internal-Token': testBotToken,
      },
      body: JSON.stringify({ limit: 10 }),
    });
    assert.equal(checkRes.status, 200);
    const checkData = await checkRes.json();
    assert.equal(checkData.triggered.length, 1);
    assert.ok(checkData.triggered[0].redirectUrl.startsWith(`${baseUrl}/go/`));

    const delAlertRes = await fetch(`${baseUrl}/api/v1/alerts/${createdAlert.id}`, {
      method: 'DELETE',
      headers: { 'X-Telegram-Init-Data': validInitData },
    });
    assert.equal(delAlertRes.status, 200);

    // Public FX rates endpoint returns RUB + USD/EUR/GBP
    const ratesRes = await fetch(`${baseUrl}/api/v1/rates`);
    assert.equal(ratesRes.status, 200);
    const ratesData = await ratesRes.json();
    assert.equal(ratesData.base, 'RUB');
    assert.equal(ratesData.ratesToRub.RUB, 1);
    assert.ok(ratesData.ratesToRub.USD > 0);
    assert.ok(ratesData.ratesToRub.EUR > 0);
    assert.ok(ratesData.ratesToRub.GBP > 0);

    // Internal bot user language persistence (protected by X-Internal-Token)
    const unauthLangRes = await fetch(`${baseUrl}/api/v1/users/language`, {
      headers: { 'X-Telegram-User-Id': '777001' },
    });
    assert.equal(unauthLangRes.status, 403);

    const setLangRes = await fetch(`${baseUrl}/api/v1/users/language`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-User-Id': '777001',
        'X-Internal-Service': 'bot',
        'X-Internal-Token': testBotToken,
      },
      body: JSON.stringify({ language: 'en', username: 'tma_user' }),
    });
    assert.equal(setLangRes.status, 200);
    assert.equal((await setLangRes.json()).language, 'en');

    const getLangRes = await fetch(`${baseUrl}/api/v1/users/language`, {
      headers: {
        'X-Telegram-User-Id': '777001',
        'X-Internal-Service': 'bot',
        'X-Internal-Token': testBotToken,
      },
    });
    assert.equal(getLangRes.status, 200);
    assert.equal((await getLangRes.json()).language, 'en');

    // 152-FZ consent & self-service erasure (/api/v1/users/consent, DELETE /api/v1/users/me)
    const unauthConsentRes = await fetch(`${baseUrl}/api/v1/users/consent`);
    assert.equal(unauthConsentRes.status, 401);

    const initialConsentRes = await fetch(`${baseUrl}/api/v1/users/consent`, {
      headers: { 'X-Telegram-Init-Data': validInitData },
    });
    assert.equal(initialConsentRes.status, 200);
    assert.equal((await initialConsentRes.json()).consented, false);

    const recordConsentRes = await fetch(`${baseUrl}/api/v1/users/consent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': validInitData,
      },
      body: JSON.stringify({ language: 'ru' }),
    });
    assert.equal(recordConsentRes.status, 200);
    const recorded = await recordConsentRes.json();
    assert.equal(recorded.consented, true);
    assert.ok(recorded.consentAcceptedAt);

    // Create a fresh alert after consent, then erase all user personal data via DELETE /api/v1/users/me
    const reCreateAlertRes = await fetch(`${baseUrl}/api/v1/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': validInitData,
      },
      body: JSON.stringify({
        origin: 'MOW',
        destination: 'TYO',
        departureDate: futureDate,
        targetPriceRub: 45000,
        consentAccepted: true,
      }),
    });
    assert.equal(reCreateAlertRes.status, 201);

    const unauthDeleteRes = await fetch(`${baseUrl}/api/v1/users/me`, { method: 'DELETE' });
    assert.equal(unauthDeleteRes.status, 401);

    const eraseRes = await fetch(`${baseUrl}/api/v1/users/me`, {
      method: 'DELETE',
      headers: { 'X-Telegram-Init-Data': validInitData },
    });
    assert.equal(eraseRes.status, 200);
    const eraseData = await eraseRes.json();
    assert.equal(eraseData.deleted, true);
    assert.ok(eraseData.alertsDeleted >= 1);

    const afterEraseConsentRes = await fetch(`${baseUrl}/api/v1/users/consent`, {
      headers: { 'X-Telegram-Init-Data': validInitData },
    });
    assert.equal(afterEraseConsentRes.status, 200);
    assert.equal((await afterEraseConsentRes.json()).consented, false);

    const afterEraseAlertsRes = await fetch(`${baseUrl}/api/v1/alerts`, {
      headers: { 'X-Telegram-Init-Data': validInitData },
    });
    assert.equal(afterEraseAlertsRes.status, 200);
    assert.equal((await afterEraseAlertsRes.json()).total, 0);
  } finally {
    proc.kill('SIGTERM');
  }
});

test('HTTP integration: partner comparisons (Kupibilet + Trip.com) work over POST, SSE, and /go/:token when enabled', async () => {
  const port = 3199;
  const baseUrl = `http://127.0.0.1:${port}`;
  const proc = spawn(process.execPath, ['src/index.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      DATABASE_URL: '',
      REDIS_URL: '',
      ENABLE_AMADEUS: 'false',
      ENABLE_YANDEX_TRAVEL: 'true',
      YANDEX_TRAVEL_ENV: 'mock',
      YANDEX_TRAVEL_CLID: '2748100',
      YANDEX_TRAVEL_VID: 'piligrim_test',
      TRAVELPAYOUTS_ENV: 'mock',
      TRAVELPAYOUTS_MARKER: '813511',
      ENABLE_KUPIBILET: 'true',
      KUPIBILET_PARTNER_CODE: 'piligrim_cpa',
      ENABLE_TRIP_COM: 'true',
      TRIP_COM_TP_P_ID: '4114',
      FX_AUTO_SYNC: 'false',
      DOMAIN_NAME: baseUrl,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForHealth(baseUrl, proc);

    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthData = await healthRes.json();
    assert.deepEqual(healthData.providers, ['aviasales', 'yandex']);

    // 1. POST /api/v1/search отдаёт ранжированную выдачу Aviasales + Яндекс Путешествия и 3 партнёра сравнения с /go/:token
    const searchRes = await fetch(`${baseUrl}/api/v1/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: 'MOW',
        destination: 'TYO',
        departureDate: '2027-07-15',
        adults: 1,
      }),
    });
    assert.equal(searchRes.status, 200);
    const data = await searchRes.json();
    assert.deepEqual(data.activeProviders, ['aviasales', 'yandex']);
    assert.ok(data.items.length > 0);
    const yandexOffer = data.items.flatMap((f) => f.offers).find((o) => o.source === 'yandex');
    assert.ok(yandexOffer?.redirectUrl?.startsWith(`${baseUrl}/go/`));
    const mergedFlight = data.items.find((f) => f.offers.length >= 2);
    assert.ok(mergedFlight, 'Expected at least one flight card merged across Aviasales + Yandex Travel');

    assert.ok(data.liveSearchRedirectUrl.startsWith(`${baseUrl}/go/`));
    assert.equal(data.partnerComparisons.length, 3);

    const yaCmp = data.partnerComparisons.find((p) => p.marketplace === 'yandex');
    const kb = data.partnerComparisons.find((p) => p.marketplace === 'kupibilet');
    const trip = data.partnerComparisons.find((p) => p.marketplace === 'tripcom');
    assert.ok(yaCmp?.redirectUrl?.startsWith(`${baseUrl}/go/`));
    assert.ok(kb?.redirectUrl?.startsWith(`${baseUrl}/go/`));
    assert.ok(trip?.redirectUrl?.startsWith(`${baseUrl}/go/`));

    // 2. /go/:token блокирует ботов (403) и HEAD (204), а для живых браузеров редиректит 302 с noindex/no-store
    const botBlocked = await fetch(yandexOffer.redirectUrl, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Bytespider; spider-feedback@bytedance.com)' },
    });
    assert.equal(botBlocked.status, 403);

    const headIgnored = await fetch(yandexOffer.redirectUrl, {
      method: 'HEAD',
      redirect: 'manual',
    });
    assert.equal(headIgnored.status, 204);

    const yaOfferRedir = await fetch(yandexOffer.redirectUrl, { redirect: 'manual' });
    assert.equal(yaOfferRedir.status, 302);
    assert.equal(yaOfferRedir.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.ok(yaOfferRedir.headers.get('location').includes('travel.yandex.ru/avia/search/'));
    assert.ok(yaOfferRedir.headers.get('location').includes('affiliate_clid=2748100'));

    const kbRedir = await fetch(kb.redirectUrl, { redirect: 'manual' });
    assert.equal(kbRedir.status, 302);
    assert.equal(kbRedir.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.ok(kbRedir.headers.get('location').startsWith('https://www.kupibilet.ru/search/MOW-TYO/15072027'));

    const tripRedir = await fetch(trip.redirectUrl, { redirect: 'manual' });
    assert.equal(tripRedir.status, 302);
    assert.equal(tripRedir.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.ok(tripRedir.headers.get('location').startsWith('https://tp.media/r?'));

    // 3. SSE /api/v1/search/stream отдаёт partnerComparisons в событии done
    const sseRes = await fetch(
      `${baseUrl}/api/v1/search/stream?origin=MOW&destination=TYO&departureDate=2027-07-15&adults=1`
    );
    assert.equal(sseRes.status, 200);
    const sseText = await sseRes.text();
    const doneMatch = sseText.match(/event: done\ndata: (.+)\n/);
    assert.ok(doneMatch, 'SSE stream must emit done event');
    const donePayload = JSON.parse(doneMatch[1]);
    assert.equal(donePayload.partnerComparisons.length, 3);

    // 4. GET /api/v1/explore — витрина «Куда улететь из моего города» + фильтр maxPrice & direct + 400 валидация
    const exploreRes = await fetch(`${baseUrl}/api/v1/explore?origin=VVO&maxPrice=25000&direct=true&limit=8`);
    assert.equal(exploreRes.status, 200);
    const exploreData = await exploreRes.json();
    assert.equal(exploreData.origin, 'VVO');
    assert.equal(exploreData.originNameRu, 'Владивосток');
    assert.ok(Array.isArray(exploreData.items) && exploreData.items.length > 0);
    assert.ok(exploreData.items.every((item) => item.destination !== 'VVO' && item.price <= 25000 && item.transfers === 0));
    assert.ok(exploreData.items.every((item) => Boolean(item.destinationNameRu && item.destinationNameEn)));

    const badExplore = await fetch(`${baseUrl}/api/v1/explore?origin=INVALID`);
    assert.equal(badExplore.status, 400);
  } finally {
    proc.kill('SIGTERM');
  }
});
