import Link from 'next/link';
import SearchForm from '../SearchForm.jsx';
import RecentSearchesBar from '../RecentSearchesBar.jsx';
import PriceText from '../PriceText.jsx';
import ExploreDealsWidget from '../ExploreDealsWidget.jsx';
import {
  ASIA_ROUTES,
  BEST_DEALS_ROUTES,
  CURATED_ROUTES,
  EXOTIC_ROUTES,
  POPULAR_ROUTES,
  getLocalizedRoutes,
} from '../../lib/routesCatalog.js';
import { getDefaultCalendarMonth, pluralizeRu } from '../../lib/formatters.js';
import { fetchBestDealsMinPricesSSR, fetchExploreDealsSSR } from '../../lib/serverApi.js';
import {
  buildOgImageUrl,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  getRuntimeSeoConfig,
} from '../../lib/seo.js';
import { LOCALE_META, buildLocaleAlternates, localizePath } from '../../lib/i18n/config.js';
import { getDictionary } from '../../lib/i18n/dictionaries.js';
import {
  getHeroArtworkUrl,
  getRouteArtworkUrl,
  getRouteVisualVariant,
} from '../../lib/artwork.js';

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

function HomeRouteCard({ route, locale, dict, dealPrice = null }) {
  const variant = getRouteVisualVariant(route.category);
  const artUrl = getRouteArtworkUrl(route.slug, route.category);
  const bannerStyle = artUrl
    ? {
        backgroundImage: `linear-gradient(180deg, rgba(16, 29, 50, 0.25) 0%, rgba(16, 29, 50, 0.72) 100%), url(${artUrl})`,
      }
    : undefined;

  return (
    <div className="col-12 col-sm-6 col-lg-3">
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
              {route.originName} — {route.destinationName}
            </h3>
            {dealPrice?.price ? (
              <p className="route-card__deal-price">
                {dict.dealFromPrefix}{' '}
                <strong>
                  <PriceText
                    amount={dealPrice.price}
                    sourceCurrency={dealPrice.currency || 'RUB'}
                    locale={locale}
                  />
                </strong>
              </p>
            ) : null}
            <p className="route-card__meta" style={{ marginTop: '6px' }}>
              {dict.routeCardDurationPrefix} {route.avgDuration}
            </p>
          </div>
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
            {dict.routeCardCta}
          </span>
        </div>
      </Link>
    </div>
  );
}

export default async function HomePageView({ locale = 'ru' }) {
  const dict = getDictionary(locale).home;
  const dealRoutes = getLocalizedRoutes(BEST_DEALS_ROUTES.slice(0, 8), locale);
  const featuredRoutes = getLocalizedRoutes(POPULAR_ROUTES.slice(0, 8), locale);
  const exoticRoutes = getLocalizedRoutes(EXOTIC_ROUTES.slice(0, 8), locale);
  const asiaRoutes = getLocalizedRoutes(ASIA_ROUTES.slice(0, 8), locale);

  const dealMonth = getDefaultCalendarMonth(1);
  const [dealPricesMap, initialExplore] = await Promise.all([
    fetchBestDealsMinPricesSSR(dealRoutes, dealMonth),
    fetchExploreDealsSSR({ origin: 'MOW', limit: 8 }),
  ]);

  const seo = getRuntimeSeoConfig();
  const orgJsonLd = buildOrganizationJsonLd(seo, locale);
  const webSiteJsonLd = buildWebSiteJsonLd(seo, locale);
  const heroArtUrl = getHeroArtworkUrl();
  const heroStyle = heroArtUrl
    ? {
        backgroundImage: `linear-gradient(135deg, rgba(16, 29, 50, 0.88) 0%, rgba(25, 48, 82, 0.72) 60%, rgba(36, 64, 104, 0.65) 100%), url(${heroArtUrl})`,
      }
    : undefined;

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
      <section className={`hero${heroArtUrl ? ' hero--custom-art' : ''}`} style={heroStyle}>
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
              <h2 className="section__title">{dict.dealsTitle}</h2>
              <p className="section__subtitle">{dict.dealsSubtitle}</p>
            </div>
            <Link href={`${localizePath('/flights', locale)}#deals`} className="btn btn--secondary btn--sm">
              {dict.dealsLink}
            </Link>
          </div>

          <div className="grid-12">
            {dealRoutes.map((route) => (
              <HomeRouteCard
                key={route.slug}
                route={route}
                locale={locale}
                dict={dict}
                dealPrice={dealPricesMap[route.slug] || null}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <ExploreDealsWidget
            locale={locale}
            initialOrigin="MOW"
            initialData={initialExplore}
            showCitySwitcher
            showHubLink
            limit={8}
          />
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
              <HomeRouteCard key={route.slug} route={route} locale={locale} dict={dict} />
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
              <HomeRouteCard key={route.slug} route={route} locale={locale} dict={dict} />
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
              <HomeRouteCard key={route.slug} route={route} locale={locale} dict={dict} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
