import Link from 'next/link';
import SearchForm from '../SearchForm.jsx';
import RecentSearchesBar from '../RecentSearchesBar.jsx';
import {
  ASIA_ROUTES,
  CURATED_ROUTES,
  EXOTIC_ROUTES,
  POPULAR_ROUTES,
  getLocalizedRoutes,
} from '../../lib/routesCatalog.js';
import { pluralizeRu } from '../../lib/formatters.js';
import {
  buildOgImageUrl,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  getRuntimeSeoConfig,
} from '../../lib/seo.js';
import { LOCALE_META, buildLocaleAlternates, localizePath } from '../../lib/i18n/config.js';
import { getDictionary } from '../../lib/i18n/dictionaries.js';

export function buildHomeMetadata(locale = 'ru') {
  const seo = getRuntimeSeoConfig();
  const dict = getDictionary(locale).home;
  const meta = LOCALE_META[locale];
  const title = `${seo.brandName} — ${dict.metaTitleSuffix}`;
  const alternates = buildLocaleAlternates('/', locale, seo.siteUrl);
  const ogImage = buildOgImageUrl({ siteUrl: seo.siteUrl, locale, type: 'home' });

  return {
    title: {
      absolute: title,
    },
    description: dict.metaDescription,
    alternates,
    openGraph: {
      title,
      description: dict.metaDescription,
      url: alternates.canonical,
      locale: meta.ogLocale,
      type: 'website',
      images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: dict.metaDescription,
      images: [ogImage],
    },
  };
}

export default function HomePageView({ locale = 'ru' }) {
  const dict = getDictionary(locale).home;
  const featuredRoutes = getLocalizedRoutes(POPULAR_ROUTES.slice(0, 8), locale);
  const exoticRoutes = getLocalizedRoutes(EXOTIC_ROUTES.slice(0, 8), locale);
  const asiaRoutes = getLocalizedRoutes(ASIA_ROUTES.slice(0, 8), locale);

  const seo = getRuntimeSeoConfig();
  const orgJsonLd = buildOrganizationJsonLd(seo, locale);
  const webSiteJsonLd = buildWebSiteJsonLd(seo, locale);

  const allRoutesCta =
    locale === 'en'
      ? `All ${CURATED_ROUTES.length} destinations →`
      : `Все ${CURATED_ROUTES.length} ${pluralizeRu(CURATED_ROUTES.length, 'направление', 'направления', 'направлений')} →`;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webSiteJsonLd) }}
      />
      <section className="hero">
        <div className="container">
          <h1 className="hero__title">{dict.heroTitle}</h1>
          <p className="hero__subtitle">{dict.heroSubtitle}</p>
          <SearchForm locale={locale} />
          <RecentSearchesBar locale={locale} />
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="grid-12">
            <div className="col-12 col-md-4">
              <div className="card" style={{ height: '100%' }}>
                <span className="badge badge--green" style={{ marginBottom: '10px' }}>
                  {dict.feature1Badge}
                </span>
                <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>{dict.feature1Title}</h2>
                <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
                  {dict.feature1Text}
                </p>
              </div>
            </div>

            <div className="col-12 col-md-4">
              <div className="card" style={{ height: '100%' }}>
                <span className="badge badge--blue" style={{ marginBottom: '10px' }}>
                  {dict.feature2Badge}
                </span>
                <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>{dict.feature2Title}</h2>
                <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
                  {dict.feature2Text}
                </p>
              </div>
            </div>

            <div className="col-12 col-md-4">
              <div className="card" style={{ height: '100%' }}>
                <span className="badge badge--amber" style={{ marginBottom: '10px' }}>
                  {dict.feature3Badge}
                </span>
                <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>{dict.feature3Title}</h2>
                <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
                  {dict.feature3Text}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">{dict.popularTitle}</h2>
              <p className="section__subtitle">{dict.popularSubtitle}</p>
            </div>
            <Link href={localizePath('/flights', locale)} className="btn btn--secondary btn--sm">
              {allRoutesCta}
            </Link>
          </div>

          <div className="grid-12">
            {featuredRoutes.map((route) => (
              <div key={route.slug} className="col-12 col-sm-6 col-lg-3">
                <Link
                  href={localizePath(`/flights/${route.slug}`, locale)}
                  className="card card--hover route-card"
                >
                  <div>
                    <span className="badge badge--blue" style={{ marginBottom: '8px' }}>
                      {route.origin} → {route.destination}
                    </span>
                    <h3 className="route-card__title">
                      {route.originName} — {route.destinationName}
                    </h3>
                    <p className="route-card__meta" style={{ marginTop: '6px' }}>
                      {route.country} · {dict.routeCardDurationPrefix} {route.avgDuration}
                    </p>
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    {dict.routeCardCta}
                  </span>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">{dict.exoticTitle}</h2>
              <p className="section__subtitle">{dict.exoticSubtitle}</p>
            </div>
            <Link href={`${localizePath('/flights', locale)}#exotic`} className="btn btn--secondary btn--sm">
              {dict.exoticLink}
            </Link>
          </div>

          <div className="grid-12">
            {exoticRoutes.map((route) => (
              <div key={route.slug} className="col-12 col-sm-6 col-lg-3">
                <Link
                  href={localizePath(`/flights/${route.slug}`, locale)}
                  className="card card--hover route-card"
                >
                  <div>
                    <span className="badge badge--green" style={{ marginBottom: '8px' }}>
                      {route.origin} → {route.destination}
                    </span>
                    <h3 className="route-card__title">
                      {route.originName} — {route.destinationName}
                    </h3>
                    <p className="route-card__meta" style={{ marginTop: '6px' }}>
                      {route.country} · {dict.routeCardDurationPrefix} {route.avgDuration}
                    </p>
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    {dict.routeCardCta}
                  </span>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">{dict.asiaTitle}</h2>
              <p className="section__subtitle">{dict.asiaSubtitle}</p>
            </div>
            <Link href={`${localizePath('/flights', locale)}#asia`} className="btn btn--secondary btn--sm">
              {dict.asiaLink}
            </Link>
          </div>

          <div className="grid-12">
            {asiaRoutes.map((route) => (
              <div key={route.slug} className="col-12 col-sm-6 col-lg-3">
                <Link
                  href={localizePath(`/flights/${route.slug}`, locale)}
                  className="card card--hover route-card"
                >
                  <div>
                    <span className="badge badge--amber" style={{ marginBottom: '8px' }}>
                      {route.origin} → {route.destination}
                    </span>
                    <h3 className="route-card__title">
                      {route.originName} — {route.destinationName}
                    </h3>
                    <p className="route-card__meta" style={{ marginTop: '6px' }}>
                      {route.country} · {dict.routeCardDurationPrefix} {route.avgDuration}
                    </p>
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    {dict.routeCardCta}
                  </span>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
