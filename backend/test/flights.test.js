import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { buildFlightHash, buildPartnerFallbackUrl } from '../src/adapters/amadeusAdapter.js';
import { convertToBaseRub } from '../src/services/currencyService.js';
import { parseIsoDurationToMinutes, rankFlights } from '../src/services/rankingService.js';

test('parseIsoDurationToMinutes handles hours, minutes, and multi-day ISO durations', () => {
  assert.equal(parseIsoDurationToMinutes('PT3H45M'), 225);
  assert.equal(parseIsoDurationToMinutes('PT50M'), 50);
  assert.equal(parseIsoDurationToMinutes('P1DT2H15M'), 1440 + 135);
  assert.equal(parseIsoDurationToMinutes('invalid'), 9999);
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

test('buildPartnerFallbackUrl builds valid Aviasales search URL for one-way and round-trip', () => {
  process.env.TRAVELPAYOUTS_MARKER = '123456';
  const oneWayUrl = buildPartnerFallbackUrl(
    [
      {
        segments: [
          { origin: 'MOW', destination: 'IST', departureAt: '2026-06-15T10:15:00' },
        ],
      },
    ],
    2
  );
  assert.equal(oneWayUrl, 'https://www.aviasales.ru/search/MOW1506IST2?marker=123456');

  const roundTripUrl = buildPartnerFallbackUrl(
    [
      { segments: [{ origin: 'MOW', destination: 'IST', departureAt: '2026-06-15T10:15:00' }] },
      { segments: [{ origin: 'IST', destination: 'MOW', departureAt: '2026-06-22T18:00:00' }] },
    ],
    1
  );
  assert.equal(roundTripUrl, 'https://www.aviasales.ru/search/MOW1506IST22061?marker=123456');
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

  const ruOnly = rankFlights(flights, { paymentRegion: 'RU', fxRates });
  assert.equal(ruOnly.length, 1);
  assert.equal(ruOnly[0].flightHash, 'rub-flight');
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

test('HTTP integration: search (Web & Telegram), filters, SSE stream, and /go/:token compliance', async () => {
  const port = 3198;
  const baseUrl = `http://127.0.0.1:${port}`;
  const proc = spawn(process.execPath, ['src/index.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: '',
      REDIS_URL: '',
      AMADEUS_ENV: 'mock',
      TRAVELPAYOUTS_MARKER: '999888',
      DOMAIN_NAME: baseUrl,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForHealth(baseUrl, proc);

    // 1. Health endpoint
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-robots-tag'), 'noindex, nofollow');
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.service, 'piligrim-flights-backend');

    // 2. Validation errors
    const badIata = await fetch(`${baseUrl}/api/v1/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin: 'MO', destination: 'IST', departureDate: '2026-07-10' }),
    });
    assert.equal(badIata.status, 400);

    const badReturn = await fetch(`${baseUrl}/api/v1/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: 'MOW',
        destination: 'IST',
        departureDate: '2026-07-10',
        returnDate: '2026-07-05',
      }),
    });
    assert.equal(badReturn.status, 400);

    // 3. Regular Web search WITHOUT X-Telegram-User-Id header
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
    assert.equal(webData.totalItems, 3);
    const pricesRub = webData.items.map((item) => item.bestPriceRub);
    assert.deepEqual(pricesRub, [...pricesRub].sort((a, b) => a - b));

    // Verify raw affiliateUrl is not leaked and redirectUrl is present
    const firstOffer = webData.items[0].offers[0];
    assert.equal(firstOffer.affiliateUrl, undefined);
    assert.ok(firstOffer.redirectUrl.startsWith(`${baseUrl}/go/`));

    // 4. Filter: directOnly + withBaggage
    const filteredRes = await fetch(`${baseUrl}/api/v1/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-User-Id': '12345' },
      body: JSON.stringify({
        origin: 'MOW',
        destination: 'IST',
        departureDate: '2026-07-10',
        directOnly: true,
        withBaggage: true,
      }),
    });
    assert.equal(filteredRes.status, 200);
    const filteredData = await filteredRes.json();
    assert.equal(filteredData.totalItems, 2);
    assert.ok(filteredData.items.every((f) => f.maxStops === 0));
    assert.ok(filteredData.items.every((f) => f.offers.every((o) => o.baggageIncluded)));

    // 5. SSE streaming endpoint without custom headers (like browser EventSource)
    const sseRes = await fetch(
      `${baseUrl}/api/v1/search/stream?origin=MOW&destination=IST&departureDate=2026-07-10&directOnly=true`
    );
    assert.equal(sseRes.status, 200);
    assert.ok(sseRes.headers.get('content-type').includes('text/event-stream'));
    assert.equal(sseRes.headers.get('x-robots-tag'), 'noindex, nofollow');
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

    // 7. Expired / unknown token returns clean 404
    const notFoundRes = await fetch(`${baseUrl}/go/abcdef123456`, { redirect: 'manual' });
    assert.equal(notFoundRes.status, 404);
    const notFoundBody = await notFoundRes.text();
    assert.ok(!notFoundBody.includes('FindBetterPrice'));
  } finally {
    proc.kill('SIGTERM');
  }
});
