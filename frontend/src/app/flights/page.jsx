import Link from 'next/link';
import { ASIA_ROUTES, CURATED_ROUTES, EXOTIC_ROUTES, POPULAR_ROUTES } from '../../lib/routesCatalog.js';
import { SITE_CONFIG } from '../../lib/formatters.js';
import { buildBreadcrumbJsonLd, buildItemListJsonLd, getRuntimeSeoConfig } from '../../lib/seo.js';

export const metadata = {
  title: `Популярные, экзотические и азиатские направления авиаперелётов`,
  description: `Каталог популярных, экзотических и азиатских авианаправлений из России: календарь низких цен, список авиакомпаний, аэропорты и среднее время в пути в ${SITE_CONFIG.brandName}.`,
  alternates: {
    canonical: '/flights',
  },
  openGraph: {
    title: `Популярные, экзотические и азиатские направления авиаперелётов`,
    description: `Каталог популярных, экзотических и азиатских авианаправлений с календарём низких цен.`,
    url: '/flights',
    type: 'website',
  },
};

function RouteCardItem({ route, badgeClass = 'badge--blue' }) {
  return (
    <div className="col-12 col-sm-6 col-lg-4">
      <Link href={`/flights/${route.slug}`} className="card card--hover route-card">
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
            <span className={`badge ${badgeClass}`}>
              {route.origin} → {route.destination}
            </span>
            <span className="badge badge--neutral">{route.country}</span>
          </div>
          <h3 className="route-card__title">
            Авиабилеты {route.originName} — {route.destinationName}
          </h3>
          <p className="route-card__meta" style={{ marginTop: '6px' }}>
            В пути: {route.avgDuration} · {route.directAvailable ? 'Есть прямые рейсы' : 'Со стыковкой'}
          </p>
        </div>
        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
          Открыть календарь цен и расписание →
        </span>
      </Link>
    </div>
  );
}

export default function FlightsDirectoryPage() {
  const seo = getRuntimeSeoConfig();
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: 'Главная', path: '/' },
      { name: 'Направления', path: '/flights' },
    ],
    seo.siteUrl
  );
  const itemListJsonLd = buildItemListJsonLd(CURATED_ROUTES, seo.siteUrl);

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
          <h1 className="hero__title">Направления авиабилетов</h1>
          <p className="hero__subtitle" style={{ marginBottom: 0 }}>
            Выберите популярный, экзотический или азиатский маршрут, чтобы посмотреть календарь
            минимальных цен на ближайшие месяцы, сравнить прямые и стыковочные рейсы и уточнить
            условия перелёта.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">Популярные направления ({POPULAR_ROUTES.length})</h2>
              <p className="section__subtitle">Самые востребованные маршруты по России, СНГ и миру</p>
            </div>
          </div>

          <div className="grid-12">
            {POPULAR_ROUTES.map((route) => (
              <RouteCardItem key={route.slug} route={route} badgeClass="badge--blue" />
            ))}
          </div>
        </div>
      </section>

      <section id="exotic" className="section section--compact">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">Экзотические направления ({EXOTIC_ROUTES.length})</h2>
              <p className="section__subtitle">
                Сейшелы, Мальдивы, Африка, Мадагаскар, Оман и Сокотра — календарь цен и советы по стыковкам
              </p>
            </div>
          </div>

          <div className="grid-12">
            {EXOTIC_ROUTES.map((route) => (
              <RouteCardItem key={route.slug} route={route} badgeClass="badge--green" />
            ))}
          </div>
        </div>
      </section>

      <section id="asia" className="section section--compact">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">Восточная и Юго-Восточная Азия ({ASIA_ROUTES.length})</h2>
              <p className="section__subtitle">
                Япония, Китай, Индонезия, Филиппины, Малайзия, Таиланд, КНДР, Южная Корея, Вьетнам,
                Камбоджа, Лаос, Мьянма и Сингапур
              </p>
            </div>
          </div>

          <div className="grid-12">
            {ASIA_ROUTES.map((route) => (
              <RouteCardItem key={route.slug} route={route} badgeClass="badge--amber" />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
