import Link from 'next/link';
import {
  ASIA_ROUTES,
  CURATED_ROUTES,
  EXOTIC_ROUTES,
  POPULAR_ROUTES,
  getLocalizedRoutes,
} from '../../lib/routesCatalog.js';
import {
  buildBreadcrumbJsonLd,
  buildItemListJsonLd,
  buildOgImageUrl,
  getRuntimeSeoConfig,
} from '../../lib/seo.js';
import { LOCALE_META, buildLocaleAlternates, localizePath } from '../../lib/i18n/config.js';
import { getDictionary } from '../../lib/i18n/dictionaries.js';

export function buildFlightsDirectoryMetadata(locale = 'ru') {
  const seo = getRuntimeSeoConfig();
  const dict = getDictionary(locale).flightsDir;
  const meta = LOCALE_META[locale];
  const alternates = buildLocaleAlternates('/flights', locale, seo.siteUrl);
  const ogImage = buildOgImageUrl({ siteUrl: seo.siteUrl, locale, type: 'flights' });

  return {
    title: dict.metaTitle,
    description: dict.metaDescription,
    alternates,
    openGraph: {
      title: dict.metaTitle,
      description: dict.metaDescription,
      url: alternates.canonical,
      locale: meta.ogLocale,
      type: 'website',
      images: [{ url: ogImage, width: 1200, height: 630, alt: dict.metaTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: dict.metaTitle,
      description: dict.metaDescription,
      images: [ogImage],
    },
  };
}

function RouteCardItem({ route, locale, dict, badgeClass = 'badge--blue' }) {
  return (
    <div className="col-12 col-sm-6 col-lg-4">
      <Link
        href={localizePath(`/flights/${route.slug}`, locale)}
        className="card card--hover route-card"
      >
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
            <span className={`badge ${badgeClass}`}>
              {route.origin} → {route.destination}
            </span>
            <span className="badge badge--neutral">{route.country}</span>
          </div>
          <h3 className="route-card__title">
            {dict.cardTitlePrefix} {route.originName} — {route.destinationName}
          </h3>
          <p className="route-card__meta" style={{ marginTop: '6px' }}>
            {dict.durationPrefix} {route.avgDuration} ·{' '}
            {route.directAvailable ? dict.directYes : dict.directNo}
          </p>
        </div>
        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
          {dict.cardCta}
        </span>
      </Link>
    </div>
  );
}

export default function FlightsDirectoryView({ locale = 'ru' }) {
  const dict = getDictionary(locale).flightsDir;
  const hubDict = getDictionary(locale).routeHub;
  const seo = getRuntimeSeoConfig();

  const popularRoutes = getLocalizedRoutes(POPULAR_ROUTES, locale);
  const exoticRoutes = getLocalizedRoutes(EXOTIC_ROUTES, locale);
  const asiaRoutes = getLocalizedRoutes(ASIA_ROUTES, locale);
  const allLocalizedRoutes = getLocalizedRoutes(CURATED_ROUTES, locale);

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: hubDict.crumbHome, path: localizePath('/', locale) },
      { name: hubDict.crumbFlights, path: localizePath('/flights', locale) },
    ],
    seo.siteUrl
  );
  const itemListJsonLd = buildItemListJsonLd(allLocalizedRoutes, seo.siteUrl, locale);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />
      <section className="hero" style={{ padding: '28px 0 32px' }}>
        <div className="container">
          <h1 className="hero__title">{dict.heroTitle}</h1>
          <p className="hero__subtitle" style={{ marginBottom: 0 }}>
            {dict.heroSubtitle}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">
                {dict.popularTitle} ({popularRoutes.length})
              </h2>
              <p className="section__subtitle">{dict.popularSubtitle}</p>
            </div>
          </div>

          <div className="grid-12">
            {popularRoutes.map((route) => (
              <RouteCardItem
                key={route.slug}
                route={route}
                locale={locale}
                dict={dict}
                badgeClass="badge--blue"
              />
            ))}
          </div>
        </div>
      </section>

      <section id="exotic" className="section section--compact">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">
                {dict.exoticTitle} ({exoticRoutes.length})
              </h2>
              <p className="section__subtitle">{dict.exoticSubtitle}</p>
            </div>
          </div>

          <div className="grid-12">
            {exoticRoutes.map((route) => (
              <RouteCardItem
                key={route.slug}
                route={route}
                locale={locale}
                dict={dict}
                badgeClass="badge--green"
              />
            ))}
          </div>
        </div>
      </section>

      <section id="asia" className="section section--compact">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">
                {dict.asiaTitle} ({asiaRoutes.length})
              </h2>
              <p className="section__subtitle">{dict.asiaSubtitle}</p>
            </div>
          </div>

          <div className="grid-12">
            {asiaRoutes.map((route) => (
              <RouteCardItem
                key={route.slug}
                route={route}
                locale={locale}
                dict={dict}
                badgeClass="badge--amber"
              />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
