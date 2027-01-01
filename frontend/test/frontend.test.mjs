import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASIA_ROUTES,
  BEST_DEALS_ROUTES,
  CURATED_ROUTES,
  EXOTIC_ROUTES,
  POPULAR_ROUTES,
  getAllRouteSlugs,
  getLocalizedRouteBySlug,
  getRelatedRoutes,
  getRouteBySlug,
} from '../src/lib/routesCatalog.js';
import {
  LOCALE_META,
  buildLocaleAlternates,
  getLocaleFromPathname,
  localizePath,
  normalizeLocale,
  stripLocalePrefix,
} from '../src/lib/i18n/config.js';
import { getDictionary } from '../src/lib/i18n/dictionaries.js';
import { ROUTES_EN_GB } from '../src/lib/i18n/routesEn.js';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildItemListJsonLd,
  buildOgImageUrl,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  getRuntimeSeoConfig,
  isTelegramFeatureEnabled,
  normalizeTelegramMode,
  parseMetrikaId,
  sanitizeVerificationCode,
} from '../src/lib/seo.js';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCIES,
  convertCurrency,
  normalizeCurrency,
} from '../src/lib/currency.js';
import {
  getCarrierBadgeStyle,
  getPartnerAirlineLogoUrl,
  normalizeCarrierCode,
} from '../src/lib/airlinesCatalog.js';
import {
  CONSENT_ACCEPTED,
  CONSENT_NECESSARY,
  normalizeConsentValue,
} from '../src/lib/consent.js';
import { getRouteArtworkUrl, getRouteVisualVariant } from '../src/lib/artwork.js';
import {
  ORIGIN_HUBS,
  getAllOriginHubSlugs,
  getLocalizedOriginHubBySlug,
  getOriginHubBySlug,
} from '../src/lib/originHubsCatalog.js';
import {
  buildCalendarSharePayload,
  buildOriginHubSharePayload,
  buildTelegramShareIntentUrl,
  buildTicketSharePayload,
  buildUtmUrl,
} from '../src/lib/shareUtils.js';
import {
  buildAlertBotDeepLink,
  buildAlertsCabinetBotLink,
  normalizeBotUsername,
  suggestTargetPriceRub,
} from '../src/lib/alertsHelper.js';
import {
  buildPriceChartBars,
  extractAirlinesSummary,
  getDepartureTimeSlot,
  upsertRecentSearch,
} from '../src/lib/uxHelpers.js';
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

