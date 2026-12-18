import { SITE_CONFIG } from '../lib/formatters.js';

export default function robots() {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/flights', '/flights/', '/about', '/privacy', '/terms', '/contacts'],
        disallow: ['/go/', '/search', '/api/'],
      },
    ],
    sitemap: `${SITE_CONFIG.siteUrl}/sitemap.xml`,
  };
}
