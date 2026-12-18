import { CURATED_ROUTES } from '../lib/routesCatalog.js';
import { getRuntimeSiteUrl } from '../lib/formatters.js';

export const dynamic = 'force-dynamic';

export default function sitemap() {
  const baseUrl = getRuntimeSiteUrl();
  const now = new Date();

  const staticPages = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/flights`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/contacts`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];

  const routePages = CURATED_ROUTES.map((route) => ({
    url: `${baseUrl}/flights/${route.slug}`,
    lastModified: now,
    changeFrequency: 'daily',
    priority: 0.85,
  }));

  return [...staticPages, ...routePages];
}
