import { normalizeSiteUrl } from '../formatters.js';

export const DEFAULT_LOCALE = 'ru';
export const SUPPORTED_LOCALES = ['ru', 'en'];

export const LOCALE_META = {
  ru: {
    code: 'ru',
    htmlLang: 'ru',
    ogLocale: 'ru_RU',
    hreflang: 'ru',
    label: 'RU',
    nativeName: 'Русский',
    prefix: '',
  },
  en: {
    code: 'en',
    htmlLang: 'en-GB',
    ogLocale: 'en_GB',
    hreflang: 'en',
    label: 'EN',
    nativeName: 'English (UK)',
    prefix: '/en',
  },
};

export function normalizeLocale(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'en' || clean === 'en-gb' || clean === 'en_gb') return 'en';
  return DEFAULT_LOCALE;
}

export function getLocaleFromPathname(pathname = '/') {
  const clean = String(pathname || '/');
  if (clean === '/en' || clean.startsWith('/en/')) {
    return 'en';
  }
  return DEFAULT_LOCALE;
}

/**
 * Убирает языковой префикс (/en) и возвращает канонический базовый путь (например, /flights/mow-ist или /).
 */
export function stripLocalePrefix(pathname = '/') {
  const raw = String(pathname || '/').trim() || '/';
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
  if (withSlash === '/en' || withSlash === '/en/') return '/';
  if (withSlash.startsWith('/en/')) return withSlash.slice(3);
  return withSlash;
}

/**
 * Строит локализованный относительный путь:
 * - для 'ru' (по умолчанию) префикс не добавляется (/flights/mow-ist), сохраняя текущую SEO-индексацию;
 * - для 'en' добавляется префикс /en (/en/flights/mow-ist, /en).
 */
export function localizePath(pathname = '/', locale = DEFAULT_LOCALE) {
  const loc = normalizeLocale(locale);
  const basePath = stripLocalePrefix(pathname);
  if (loc === DEFAULT_LOCALE) {
    return basePath;
  }
  return basePath === '/' ? `/${loc}` : `/${loc}${basePath}`;
}

/**
 * Генерирует alternates (canonical + hreflang ru / en / x-default) для Next.js generateMetadata().
 */
export function buildLocaleAlternates(ruPath = '/', locale = DEFAULT_LOCALE, siteUrl = '') {
  const loc = normalizeLocale(locale);
  const cleanBase = stripLocalePrefix(ruPath);
  const baseOrigin = normalizeSiteUrl(siteUrl);

  const ruUrl = `${baseOrigin}${cleanBase}`;
  const enUrl = `${baseOrigin}${localizePath(cleanBase, 'en')}`;

  return {
    canonical: loc === 'en' ? enUrl : ruUrl,
    languages: {
      ru: ruUrl,
      en: enUrl,
      'x-default': ruUrl,
    },
  };
}