test('curated routes catalog has valid unique slugs, deals, regional hubs, exotic & asia sections, and FAQ content', () => {
  const slugs = getAllRouteSlugs();
  assert.equal(BEST_DEALS_ROUTES.length, 8);
  assert.equal(POPULAR_ROUTES.length, 21);
  assert.equal(EXOTIC_ROUTES.length, 11);
  assert.equal(ASIA_ROUTES.length, 18);
  assert.equal(slugs.length, 58);
  assert.equal(new Set(slugs).size, slugs.length);

  // Категория «Самые выгодные авиабилеты сегодня!» не пересекается с остальными блоками
  const otherSlugs = new Set([...POPULAR_ROUTES, ...EXOTIC_ROUTES, ...ASIA_ROUTES].map((r) => r.slug));
  for (const deal of BEST_DEALS_ROUTES) {
    assert.equal(deal.category, 'deals');
    assert.ok(!otherSlugs.has(deal.slug), `Deal route overlaps other block: ${deal.slug}`);
    assert.ok(deal.faq.length >= 3);
  }

  // Региональные вылеты: Популярные (LED, AER, SVX, KZN, OVB, YKS), Экзотика (LED, OVB, VVO), Азия (LED, KZN, VVO, KHV, YKS)
  const popularOrigins = new Set(POPULAR_ROUTES.map((r) => r.origin));
  for (const code of ['LED', 'AER', 'SVX', 'KZN', 'OVB', 'YKS']) {
    assert.ok(popularOrigins.has(code), `Missing popular regional origin: ${code}`);
  }
  const exoticOrigins = new Set(EXOTIC_ROUTES.map((r) => r.origin));
  for (const code of ['LED', 'OVB', 'VVO']) {
    assert.ok(exoticOrigins.has(code), `Missing exotic regional origin: ${code}`);
  }
  const asiaOrigins = new Set(ASIA_ROUTES.map((r) => r.origin));
  for (const code of ['LED', 'KZN', 'VVO', 'KHV', 'YKS']) {
    assert.ok(asiaOrigins.has(code), `Missing asia regional origin: ${code}`);
  }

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

test('SEO helpers validate runtime env config, JSON-LD builders, and category internal linking', () => {
  assert.equal(parseMetrikaId('98765432'), '98765432');
  assert.equal(parseMetrikaId(' 123456 '), '123456');
  assert.equal(parseMetrikaId('abc123'), '');
  assert.equal(parseMetrikaId('123'), '');
  assert.equal(sanitizeVerificationCode('a1b2c3d4e5f6'), 'a1b2c3d4e5f6');
  assert.equal(sanitizeVerificationCode('<script>alert(1)</script>'), '');

  const seo = getRuntimeSeoConfig({
    DOMAIN_NAME: 'https://piligrim.io/',
    NEXT_PUBLIC_BRAND_NAME: 'Piligrim Flights',
    NEXT_PUBLIC_CONTACT_EMAIL: 'support@piligrim.io',
    YANDEX_VERIFICATION: 'yandex_code_123',
    GOOGLE_SITE_VERIFICATION: 'google_code_456',
    YANDEX_METRIKA_ID: '101234567',
    YANDEX_METRIKA_WEBVISOR: 'false',
  });
  assert.equal(seo.siteUrl, 'https://piligrim.io');
  assert.equal(seo.yandexVerification, 'yandex_code_123');
  assert.equal(seo.googleVerification, 'google_code_456');
  assert.equal(seo.yandexMetrikaId, '101234567');
  assert.equal(seo.yandexMetrikaWebvisor, false);

  const org = buildOrganizationJsonLd(seo);
  assert.equal(org['@type'], 'Organization');
  assert.equal(org.url, 'https://piligrim.io');

  const webSite = buildWebSiteJsonLd(seo);
  assert.equal(webSite['@type'], 'WebSite');
  assert.equal(webSite.inLanguage, 'ru-RU');

  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Главная', path: '/' },
      { name: 'Направления', path: '/flights' },
      { name: 'Москва — Стамбул', path: '/flights/mow-ist' },
    ],
    seo.siteUrl
  );
  assert.equal(crumbs['@type'], 'BreadcrumbList');
  assert.equal(crumbs.itemListElement.length, 3);
  assert.equal(crumbs.itemListElement[2].item, 'https://piligrim.io/flights/mow-ist');

  const faq = buildFaqJsonLd([{ q: 'Сколько лететь?', a: '4 часа.' }]);
  assert.equal(faq['@type'], 'FAQPage');
  assert.equal(faq.mainEntity.length, 1);

  const list = buildItemListJsonLd(CURATED_ROUTES, seo.siteUrl);
  assert.equal(list['@type'], 'ItemList');
  assert.equal(list.numberOfItems, 58);

  // Проверяем кольцевую перелинковку внутри категории без дубликатов и самого себя
  const tokyo = getRouteBySlug('mow-tyo');
  const relatedAsia = getRelatedRoutes(tokyo, 4);
  assert.equal(relatedAsia.length, 4);
  assert.ok(relatedAsia.every((r) => r.slug !== 'mow-tyo' && r.category === 'asia'));
  assert.equal(new Set(relatedAsia.map((r) => r.slug)).size, 4);

  const madagascar = getRouteBySlug('mow-tnr');
  const relatedExotic = getRelatedRoutes(madagascar, 4);
  assert.equal(relatedExotic.length, 4);
  assert.ok(relatedExotic.every((r) => r.slug !== 'mow-tnr' && r.category === 'exotic'));
});

test('alertsHelper builds valid Telegram bot deep-links and price suggestions', () => {
  assert.equal(normalizeBotUsername('@PilgrimTravel_bot'), 'PilgrimTravel_bot');
  assert.equal(normalizeBotUsername('bad handle!'), 'PilgrimTravel_bot');

  assert.equal(suggestTargetPriceRub(20000), 18000);
  assert.equal(suggestTargetPriceRub(15450), 13900);
  assert.equal(suggestTargetPriceRub(null), 15000);

  assert.equal(
    buildAlertBotDeepLink({
      botUsername: '@PilgrimTravel_bot',
      origin: 'mow',
      destination: 'tyo',
      departureDate: '2027-02-15',
      targetPriceRub: 45000,
    }),
    'https://t.me/PilgrimTravel_bot?start=alert_MOW_TYO_2027-02-15_45000'
  );
  assert.equal(
    buildAlertsCabinetBotLink('PilgrimTravel_bot'),
    'https://t.me/PilgrimTravel_bot?start=alerts'
  );
});

