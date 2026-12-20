import Link from 'next/link';
import { notFound } from 'next/navigation';
import SearchForm from '../../../components/SearchForm.jsx';
import PriceCalendarGrid from '../../../components/PriceCalendarGrid.jsx';
import { getRelatedRoutes, getRouteBySlug } from '../../../lib/routesCatalog.js';
import { fetchRouteCalendarSSR } from '../../../lib/serverApi.js';
import { buildBreadcrumbJsonLd, buildFaqJsonLd, getRuntimeSeoConfig } from '../../../lib/seo.js';
import {
  SITE_CONFIG,
  formatMonthTitle,
  formatPrice,
  formatShortDate,
  getDefaultCalendarMonth,
  getStopsLabel,
} from '../../../lib/formatters.js';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const route = getRouteBySlug(slug);
  if (!route) return {};

  const title = `Авиабилеты ${route.originName} — ${route.destinationName} (${route.origin}–${route.destination}): цены и календарь`;
  const description = `Сравните цены на авиабилеты из ${route.originFrom} в ${route.destinationTo}: календарь дешёвых дат, время в пути (${route.avgDuration}), авиакомпании и прямые рейсы без комиссии.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/flights/${route.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `/flights/${route.slug}`,
      type: 'article',
    },
  };
}

export default async function RouteHubPage({ params }) {
  const { slug } = await params;
  const route = getRouteBySlug(slug);

  // Строго отдаём 404 для произвольных URL — исключаем риск генерации дорвейных страниц
  if (!route) {
    notFound();
  }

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

  const otherRoutes = getRelatedRoutes(route, 4);
  const seo = getRuntimeSeoConfig();
  const faqJsonLd = buildFaqJsonLd(route.faq);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: 'Главная', path: '/' },
      { name: 'Направления', path: '/flights' },
      { name: `${route.originName} — ${route.destinationName}`, path: `/flights/${route.slug}` },
    ],
    seo.siteUrl
  );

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

      <section className="hero">
        <div className="container">
          <nav className="breadcrumbs" aria-label="Хлебные крошки">
            <Link href="/">Главная</Link>
            <span>/</span>
            <Link href="/flights">Направления</Link>
            <span>/</span>
            <span>
              {route.originName} — {route.destinationName}
            </span>
          </nav>

          <h1 className="hero__title">
            Авиабилеты {route.originName} — {route.destinationName}
          </h1>
          <p className="hero__subtitle">{route.description}</p>

          <SearchForm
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
            {SITE_CONFIG.brandName} — независимый метапоисковик. Мы показываем актуальную статистику
            тарифов и сравниваем варианты перелёта без комиссии. Бронирование и оплата проходят на
            сайте выбранного партнёра.
          </div>

          <PriceCalendarGrid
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
                Самые дешёвые даты на {formatMonthTitle(targetMonth)} ({route.origin} → {route.destination})
              </h2>
              <div className="table-wrap">
                <table className="price-table">
                  <thead>
                    <tr>
                      <th>Дата вылета</th>
                      <th>Авиакомпания</th>
                      <th>Пересадки</th>
                      <th>Цена (ориентир)</th>
                      <th>Действие</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cheapestDays.map((day) => (
                      <tr key={day.date}>
                        <td>
                          <strong>{formatShortDate(day.date)}</strong> ({day.date})
                        </td>
                        <td>{day.airlineName || day.airline}</td>
                        <td>{getStopsLabel(day.transfers)}</td>
                        <td>
                          <strong>{formatPrice(day.price, day.currency)}</strong>
                        </td>
                        <td>
                          <Link
                            href={`/search?origin=${route.origin}&destination=${route.destination}&departureDate=${day.date}&adults=1`}
                            className="btn btn--secondary btn--sm"
                          >
                            Сравнить рейсы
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
                  Справочная информация по маршруту
                </h2>
                <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--text-secondary)', fontSize: '14px' }}>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>Среднее время в пути:</strong> {route.avgDuration}
                  </li>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>Разница во времени:</strong> {route.timeDiff}
                  </li>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>Аэропорты вылета ({route.originName}):</strong> {route.originAirports.join(', ')}
                  </li>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>Аэропорты прилёта ({route.destinationName}):</strong>{' '}
                    {route.destinationAirports.join(', ')}
                  </li>
                  <li style={{ marginBottom: '8px' }}>
                    <strong>Авиакомпании на маршруте:</strong> {route.airlines.join(', ')}
                  </li>
                  <li>
                    <strong>Когда выгоднее лететь:</strong> {route.bestMonths}
                  </li>
                </ul>
              </div>
            </div>

            <div className="col-12 col-lg-6">
              <div className="card" style={{ height: '100%' }}>
                <h2 className="section__title" style={{ fontSize: '20px', marginBottom: '12px' }}>
                  Частые вопросы по перелёту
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
              Другие популярные маршруты
            </h2>
            <Link href="/flights">Все направления →</Link>
          </div>
          <div className="grid-12">
            {otherRoutes.map((item) => (
              <div key={item.slug} className="col-12 col-sm-6 col-lg-3">
                <Link href={`/flights/${item.slug}`} className="card card--hover route-card">
                  <div>
                    <span className="badge badge--blue" style={{ marginBottom: '6px' }}>
                      {item.origin} → {item.destination}
                    </span>
                    <h3 className="route-card__title">
                      {item.originName} — {item.destinationName}
                    </h3>
                  </div>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    {item.avgDuration}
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
