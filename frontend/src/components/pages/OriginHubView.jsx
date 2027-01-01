import Link from 'next/link';
import { notFound } from 'next/navigation';
import SearchForm from '../SearchForm.jsx';
import ExploreDealsWidget from '../ExploreDealsWidget.jsx';
import ShareActionButton from '../ShareActionButton.jsx';
import {
  getLocalizedOriginHubBySlug,
  getLocalizedOriginHubs,
} from '../../lib/originHubsCatalog.js';
import { CURATED_ROUTES, getLocalizedRoutes } from '../../lib/routesCatalog.js';
import { fetchExploreDealsSSR } from '../../lib/serverApi.js';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildItemListJsonLd,
  buildOgImageUrl,
  getRuntimeSeoConfig,
} from '../../lib/seo.js';
import { buildOriginHubSharePayload } from '../../lib/shareUtils.js';
import { getRouteArtworkUrl, getRouteVisualVariant } from '../../lib/artwork.js';
import { LOCALE_META, buildLocaleAlternates, localizePath } from '../../lib/i18n/config.js';
import { getDictionary } from '../../lib/i18n/dictionaries.js';

export function buildOriginHubMetadata(citySlug, locale = 'ru') {
  const hub = getLocalizedOriginHubBySlug(citySlug, locale);
  if (!hub) return {};

  const seo = getRuntimeSeoConfig();
  const meta = LOCALE_META[locale];
  const alternates = buildLocaleAlternates(`/from/${hub.slug}`, locale, seo.siteUrl);
  const ogImage = buildOgImageUrl({
    siteUrl: seo.siteUrl,
    locale,
    type: 'origin',
    slug: hub.slug,
  });

  const title =
    locale === 'en'
      ? `Cheap Flights from ${hub.name} (${hub.iata}) — Where to Fly & Low-Fare Deals`
      : `Дешёвые авиабилеты ${hub.nameFrom} (${hub.iata}) — куда улететь выгодно`;

  const description =
    locale === 'en'
      ? `Compare the cheapest flights from ${hub.name} (${hub.iata}): live low-fare finder by budget, direct routes, airports (${hub.airports.join(', ')}), and zero booking fees.`
      : `Самые выгодные авиабилеты ${hub.nameFrom} (${hub.iata}): подбор направлений по бюджету, прямые и стыковочные рейсы, аэропорты (${hub.airports.join(', ')}) и честные цены без комиссий.`;

  return {
    title,
    description,
    alternates,
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      locale: meta.ogLocale,
      type: 'website',
      images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function OriginHubView({ citySlug, locale = 'ru' }) {
  const hub = getLocalizedOriginHubBySlug(citySlug, locale);

  // Строго отдаём 404 для произвольных городов — антидорвейная защита
  if (!hub) {
    notFound();
  }

  const isEn = locale === 'en';
  const seo = getRuntimeSeoConfig();
  const homeDict = getDictionary(locale).home;

  const initialExplore = await fetchExploreDealsSSR({
    origin: hub.iata,
    limit: 16,
  });

  const curatedFromOrigin = getLocalizedRoutes(
    CURATED_ROUTES.filter((r) => r.origin === hub.iata),
    locale
  );
  const otherHubs = getLocalizedOriginHubs(locale).filter((h) => h.slug !== hub.slug);

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: isEn ? 'Home' : 'Главная', path: localizePath('/', locale) },
      { name: isEn ? 'Where to fly' : 'Куда улететь', path: localizePath('/explore', locale) },
      { name: isEn ? `From ${hub.name}` : hub.nameFrom, path: localizePath(`/from/${hub.slug}`, locale) },
    ],
    seo.siteUrl
  );
  const faqJsonLd = buildFaqJsonLd(hub.faq);
  const itemListJsonLd =
    curatedFromOrigin.length > 0 ? buildItemListJsonLd(curatedFromOrigin, seo.siteUrl, locale) : null;

  const sharePayload = buildOriginHubSharePayload({
    siteUrl: seo.siteUrl,
    locale,
    originIata: hub.iata,
    originName: hub.name,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      {itemListJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
        />
      ) : null}

      <section className="hero">
        <div className="container">
          <nav className="breadcrumbs" aria-label={isEn ? 'Breadcrumb' : 'Хлебные крошки'}>
            <Link href={localizePath('/', locale)}>{isEn ? 'Home' : 'Главная'}</Link>
            <span>/</span>
            <Link href={localizePath('/explore', locale)}>
              {isEn ? 'Where to fly' : 'Куда улететь'}
            </Link>
            <span>/</span>
            <span>{isEn ? `From ${hub.name}` : hub.nameFrom}</span>
          </nav>

          <div className="hero__title-row">
            <div>
              <span className="badge badge--blue" style={{ marginBottom: '10px' }}>
                {hub.iata} · {hub.region}
              </span>
              <h1 className="hero__title">
                {isEn
                  ? `Cheap flights from ${hub.name} (${hub.iata})`
                  : `Дешёвые авиабилеты ${hub.nameFrom} (${hub.iata})`}
              </h1>
            </div>
          </div>
          <p className="hero__subtitle">{hub.heroText}</p>

          <SearchForm
            locale={locale}
            initialOrigin={hub.iata}
            initialOriginLabel={hub.name}
          />
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <ExploreDealsWidget
            locale={locale}
            initialOrigin={hub.iata}
            initialData={initialExplore}
            showCitySwitcher={false}
            showHubLink={false}
            limit={12}
          />
        </div>
      </section>

      {curatedFromOrigin.length > 0 ? (
        <section className="section section--compact">
          <div className="container">
            <div className="section__header">
              <div>
                <h2 className="section__title">
                  {isEn
                    ? `Popular low-fare calendars from ${hub.name}`
                    : `Календари низких цен ${hub.nameFrom}`}
                </h2>
                <p className="section__subtitle">
                  {isEn
                    ? 'Open any route for a 6-month daily fare chart, airlines, and Telegram price alerts'
                    : 'Откройте направление, чтобы посмотреть график цен на 6 месяцев и настроить уведомление о скидках'}
                </p>
              </div>
              <ShareActionButton
                url={sharePayload.url}
                text={sharePayload.text}
                title={sharePayload.title}
                campaign={sharePayload.campaign}
                content={sharePayload.content}
                locale={locale}
                label={isEn ? 'Share city guide' : 'Поделиться страницей'}
                compact
              />
            </div>

            <div className="grid-12">
              {curatedFromOrigin.map((route) => {
                const variant = getRouteVisualVariant(route.category);
                const artUrl = getRouteArtworkUrl(route.slug, route.category);
                const bannerStyle = artUrl
                  ? {
                      backgroundImage: `linear-gradient(180deg, rgba(16, 29, 50, 0.25) 0%, rgba(16, 29, 50, 0.72) 100%), url(${artUrl})`,
                    }
                  : undefined;

                return (
                  <div className="col-12 col-sm-6 col-lg-3" key={route.slug}>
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
                          <p className="route-card__meta" style={{ marginTop: '6px' }}>
                            {homeDict.routeCardDurationPrefix} {route.avgDuration}
                          </p>
                        </div>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                          {homeDict.routeCardCta}
                        </span>
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      <section className="section section--compact">
        <div className="container">
          <div className="grid-12">
            <div className="col-12 col-lg-5">
              <div className="card" style={{ height: '100%' }}>
                <h2 className="section__title" style={{ fontSize: '20px', marginBottom: '10px' }}>
                  {isEn ? `Airports & tips for ${hub.name}` : `Аэропорты и советы для вылета ${hub.nameFrom}`}
                </h2>
                <p style={{ margin: '0 0 10px', fontSize: '14px', color: 'var(--text-secondary)' }}>
                  <strong>{isEn ? 'Airports:' : 'Аэропорты:'}</strong> {hub.airports.join(', ')}
                </p>
                <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  {hub.tips}
                </p>
              </div>
            </div>

            <div className="col-12 col-lg-7">
              <div className="card" style={{ height: '100%' }}>
                <h2 className="section__title" style={{ fontSize: '20px', marginBottom: '12px' }}>
                  {isEn ? `Frequently asked questions — ${hub.name}` : `Частые вопросы — вылеты ${hub.nameFrom}`}
                </h2>
                <div className="faq-list">
                  {hub.faq.map((item) => (
                    <details className="faq-item" key={item.q} open>
                      <summary className="faq-item__q">{item.q}</summary>
                      <p className="faq-item__a">{item.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <div className="card">
            <h2 className="section__title" style={{ fontSize: '18px', marginBottom: '12px' }}>
              {isEn ? 'Explore flights from other Russian cities' : 'Авиабилеты из других городов России'}
            </h2>
            <div className="hub-links-strip">
              {otherHubs.map((other) => (
                <Link
                  key={other.slug}
                  href={localizePath(`/from/${other.slug}`, locale)}
                  className="hub-link-pill"
                >
                  <span>{isEn ? `From ${other.name}` : other.nameFrom}</span>
                  <span className="hub-link-pill__code">{other.iata}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
