import { CURATED_ROUTES } from '../lib/routesCatalog.js';
import { ORIGIN_HUBS } from '../lib/originHubsCatalog.js';
import { getRuntimeSiteUrl } from '../lib/formatters.js';
import { SUPPORTED_LOCALES, buildLocaleAlternates, localizePath } from '../lib/i18n/config.js';

export const dynamic = 'force-dynamic';

export default function sitemap() {
  const baseUrl = getRuntimeSiteUrl();
  const now = new Date();

  const baseEntries = [
    { path: '/', changeFrequency: 'daily', priority: 1.0 },
    { path: '/explore', changeFrequency: 'daily', priority: 0.92 },
    { path: '/flights', changeFrequency: 'daily', priority: 0.9 },
    { path: '/about', changeFrequency: 'monthly', priority: 0.5 },
    { path: '/contacts', changeFrequency: 'monthly', priority: 0.5 },
    { path: '/privacy', changeFrequency: 'yearly', priority: 0.3 },
    { path: '/consent', changeFrequency: 'yearly', priority: 0.3 },
    { path: '/analytics', changeFrequency: 'yearly', priority: 0.3 },
    { path: '/terms', changeFrequency: 'yearly', priority: 0.3 },
    ...ORIGIN_HUBS.map((hub) => ({
      path: `/from/${hub.slug}`,
      changeFrequency: 'daily',
      priority: 0.88,
    })),
    ...CURATED_ROUTES.map((route) => ({
      path: `/flights/${route.slug}`,
      changeFrequency: 'daily',
      priority: 0.85,
    })),
  ];

  const urls = [];
  for (const entry of baseEntries) {
    const alternates = buildLocaleAlternates(entry.path, 'ru', baseUrl);
    for (const locale of SUPPORTED_LOCALES) {
      urls.push({
        url: `${baseUrl}${localizePath(entry.path, locale)}`,
        lastModified: now,
        changeFrequency: entry.changeFrequency,
        priority: entry.priority,
        alternates: {
          languages: alternates.languages,
        },
      });
    }
  }

  return urls;
}
