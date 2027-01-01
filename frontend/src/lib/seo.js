import { getRuntimeSiteUrl, normalizeSiteUrl } from './formatters.js';

export function parseMetrikaId(raw) {
  const cleaned = String(raw || '').trim();
  return /^\d{5,12}$/.test(cleaned) ? cleaned : '';
}

export function sanitizeVerificationCode(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned || cleaned.length > 128) return '';
  return /^[A-Za-z0-9._-]+$/.test(cleaned) ? cleaned : '';
}

/**
 * Режим отображения Telegram-функционала на сайте (без пересборки Docker, runtime .env):
 * - all     : показывать на всех версиях сайта (RU и EN)
 * - en_only : скрывать на русской версии (/), показывать только на английской (/en)
 * - off     : полностью скрыть публичные кнопки и ссылки Telegram на всём сайте
 */
export function normalizeTelegramMode(raw, fallback = 'all') {
  const clean = String(raw ?? '').trim().toLowerCase();
  if (clean === 'all' || clean === 'true' || clean === 'on' || clean === '1') return 'all';
  if (clean === 'en_only' || clean === 'en' || clean === 'non_ru') return 'en_only';
  if (clean === 'off' || clean === 'false' || clean === 'none' || clean === '0') return 'off';
  return fallback;
}

export function isTelegramFeatureEnabled(mode, locale = 'ru') {
  const normalized = normalizeTelegramMode(mode, 'all');
  if (normalized === 'off') return false;
  if (normalized === 'en_only') return String(locale || 'ru').toLowerCase().startsWith('en');
  return true;
}

/**
 * Runtime SEO & Analytics конфигурация, читаемая сервером Next.js из окружения контейнера (.env).
 * Позволяет добавлять коды Яндекс Вебмастера, Google Search Console и Яндекс Метрики
 * в /opt/piligrim-vps/.env без пересборки Docker-образа.
 */
export function getRuntimeSeoConfig(env = process.env) {
  const siteUrl = normalizeSiteUrl(env.DOMAIN_NAME || env.NEXT_PUBLIC_SITE_URL || getRuntimeSiteUrl());
  const brandName = String(env.NEXT_PUBLIC_BRAND_NAME || 'Piligrim Flights').trim() || 'Piligrim Flights';
  const contactEmail = String(env.NEXT_PUBLIC_CONTACT_EMAIL || 'support@piligrim.io').trim() || 'support@piligrim.io';
  const yandexVerification = sanitizeVerificationCode(
    env.YANDEX_VERIFICATION || env.NEXT_PUBLIC_YANDEX_VERIFICATION
  );
  const googleVerification = sanitizeVerificationCode(
    env.GOOGLE_SITE_VERIFICATION || env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
  );
  const yandexMetrikaId = parseMetrikaId(
    env.YANDEX_METRIKA_ID || env.NEXT_PUBLIC_YANDEX_METRIKA_ID
  );
  const yandexMetrikaWebvisor =
    String(env.YANDEX_METRIKA_WEBVISOR || '').trim().toLowerCase() === 'true';
  const botUsername =
    String(env.BOT_USERNAME || env.NEXT_PUBLIC_BOT_USERNAME || 'PilgrimTravel_bot')
      .trim()
      .replace(/^@/, '') || 'PilgrimTravel_bot';
  const enablePartnerAirlineLogos =
    String(env.ENABLE_PARTNER_AIRLINE_LOGOS || env.NEXT_PUBLIC_ENABLE_PARTNER_AIRLINE_LOGOS || '')
      .trim()
      .toLowerCase() === 'true';
  const newYearRaw = String(env.ENABLE_NEW_YEAR_THEME ?? env.NEXT_PUBLIC_NEW_YEAR_THEME ?? 'true')
    .trim()
    .toLowerCase();
  const newYearThemeEnabled = !['false', '0', 'off', 'no'].includes(newYearRaw);
  const telegramUiMode = normalizeTelegramMode(
    env.TELEGRAM_UI_MODE ?? env.NEXT_PUBLIC_TELEGRAM_UI_MODE,
    'all'
  );
  // Если TELEGRAM_SHARE_MODE не задан явно — наследует TELEGRAM_UI_MODE (управление одной переменной!)
  const telegramShareMode = normalizeTelegramMode(
    env.TELEGRAM_SHARE_MODE ?? env.NEXT_PUBLIC_TELEGRAM_SHARE_MODE,
    telegramUiMode
  );
  const operatorName = String(env.OPERATOR_NAME || env.NEXT_PUBLIC_OPERATOR_NAME || '').trim();
  const operatorStatus =
    String(env.OPERATOR_STATUS || env.NEXT_PUBLIC_OPERATOR_STATUS || '').trim() ||
    'Физическое лицо — плательщик налога на профессиональный доход (самозанятый)';
  const operatorStatusEn =
    String(env.OPERATOR_STATUS_EN || env.NEXT_PUBLIC_OPERATOR_STATUS_EN || '').trim() ||
    'Self-employed individual data controller (Russian Federation)';
  const operatorInn = String(env.OPERATOR_INN || env.NEXT_PUBLIC_OPERATOR_INN || '')
    .trim()
    .replace(/[^\d]/g, '')
    .slice(0, 12);
  const privacyEmail =
    String(env.PRIVACY_EMAIL || env.NEXT_PUBLIC_PRIVACY_EMAIL || contactEmail).trim() || contactEmail;

  return {
    siteUrl,
    brandName,
    contactEmail,
    privacyEmail,
    operatorName,
    operatorStatus,
    operatorStatusEn,
    operatorInn,
    yandexVerification,
    googleVerification,
    yandexMetrikaId,
    yandexMetrikaWebvisor,
    botUsername,
    enablePartnerAirlineLogos,
    newYearThemeEnabled,
    telegramUiMode,
    telegramShareMode,
  };
}