test('uxHelpers handle recent searches, departure time slots, airline summaries, and price chart bars', () => {
  // Recent searches deduplication & max limit
  let history = [];
  history = upsertRecentSearch(history, {
    origin: 'mow',
    originLabel: 'Москва',
    destination: 'ist',
    destinationLabel: 'Стамбул',
    departureDate: '2027-07-15',
    adults: 2,
  });
  history = upsertRecentSearch(history, {
    origin: 'MOW',
    originLabel: 'Москва',
    destination: 'TYO',
    destinationLabel: 'Токио',
    departureDate: '2027-08-10',
    returnDate: '2027-08-20',
    adults: 1,
  });
  // Повторный поиск MOW->IST поднимается наверх без дубликата
  history = upsertRecentSearch(history, {
    origin: 'MOW',
    originLabel: 'Москва',
    destination: 'IST',
    destinationLabel: 'Стамбул',
    departureDate: '2027-07-15',
    adults: 3,
  });
  assert.equal(history.length, 2);
  assert.equal(history[0].destination, 'IST');
  assert.equal(history[0].adults, 3);
  assert.equal(history[1].destination, 'TYO');

  // Departure time slots
  assert.equal(getDepartureTimeSlot('2027-07-15T03:15:00+03:00'), 'night');
  assert.equal(getDepartureTimeSlot('2027-07-15T08:00:00+03:00'), 'morning');
  assert.equal(getDepartureTimeSlot('2027-07-15T14:30:00+03:00'), 'day');
  assert.equal(getDepartureTimeSlot('2027-07-15T21:45:00+03:00'), 'evening');
  assert.equal(getDepartureTimeSlot('invalid'), null);

  // Airlines summary sorted by cheapest price
  const airlines = extractAirlinesSummary([
    {
      itineraries: [{ segments: [{ carrierCode: 'TK', carrierName: 'Turkish Airlines' }] }],
      offers: [{ priceBaseRub: 24000 }],
    },
    {
      itineraries: [{ segments: [{ carrierCode: 'SU', carrierName: 'Аэрофлот' }] }],
      offers: [{ priceBaseRub: 18500 }],
    },
    {
      itineraries: [{ segments: [{ carrierCode: 'TK', carrierName: 'Turkish Airlines' }] }],
      offers: [{ priceBaseRub: 21000 }],
    },
  ]);
  assert.equal(airlines.length, 2);
  assert.equal(airlines[0].code, 'SU');
  assert.equal(airlines[0].minPriceRub, 18500);
  assert.equal(airlines[1].code, 'TK');
  assert.equal(airlines[1].minPriceRub, 21000);
  assert.equal(airlines[1].count, 2);

  // Price chart bars normalization
  const bars = buildPriceChartBars([
    { date: '2027-07-10', price: 20000, currency: 'RUB', airlineName: 'TK', transfers: 0 },
    { date: '2027-07-05', price: 10000, currency: 'RUB', airlineName: 'SU', transfers: 0 },
    { date: '2027-07-08', price: 15000, currency: 'RUB', airlineName: 'DP', transfers: 1 },
  ]);
  assert.equal(bars.length, 3);
  assert.equal(bars[0].date, '2027-07-05');
  assert.equal(bars[0].dayNum, '5');
  assert.equal(bars[0].heightPct, 22);
  assert.equal(bars[0].isBest, true);
  assert.equal(bars[2].heightPct, 100);
  assert.equal(bars[2].isBest, false);
});

