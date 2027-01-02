import Link from 'next/link';
import { notFound } from 'next/navigation';
import SearchForm from '../SearchForm.jsx';
import PriceCalendarGrid from '../PriceCalendarGrid.jsx';
import AirlineLogo from '../AirlineLogo.jsx';
import PriceText from '../PriceText.jsx';
import {
  getLocalizedRouteBySlug,
  getLocalizedRoutes,
  getRelatedRoutes,
} from '../../lib/routesCatalog.js';
import { fetchRouteCalendarSSR } from '../../lib/serverApi.js';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildOgImageUrl,
  getRuntimeSeoConfig,
} from '../../lib/seo.js';
import {
  SITE_CONFIG,
  formatMonthTitle,
  formatShortDate,
  getDefaultCalendarMonth,
  getStopsLabel,
} from '../../lib/formatters.js';
import { LOCALE_META, buildLocaleAlternates, localizePath } from '../../lib/i18n/config.js';
import { getDictionary } from '../../lib/i18n/dictionaries.js';
import { getRouteArtworkUrl, getRouteVisualVariant } from '../../lib/artwork.js';

export function buildRouteHubMetadata(slug, locale = 'ru') {
  const route = getLocalizedRouteBySlug(slug, locale);
  if (!route) return {};

  const seo = getRuntimeSeoConfig();
  const meta = LOCALE_META[locale];
  const alternates = buildLocaleAlternates(`/flights/${route.slug}`, locale, seo.siteUrl);
  const ogImage = buildOgImageUrl({
    siteUrl: seo.siteUrl,
    locale,
    type: 'route',
    slug: route.slug,
  });

  const title =
    locale === 'en'
      ? `Flights ${route.originName} to ${route.destinationName} (${route.origin}–${route.destination}): Fares & Calendar`
      : `Авиабилеты ${route.originName} — ${route.destinationName} (${route.origin}–${route.destination}): цены и календарь`;

  const description =
    locale === 'en'
      ? `Compare flights from ${route.originName} to ${route.destinationName}: low-fare calendar, average flight time (${route.avgDuration}), airlines, airports, and direct or connecting options with no hidden fees.`
      : `Сравните цены на авиабилеты из ${route.originFrom} в ${route.destinationTo}: календарь дешёвых дат, время в пути (${route.avgDuration}), авиакомпании и прямые рейсы без комиссии.`;

  return {
    title,
    description,
    alternates,
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      locale: meta.ogLocale,
      type: 'article',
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

export default async function RouteHubView({ slug, locale = 'ru' }) {
  const route = getLocalizedRouteBySlug(slug, locale);

  // Строго отдаём 404 для произвольных URL — исключаем риск генерации дорвейных страниц
  if (!route) {
    notFound();
  }

  const dict = getDictionary(locale).routeHub;
  const targetMonth = getDefaultCalendarMonth(1);
  const calendar = await fetchRouteCalendarSSR({
    origin: route.origin,
    destination: route.destination,
    month: targetMonth,
    direct: false,
  });

  const cheapestDays = (calendar?.days || [])
    .slice()
    .sort((a, b) => a.price - b.price)
    .slice(0, 6);

  const otherRoutes = getLocalizedRoutes(getRelatedRoutes(route, 4), locale);
  const seo = getRuntimeSeoConfig();
  const faqJsonLd = buildFaqJsonLd(route.faq);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: dict.crumbHome, path: localizePath('/', locale) },
      { name: dict.crumbFlights, path: localizePath('/flights', locale) },
      {
        name: `${route.originName} — ${route.destinationName}`,
        path: localizePath(`/flights/${route.slug}`, locale),
      },
    ],
    seo.siteUrl
  );

  const searchBase = localizePath('/search', locale);
  const routeHeroArt = getRouteArtworkUrl(route.slug, route.category);
  const routeHeroStyle = routeHeroArt
    ? {
        backgroundImage: `linear-gradient(135deg, rgba(16, 29, 50, 0.88) 0%, rgba(25, 48, 82, 0.72) 60%, rgba(36, 64, 104, 0.65) 100%), url(${routeHeroArt})`,
      }
    : undefined;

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

      <section className={`hero${routeHeroArt ? ' hero--custom-art' : ''}`} style={routeHeroStyle}>
        <div className="container">
          <nav className="breadcrumbs" aria-label={locale === 'en' ? 'Breadcrumb' : 'Хлебные крошки'}>
            <Link href={localizePath('/', locale)}>{dict.crumbHome}</Link>
            <span>/</span>
            <Link href={localizePath('/flights', locale)}>{dict.crumbFlights}</Link>
            <span>/</span>
            <span>
              {route.originName} — {route.destinationName}
            </span>
          </nav>

          <h1 className="hero__title">
            {dict.titlePrefix} {route.originName} — {route.destinationName}
          </h1>
          <p className="hero__subtitle">{route.description}</p>

          <SearchForm
            locale={locale}
            initialOrigin={route.origin}
            initialOriginLabel={route.originName}
            initialDestination={route.destination}
            initialDestinationLabel={route.destinationName}
          />
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <div className="disclosure-banner">
            {SITE_CONFIG.brandName} {locale === 'en' ? '' : '— '}
            {dict.disclosure}
          </div>

          <PriceCalendarGrid
            locale={locale}
            initialCalendar={calendar}
            initialMonth={targetMonth}
            origin={route.origin}
            destination={route.destination}
          />
        </div>
      </section>

      {cheapestDays.length > 0 && (
        <section className="section section--compact">
          <div className="container">
            <div className="card">
              <h2 className="section__title" style={{ fontSize: '20px', marginBottom: '12px' }}>
                {dict.cheapestTitlePrefix} {formatMonthTitle(targetMonth, locale)} ({route.origin} →{' '}
                {route.destination})
              </h2>
              <div className="table-wrap">
                <table className="price-table">
                  <thead>
                    <tr>
                      <th>{dict.thDate}</th>
                      <th>{dict.thAirline}</th>
                      <th>{dict.thStops}</th>
                      <th>{dict.thPrice}</th>
                      <th>{dict.thAction}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cheapestDays.map((day) => (
                      <tr key={day.date}>
                        <td>
                          <strong>{formatShortDate(day.date, locale)}</strong> ({day.date})
                        </td>
                        <td>
                          <span className="carrier-inline">
                            <AirlineLogo
                              code={day.airline}
                              name={day.airlineName || day.airline}
                              size={22}
                            />
                            <span>{day.airlineName || day.airline}</span>
                          </span>
                        </td>
                        <td>{getStopsLabel(day.transfers, locale)}</td>
                        <td>
                          <strong>
                            <PriceText
                              amount={day.price}
                              sourceCurrency={day.currency}
                              locale={locale}
                            />
                          </strong>
                        </td>
                        <td>
                          <Link
                            href={`${searchBase}?origin=${route.origin}&destination=${route.destination}&departureDate=${day.date}&adults=1`}
                            prefetch={false}
                            rel="nofollow"
                            className="btn btn--secondary btn--sm"
                          >
                            {dict.compareBtn}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="section section--compact">
        <div className="container">
          <div className="grid-12">
            <div className="col-12 col-lg-6">
              <div className="card" style={{ height: '100%' }}>
                <h2 className="section__title" style={{ fontSize: '20px', marginBottom: '12px' }}>
                  {dict.infoTitle}
                </h2>
                <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--text-secondary)', fontSize: '14px' }}>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>{dict.infoDuration}</strong> {route.avgDuration}
                  </li>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>{dict.infoTimeDiff}</strong> {route.timeDiff}
                  </li>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>
                      {dict.infoOriginAirports} ({route.originName}):
                    </strong>{' '}
                    {route.originAirports.join(', ')}
                  </li>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>
                      {dict.infoDestAirports} ({route.destinationName}):
                    </strong>{' '}
                    {route.destinationAirports.join(', ')}
                  </li>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>{dict.infoAirlines}</strong> {route.airlines.join(', ')}
                  </li>
                  <li>
                    <strong>{dict.infoBestSeason}</strong> {route.bestMonths}
                  </li>
                </ul>
              </div>
            </div>

            <div className="col-12 col-lg-6">
              <div className="card" style={{ height: '100%' }}>
                <h2 className="section__title" style={{ fontSize: '20px', marginBottom: '12px' }}>
                  {dict.faqTitle}
                </h2>
                <div className="faq-list">
                  {route.faq.map((item, idx) => (
                    <details className="faq-item" key={idx} open={idx === 0}>
                      <summary>{item.q}</summary>
                      <p>{item.a}</p>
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
          <div className="section__header">
            <h2 className="section__title" style={{ fontSize: '20px' }}>
              {dict.otherRoutesTitle}
            </h2>
            <Link href={localizePath('/flights', locale)}>{dict.allRoutesLink}</Link>
          </div>
          <div className="grid-12">
            {otherRoutes.map((item) => {
              const variant = getRouteVisualVariant(item.category);
              const artUrl = getRouteArtworkUrl(item.slug, item.category);
              const bannerStyle = artUrl
                ? {
                    backgroundImage: `linear-gradient(180deg, rgba(16, 29, 50, 0.25) 0%, rgba(16, 29, 50, 0.72) 100%), url(${artUrl})`,
                  }
                : undefined;
              return (
                <div key={item.slug} className="col-12 col-sm-6 col-lg-3">
                  <Link
                    href={localizePath(`/flights/${item.slug}`, locale)}
                    className="card card--hover route-card"
                  >
                    <div
                      className={`route-card__banner route-card__banner--${variant}`}
                      style={bannerStyle}
                    >
                      <span className="badge">
                        {item.origin} → {item.destination}
                      </span>
                      <span className="route-card__banner-tag">{item.country}</span>
                    </div>
                    <div className="route-card__body">
                      <h3 className="route-card__title">
                        {item.originName} — {item.destinationName}
                      </h3>
                      <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        {item.avgDuration}
                      </span>
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