/**
 * Формирует URL динамической OpenGraph-картинки (1200x630 PNG, генерируется нашим /og без чужих фото).
 */
export function buildOgImageUrl({ siteUrl, locale = 'ru', type = 'home', slug = '' } = {}) {
  const base = normalizeSiteUrl(siteUrl);
  const loc = String(locale || 'ru').trim().toLowerCase() === 'en' ? 'en' : 'ru';
  const params = new URLSearchParams({ locale: loc });
  if (type && type !== 'home') {
    params.set('type', String(type).trim().toLowerCase());
  }
  if (slug) {
    params.set('slug', String(slug).trim().toLowerCase());
  }
  return `${base}/og?${params.toString()}`;
}

export function buildOrganizationJsonLd(seo, locale = 'ru') {
  const siteUrl = normalizeSiteUrl(seo?.siteUrl);
  const brandName = seo?.brandName || 'Piligrim Flights';
  const contactEmail = seo?.contactEmail || 'support@piligrim.io';

  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: brandName,
    url: siteUrl,
    email: contactEmail,
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: contactEmail,
      availableLanguage: locale === 'en' ? ['English', 'Russian'] : ['Russian', 'English'],
    },
  };
}

export function buildWebSiteJsonLd(seo, locale = 'ru') {
  const siteUrl = normalizeSiteUrl(seo?.siteUrl);
  const brandName = seo?.brandName || 'Piligrim Flights';
  const isEn = locale === 'en';

  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: brandName,
    url: isEn ? `${siteUrl}/en` : siteUrl,
    inLanguage: isEn ? 'en-GB' : 'ru-RU',
    description: isEn
      ? 'Independent flight metasearch engine: compare airline fares, inspect low-fare calendars, and filter by stops, baggage, and payment cards with no hidden fees.'
      : 'Независимый метапоисковик авиабилетов: сравнение цен, календарь дешёвых дат, фильтры по пересадкам, багажу и доступным способам оплаты без комиссии.',
  };
}

export function buildBreadcrumbJsonLd(items = [], siteUrl) {
  const base = normalizeSiteUrl(siteUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => {
      const path = String(item.path || '/');
      const absoluteItemUrl = path.startsWith('http://') || path.startsWith('https://')
        ? path
        : `${base}${path.startsWith('/') ? path : `/${path}`}`;
      return {
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        item: absoluteItemUrl,
      };
    }),
  };
}

export function buildFaqJsonLd(faqItems = []) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };
}

export function buildItemListJsonLd(routes = [], siteUrl, locale = 'ru') {
  const base = normalizeSiteUrl(siteUrl);
  const isEn = locale === 'en';
  const pathPrefix = isEn ? '/en/flights/' : '/flights/';
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: isEn ? 'Flight destinations directory' : 'Каталог направлений авиабилетов',
    numberOfItems: routes.length,
    itemListElement: routes.map((route, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: isEn
        ? `Flights ${route.originName} — ${route.destinationName}`
        : `Авиабилеты ${route.originName} — ${route.destinationName}`,
      url: `${base}${pathPrefix}${route.slug}`,
    })),
  };
}