test('i18n helpers, British English dictionaries, formatters, and all 58 EN-GB routes are complete', () => {
  // Locale detection & URL helpers
  assert.equal(normalizeLocale('en-GB'), 'en');
  assert.equal(normalizeLocale('EN'), 'en');
  assert.equal(normalizeLocale('fr'), 'ru');
  assert.equal(getLocaleFromPathname('/'), 'ru');
  assert.equal(getLocaleFromPathname('/flights/mow-ist'), 'ru');
  assert.equal(getLocaleFromPathname('/en'), 'en');
  assert.equal(getLocaleFromPathname('/en/flights/mow-ist'), 'en');
  assert.equal(getLocaleFromPathname('/english'), 'ru');

  assert.equal(stripLocalePrefix('/en'), '/');
  assert.equal(stripLocalePrefix('/en/flights/mow-ist'), '/flights/mow-ist');
  assert.equal(stripLocalePrefix('/flights/mow-ist'), '/flights/mow-ist');

  assert.equal(localizePath('/', 'ru'), '/');
  assert.equal(localizePath('/', 'en'), '/en');
  assert.equal(localizePath('/flights/mow-ist', 'en'), '/en/flights/mow-ist');
  assert.equal(localizePath('/en/flights/mow-ist', 'ru'), '/flights/mow-ist');

  // hreflang alternates
  const altRu = buildLocaleAlternates('/flights/mow-ist', 'ru', 'https://piligrim.io');
  assert.equal(altRu.canonical, 'https://piligrim.io/flights/mow-ist');
  assert.equal(altRu.languages.ru, 'https://piligrim.io/flights/mow-ist');
  assert.equal(altRu.languages.en, 'https://piligrim.io/en/flights/mow-ist');
  assert.equal(altRu.languages['x-default'], 'https://piligrim.io/flights/mow-ist');

  const altEn = buildLocaleAlternates('/flights/mow-ist', 'en', 'https://piligrim.io');
  assert.equal(altEn.canonical, 'https://piligrim.io/en/flights/mow-ist');
  assert.equal(LOCALE_META.en.htmlLang, 'en-GB');
  assert.equal(LOCALE_META.en.ogLocale, 'en_GB');

  // British English formatters
  assert.equal(formatIsoDuration('PT3H45M', 'en'), '3h 45m');
  assert.equal(formatShortDate('2026-07-15', 'en'), '15 Jul');
  assert.equal(formatMonthTitle('2026-07', 'en'), 'July 2026');
  assert.equal(getStopsLabel(0, 'en'), 'Direct');
  assert.equal(getStopsLabel(1, 'en'), '1 stop');
  assert.equal(getStopsLabel(2, 'en'), '2 stops');
  assert.ok(formatPrice(14200, 'RUB', 'en').includes('14,200'));

  // Dictionary & JSON-LD EN
  const enDict = getDictionary('en');
  assert.equal(enDict.locale, 'en');
  assert.equal(enDict.nav.flights, 'Destinations');
  assert.ok(enDict.footer.disclosure.includes('authorised'));

  const seo = getRuntimeSeoConfig({ DOMAIN_NAME: 'piligrim.io' });
  const enWebSite = buildWebSiteJsonLd(seo, 'en');
  assert.equal(enWebSite.inLanguage, 'en-GB');
  assert.equal(enWebSite.url, 'https://piligrim.io/en');

  // Every curated route must have full EN-GB translation + at least 3 FAQ entries
  for (const route of CURATED_ROUTES) {
    assert.ok(ROUTES_EN_GB[route.slug], `Missing EN-GB route translation for ${route.slug}`);
    const localized = getLocalizedRouteBySlug(route.slug, 'en');
    assert.ok(localized);
    assert.ok(localized.originName && localized.destinationName && localized.country);
    assert.ok(localized.description && localized.description.length > 40);
    assert.ok(Array.isArray(localized.faq) && localized.faq.length >= 3, `EN FAQ < 3 for ${route.slug}`);
  }
  assert.equal(getLocalizedRouteBySlug('non-existent-slug', 'en'), null);
});

