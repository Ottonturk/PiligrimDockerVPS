import Link from 'next/link';
import {
  ASIA_ROUTES,
  BEST_DEALS_ROUTES,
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
import { getRouteArtworkUrl, getRouteVisualVariant } from '../../lib/artwork.js';
import { getLocalizedOriginHubs } from '../../lib/originHubsCatalog.js';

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

function RouteCardItem({ route, locale, dict }) {
  const variant = getRouteVisualVariant(route.category);
  const artUrl = getRouteArtworkUrl(route.slug, route.category);
  const bannerStyle = artUrl
    ? {
        backgroundImage: `linear-gradient(180deg, rgba(16, 29, 50, 0.25) 0%, rgba(16, 29, 50, 0.72) 100%), url(${artUrl})`,
      }
    : undefined;

  return (
    <div className="col-12 col-sm-6 col-lg-4">
      <Link
        href={localizePath(`/flights/${route.slug}`, locale)}
        className="card card--hover route-card"
      >
        <div
          className={`route-card__banner route-card__banner--${variant}`}
          style={bannerStyle}
        >
          <span className="badge">
            {route.origin} → {route.destination}
          </span>
          <span className="route-card__banner-tag">{route.country}</span>
        </div>
        <div className="route-card__body">
          <div>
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
        </div>
      </Link>
    </div>
  );
}

export default function FlightsDirectoryView({ locale = 'ru' }) {
  const dict = getDictionary(locale).flightsDir;
  const hubDict = getDictionary(locale).routeHub;
  const seo = getRuntimeSeoConfig();

  const dealRoutes = getLocalizedRoutes(BEST_DEALS_ROUTES, locale);
  const popularRoutes = getLocalizedRoutes(POPULAR_ROUTES, locale);
  const exoticRoutes = getLocalizedRoutes(EXOTIC_ROUTES, locale);
  const asiaRoutes = getLocalizedRoutes(ASIA_ROUTES, locale);
  const allLocalizedRoutes = getLocalizedRoutes(CURATED_ROUTES, locale);
  const originHubs = getLocalizedOriginHubs(locale);
  const isEn = locale === 'en';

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

      <section className="section section--compact">
        <div className="container">
          <div className="card">
            <div className="section__header" style={{ marginBottom: '12px' }}>
              <div>
                <h2 className="section__title" style={{ fontSize: '18px' }}>
                  {isEn ? 'Fly from your city (9 Russian hubs)' : 'Вылеты из вашего города (9 хабов РФ)'}
                </h2>
                <p className="section__subtitle">
                  {isEn
                    ? 'Open a regional departure hub to browse live low fares by budget'
                    : 'Откройте страницу города вылета, чтобы подобрать самые дешёвые билеты по бюджету'}
                </p>
              </div>
              <Link href={localizePath('/explore', locale)} className="btn btn--secondary btn--sm">
                {isEn ? 'Where to fly →' : 'Куда улететь →'}
              </Link>
            </div>
            <div className="hub-links-strip">
              {originHubs.map((hub) => (
                <Link
                  key={hub.slug}
                  href={localizePath(`/from/${hub.slug}`, locale)}
                  className="hub-link-pill"
                >
                  <span>{isEn ? `From ${hub.name}` : hub.nameFrom}</span>
                  <span className="hub-link-pill__code">{hub.iata}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="deals" className="section">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">
                {dict.dealsTitle} ({dealRoutes.length})
              </h2>
              <p className="section__subtitle">{dict.dealsSubtitle}</p>
            </div>
          </div>

          <div className="grid-12">
            {dealRoutes.map((route) => (
              <RouteCardItem
                key={route.slug}
                route={route}
                locale={locale}
                dict={dict}
                badgeClass="badge--red"
              />
            ))}
          </div>
        </div>
      </section>

      <section id="popular" className="section section--compact">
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
