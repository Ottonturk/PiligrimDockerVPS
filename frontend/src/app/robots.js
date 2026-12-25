import { getRuntimeSiteUrl } from '../lib/formatters.js';

export const dynamic = 'force-dynamic';

export default function robots() {
  const siteUrl = getRuntimeSiteUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/flights',
          '/flights/',
          '/about',
          '/privacy',
          '/analytics',
          '/terms',
          '/contacts',
          '/en',
          '/en/',
          '/og',
        ],
        disallow: ['/go/', '/search', '/api/', '/alerts', '/en/search', '/en/alerts'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
