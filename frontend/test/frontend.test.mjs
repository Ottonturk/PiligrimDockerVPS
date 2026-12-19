import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASIA_ROUTES,
  CURATED_ROUTES,
  EXOTIC_ROUTES,
  POPULAR_ROUTES,
  getAllRouteSlugs,
  getRouteBySlug,
} from '../src/lib/routesCatalog.js';
import {
  formatIsoDuration,
  formatMonthTitle,
  formatPrice,
  formatShortDate,
  formatTime,
  getStopsLabel,
  normalizeSiteUrl,
  pluralizeRu,
} from '../src/lib/formatters.js';

test('curated routes catalog has valid unique slugs, exotic & asia sections, and FAQ content', () => {
  const slugs = getAllRouteSlugs();
  assert.equal(POPULAR_ROUTES.length, 15);
  assert.equal(EXOTIC_ROUTES.length, 8);
  assert.equal(ASIA_ROUTES.length, 13);
  assert.equal(slugs.length, 36);
  assert.equal(new Set(slugs).size, slugs.length);

  const mowIst = getRouteBySlug('mow-ist');
  assert.ok(mowIst);
  assert.equal(mowIst.origin, 'MOW');
  assert.equal(mowIst.destination, 'IST');
  assert.ok(mowIst.faq.length >= 3);

  const expectedExotic = ['mow-sez', 'mow-mle', 'mow-dar', 'mow-add', 'mow-jnb', 'mow-tnr', 'mow-sll', 'mow-sct'];
  for (const slug of expectedExotic) {
    const r = getRouteBySlug(slug);
    assert.ok(r, `Missing exotic route: ${slug}`);
    assert.equal(r.category, 'exotic');
    assert.ok(r.faq.length >= 3);
  }

  const expectedAsia = [
    'mow-tyo', 'mow-pek', 'mow-dps', 'mow-mnl', 'mow-kul', 'mow-bkk', 'mow-fnj', 'mow-sel',
    'mow-sgn', 'mow-pnh', 'mow-vte', 'mow-rgn', 'mow-sin',
  ];
  for (const slug of expectedAsia) {
    const r = getRouteBySlug(slug);
    assert.ok(r, `Missing asia route: ${slug}`);
    assert.equal(r.category, 'asia');
    assert.ok(r.faq.length >= 3);
  }

  // Неизвестный маршрут возвращает null (страница отдаёт 404 — защита от дорвея)
  assert.equal(getRouteBySlug('aaa-zzz'), null);

  for (const route of CURATED_ROUTES) {
    assert.match(route.origin, /^[A-Z]{3}$/);
    assert.match(route.destination, /^[A-Z]{3}$/);
    assert.ok(route.originAirports.length > 0);
    assert.ok(route.destinationAirports.length > 0);
  }
});

test('formatters render Russian prices, durations, dates, and stops cleanly', () => {
  assert.ok(formatPrice(14200, 'RUB').includes('₽'));
  assert.ok(formatPrice(245, 'EUR').includes('€'));
  assert.equal(formatIsoDuration('PT3H45M'), '3 ч 45 мин');
  assert.equal(formatIsoDuration('P1DT2H0M'), '26 ч');
  assert.equal(formatTime('2026-07-15T10:15:00+03:00'), '10:15');
  assert.equal(formatShortDate('2026-07-15'), '15 июл');
  assert.equal(formatMonthTitle('2026-07'), 'Июль 2026');
  assert.equal(getStopsLabel(0), 'Прямой');
  assert.equal(getStopsLabel(1), '1 пересадка');
  assert.equal(normalizeSiteUrl(''), 'https://piligrim.io');
  assert.equal(normalizeSiteUrl('piligrim.io/'), 'https://piligrim.io');
  assert.equal(normalizeSiteUrl('https://piligrim.io/'), 'https://piligrim.io');
  assert.equal(pluralizeRu(1, 'направление', 'направления', 'направлений'), 'направление');
  assert.equal(pluralizeRu(24, 'направление', 'направления', 'направлений'), 'направления');
  assert.equal(pluralizeRu(14, 'направление', 'направления', 'направлений'), 'направлений');
  assert.equal(pluralizeRu(25, 'направление', 'направления', 'направлений'), 'направлений');
});