test('currency conversion, airline badges, and OpenGraph image URL builders work cleanly', () => {
  // Default currency is RUB
  assert.equal(DEFAULT_CURRENCY, 'RUB');
  assert.deepEqual(SUPPORTED_CURRENCIES, ['RUB', 'USD', 'EUR', 'GBP']);
  assert.equal(normalizeCurrency('gbp'), 'GBP');
  assert.equal(normalizeCurrency('invalid'), 'RUB');

  const rates = { RUB: 1, USD: 100, EUR: 110, GBP: 125 };
  assert.equal(convertCurrency(15000, 'RUB', 'RUB', rates), 15000);
  assert.equal(convertCurrency(15000, 'RUB', 'USD', rates), 150);
  assert.equal(convertCurrency(12500, 'RUB', 'GBP', rates), 100);
  assert.equal(convertCurrency(200, 'EUR', 'RUB', rates), 22000);
  assert.equal(convertCurrency(200, 'EUR', 'USD', rates), 220);
  assert.equal(convertCurrency(0, 'RUB', 'USD', rates), null);

  // Copyright-free procedural airline badges + optional partner CDN helper
  assert.equal(normalizeCarrierCode('tk'), 'TK');
  assert.equal(normalizeCarrierCode('', 'Aeroflot'), 'AE');
  const suBadge = getCarrierBadgeStyle('SU', 'Аэрофлот');
  assert.equal(suBadge.code, 'SU');
  assert.match(suBadge.bg, /^#[0-9a-f]{6}$/i);
  const customBadge = getCarrierBadgeStyle('ZZ', 'Custom Air');
  assert.equal(customBadge.code, 'ZZ');
  assert.match(customBadge.bg, /^#[0-9a-f]{6}$/i);

  assert.equal(getPartnerAirlineLogoUrl('TK', 64), 'https://pics.avs.io/al_square/64/64/TK.png');
  assert.equal(getPartnerAirlineLogoUrl('invalid!!', 64), null);

  // OpenGraph image URL builder
  assert.equal(
    buildOgImageUrl({ siteUrl: 'https://piligrim.io', locale: 'ru', type: 'home' }),
    'https://piligrim.io/og?locale=ru'
  );
  assert.equal(
    buildOgImageUrl({ siteUrl: 'https://piligrim.io', locale: 'en', type: 'route', slug: 'mow-tyo' }),
    'https://piligrim.io/og?locale=en&type=route&slug=mow-tyo'
  );

  // 152-FZ / Cookie consent value normalization
  assert.equal(normalizeConsentValue('accepted'), CONSENT_ACCEPTED);
  assert.equal(normalizeConsentValue('NECESSARY'), CONSENT_NECESSARY);
  assert.equal(normalizeConsentValue('unknown'), null);
  assert.equal(normalizeConsentValue(''), null);

  // Japanese editorial theme artwork resolver + deals category
  assert.equal(getRouteVisualVariant('deals'), 'deals');
  assert.equal(getRouteVisualVariant('asia'), 'asia');
  assert.equal(getRouteVisualVariant('exotic'), 'exotic');
  assert.equal(getRouteVisualVariant('unknown'), 'popular');
  assert.equal(getRouteArtworkUrl('mow-tyo', 'asia'), null);
  assert.equal(getRouteArtworkUrl('mow-gyd', 'deals'), null);

  // New Year theme runtime toggle (default on, disableable via ENABLE_NEW_YEAR_THEME=false)
  assert.equal(getRuntimeSeoConfig({}).newYearThemeEnabled, true);
  assert.equal(getRuntimeSeoConfig({ ENABLE_NEW_YEAR_THEME: 'false' }).newYearThemeEnabled, false);
  assert.equal(getRuntimeSeoConfig({ ENABLE_NEW_YEAR_THEME: '0' }).newYearThemeEnabled, false);

  // 152-FZ operator details runtime configuration
  const opSeo = getRuntimeSeoConfig({
    DOMAIN_NAME: 'https://piligrim.io',
    OPERATOR_NAME: 'Иванов Иван Иванович',
    OPERATOR_INN: '7701 2345 6789',
    PRIVACY_EMAIL: 'privacy@piligrim.io',
  });
  assert.equal(opSeo.operatorName, 'Иванов Иван Иванович');
  assert.equal(opSeo.operatorInn, '770123456789');
  assert.equal(opSeo.privacyEmail, 'privacy@piligrim.io');
  assert.ok(opSeo.operatorStatus.includes('налога на профессиональный доход'));

  // Partner comparison dictionary labels (RU + EN-GB)
  assert.ok(getDictionary('ru').searchPage.compareAlsoTitle.includes('партнёров'));
  assert.ok(getDictionary('en').searchPage.compareAlsoTitle.includes('partner'));
});

test('regional origin hubs catalog (9 hubs) and UTM share builders are complete and anti-doorway safe', () => {
  const slugs = getAllOriginHubSlugs();
  assert.deepEqual(slugs, ['mow', 'led', 'aer', 'svx', 'kzn', 'ovb', 'vvo', 'khv', 'yks']);
  assert.equal(ORIGIN_HUBS.length, 9);

  // Чужой slug возвращает null (страница /from/fake вернёт 404)
  assert.equal(getOriginHubBySlug('fake-city'), null);
  assert.equal(getLocalizedOriginHubBySlug('unknown', 'en'), null);

  for (const slug of slugs) {
    const ru = getLocalizedOriginHubBySlug(slug, 'ru');
    const en = getLocalizedOriginHubBySlug(slug, 'en');
    assert.ok(ru && en);
    assert.match(ru.iata, /^[A-Z]{3}$/);
    assert.ok(ru.airports.length >= 1 && en.airports.length >= 1);
    assert.ok(ru.faq.length >= 3 && en.faq.length >= 3);
    assert.ok(ru.heroText.length > 40 && en.heroText.length > 40);
  }

  // UTM-ссылки и шаринг билета / графика / хаба
  const utmUrl = buildUtmUrl('https://piligrim.io/flights/mow-ist?tab=1', {
    source: 'piligrim_web',
    medium: 'share',
    campaign: 'price_calendar',
    content: 'mow-ist_2027-02',
  });
  const parsedUtm = new URL(utmUrl);
  assert.equal(parsedUtm.searchParams.get('tab'), '1');
  assert.equal(parsedUtm.searchParams.get('utm_source'), 'piligrim_web');
  assert.equal(parsedUtm.searchParams.get('utm_medium'), 'share');
  assert.equal(parsedUtm.searchParams.get('utm_campaign'), 'price_calendar');
  assert.equal(parsedUtm.searchParams.get('utm_content'), 'mow-ist_2027-02');

  const ticketShare = buildTicketSharePayload({
    siteUrl: 'https://piligrim.io',
    locale: 'ru',
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2027-07-15',
    priceText: '15 400 ₽',
    carrierName: 'Turkish Airlines',
  });
  assert.ok(ticketShare.url.includes('utm_campaign=ticket_card'));
  assert.ok(ticketShare.url.includes('utm_content=mow-ist'));
  assert.ok(ticketShare.text.includes('MOW → IST'));

  const calShare = buildCalendarSharePayload({
    siteUrl: 'https://piligrim.io',
    locale: 'en',
    origin: 'LED',
    destination: 'DXB',
    month: '2027-03',
    minPriceText: '£210',
  });
  assert.ok(calShare.url.startsWith('https://piligrim.io/en/flights/led-dxb?'));
  assert.ok(calShare.url.includes('utm_campaign=price_calendar'));

  const hubShare = buildOriginHubSharePayload({
    siteUrl: 'https://piligrim.io',
    locale: 'ru',
    originIata: 'VVO',
    originName: 'Владивосток',
  });
  assert.ok(hubShare.url.startsWith('https://piligrim.io/from/vvo?'));
  assert.ok(hubShare.url.includes('utm_campaign=origin_hub'));

  const tgIntent = buildTelegramShareIntentUrl(hubShare.url, hubShare.text);
  assert.ok(tgIntent.startsWith('https://t.me/share/url?'));

  // Runtime Telegram UI/Share kill-switch (all | en_only | off)
  assert.equal(normalizeTelegramMode('all'), 'all');
  assert.equal(normalizeTelegramMode('en_only'), 'en_only');
  assert.equal(normalizeTelegramMode('off'), 'off');
  assert.equal(normalizeTelegramMode('false'), 'off');
  assert.equal(normalizeTelegramMode(''), 'all');

  assert.equal(isTelegramFeatureEnabled('all', 'ru'), true);
  assert.equal(isTelegramFeatureEnabled('all', 'en'), true);
  assert.equal(isTelegramFeatureEnabled('en_only', 'ru'), false);
  assert.equal(isTelegramFeatureEnabled('en_only', 'en'), true);
  assert.equal(isTelegramFeatureEnabled('off', 'ru'), false);
  assert.equal(isTelegramFeatureEnabled('off', 'en'), false);

  const tgDefault = getRuntimeSeoConfig({});
  assert.equal(tgDefault.telegramUiMode, 'all');
  assert.equal(tgDefault.telegramShareMode, 'all');

  // TELEGRAM_SHARE_MODE наследует TELEGRAM_UI_MODE, если не задан явно
  const tgInherited = getRuntimeSeoConfig({ TELEGRAM_UI_MODE: 'en_only' });
  assert.equal(tgInherited.telegramUiMode, 'en_only');
  assert.equal(tgInherited.telegramShareMode, 'en_only');

  // Независимая настройка UI и Share
  const tgSplit = getRuntimeSeoConfig({ TELEGRAM_UI_MODE: 'all', TELEGRAM_SHARE_MODE: 'off' });
  assert.equal(tgSplit.telegramUiMode, 'all');
  assert.equal(tgSplit.telegramShareMode, 'off');
});
