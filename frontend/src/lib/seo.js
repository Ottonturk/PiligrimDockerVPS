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

  return {
    siteUrl,
    brandName,
    contactEmail,
    yandexVerification,
    googleVerification,
    yandexMetrikaId,
    yandexMetrikaWebvisor,
    botUsername,
  };
}

export function buildOrganizationJsonLd(seo) {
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
      availableLanguage: ['Russian'],
    },
  };
}

export function buildWebSiteJsonLd(seo) {
  const siteUrl = normalizeSiteUrl(seo?.siteUrl);
  const brandName = seo?.brandName || 'Piligrim Flights';

  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: brandName,
    url: siteUrl,
    inLanguage: 'ru-RU',
    description:
      'Независимый метапоисковик авиабилетов: сравнение цен, календарь дешёвых дат, фильтры по пересадкам, багажу и доступным способам оплаты без комиссии.',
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

export function buildItemListJsonLd(routes = [], siteUrl) {
  const base = normalizeSiteUrl(siteUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Каталог направлений авиабилетов',
    numberOfItems: routes.length,
    itemListElement: routes.map((route, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: `Авиабилеты ${route.originName} — ${route.destinationName}`,
      url: `${base}/flights/${route.slug}`,
    })),
  };
}
