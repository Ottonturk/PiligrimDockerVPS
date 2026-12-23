import Link from 'next/link';
import SearchForm from '../components/SearchForm.jsx';
import RecentSearchesBar from '../components/RecentSearchesBar.jsx';
import { ASIA_ROUTES, CURATED_ROUTES, EXOTIC_ROUTES, POPULAR_ROUTES } from '../lib/routesCatalog.js';
import { SITE_CONFIG, pluralizeRu } from '../lib/formatters.js';
import { buildOrganizationJsonLd, buildWebSiteJsonLd, getRuntimeSeoConfig } from '../lib/seo.js';

export const metadata = {
  title: `${SITE_CONFIG.brandName} — Поиск дешёвых авиабилетов и календарь цен`,
  description:
    'Сравнивайте цены на авиабилеты по популярным, экзотическим и азиатским направлениям. Фильтры по пересадкам, багажу и оплате картами РФ — без скрытых комиссий.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: `${SITE_CONFIG.brandName} — Поиск дешёвых авиабилетов и календарь цен`,
    description:
      'Сравнивайте цены на авиабилеты по популярным, экзотическим и азиатским направлениям без скрытых комиссий.',
    url: '/',
    type: 'website',
  },
};

export default function HomePage() {
  const featuredRoutes = POPULAR_ROUTES.slice(0, 8);
  const exoticRoutes = EXOTIC_ROUTES.slice(0, 8);
  const asiaRoutes = ASIA_ROUTES.slice(0, 8);
  const seo = getRuntimeSeoConfig();
  const orgJsonLd = buildOrganizationJsonLd(seo);
  const webSiteJsonLd = buildWebSiteJsonLd(seo);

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
          <h1 className="hero__title">Честный поиск и сравнение авиабилетов</h1>
          <p className="hero__subtitle">
            Сравнивайте тарифы авиакомпаний и партнёрских касс в одном окне с фильтрами по
            пересадкам, багажу и доступным способам оплаты. Без наценок и скрытых комиссий.
          </p>
          <SearchForm />
          <RecentSearchesBar />
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="grid-12">
            <div className="col-12 col-md-4">
              <div className="card" style={{ height: '100%' }}>
                <span className="badge badge--green" style={{ marginBottom: '10px' }}>
                  Без комиссии
                </span>
                <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>Прямое сравнение тарифов</h2>
                <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
                  Мы показываем условия перелёта, длительность, пересадки и наличие багажа до
                  перехода на сайт партнёра — вы сами выбираете лучший вариант.
                </p>
              </div>
            </div>

            <div className="col-12 col-md-4">
              <div className="card" style={{ height: '100%' }}>
                <span className="badge badge--blue" style={{ marginBottom: '10px' }}>
                  Карты РФ и Global
                </span>
                <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>Разделение по оплате</h2>
                <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
                  В карточке каждого рейса сразу видно, какие предложения можно оплатить российскими
                  картами Мир/РФ, а какие — зарубежными картами.
                </p>
              </div>
            </div>

            <div className="col-12 col-md-4">
              <div className="card" style={{ height: '100%' }}>
                <span className="badge badge--amber" style={{ marginBottom: '10px' }}>
                  Календарь цен
                </span>
                <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>Динамика цен по датам</h2>
                <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
                  На страницах популярных направлений доступен календарь минимальных цен по дням
                  месяца и справочник по аэропортам и времени в пути.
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
              <h2 className="section__title">Популярные направления</h2>
              <p className="section__subtitle">
                Календарь низких цен, среднее время в пути и проверенные советы по перелётам
              </p>
            </div>
            <Link href="/flights" className="btn btn--secondary btn--sm">
              Все {CURATED_ROUTES.length}{' '}
              {pluralizeRu(CURATED_ROUTES.length, 'направление', 'направления', 'направлений')} →
            </Link>
          </div>

          <div className="grid-12">
            {featuredRoutes.map((route) => (
              <div key={route.slug} className="col-12 col-sm-6 col-lg-3">
                <Link href={`/flights/${route.slug}`} className="card card--hover route-card">
                  <div>
                    <span className="badge badge--blue" style={{ marginBottom: '8px' }}>
                      {route.origin} → {route.destination}
                    </span>
                    <h3 className="route-card__title">
                      {route.originName} — {route.destinationName}
                    </h3>
                    <p className="route-card__meta" style={{ marginTop: '6px' }}>
                      {route.country} · в пути {route.avgDuration}
                    </p>
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    Смотреть календарь цен →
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
              <h2 className="section__title">Экзотические направления</h2>
              <p className="section__subtitle">
                Острова Индийского океана, Африка, Азия и Ближний Восток — календарь цен и советы по стыковкам
              </p>
            </div>
            <Link href="/flights#exotic" className="btn btn--secondary btn--sm">
              Смотреть все экзотические →
            </Link>
          </div>

          <div className="grid-12">
            {exoticRoutes.map((route) => (
              <div key={route.slug} className="col-12 col-sm-6 col-lg-3">
                <Link href={`/flights/${route.slug}`} className="card card--hover route-card">
                  <div>
                    <span className="badge badge--green" style={{ marginBottom: '8px' }}>
                      {route.origin} → {route.destination}
                    </span>
                    <h3 className="route-card__title">
                      {route.originName} — {route.destinationName}
                    </h3>
                    <p className="route-card__meta" style={{ marginTop: '6px' }}>
                      {route.country} · в пути {route.avgDuration}
                    </p>
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    Смотреть календарь цен →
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
              <h2 className="section__title">Восточная и Юго-Восточная Азия</h2>
              <p className="section__subtitle">
                Япония, Китай, Бали, Филиппины, Малайзия, Таиланд, КНДР и Южная Корея — прямые и выгодные стыковочные рейсы
              </p>
            </div>
            <Link href="/flights#asia" className="btn btn--secondary btn--sm">
              Смотреть остальную Азию →
            </Link>
          </div>

          <div className="grid-12">
            {asiaRoutes.map((route) => (
              <div key={route.slug} className="col-12 col-sm-6 col-lg-3">
                <Link href={`/flights/${route.slug}`} className="card card--hover route-card">
                  <div>
                    <span className="badge badge--amber" style={{ marginBottom: '8px' }}>
                      {route.origin} → {route.destination}
                    </span>
                    <h3 className="route-card__title">
                      {route.originName} — {route.destinationName}
                    </h3>
                    <p className="route-card__meta" style={{ marginTop: '6px' }}>
                      {route.country} · в пути {route.avgDuration}
                    </p>
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    Смотреть календарь цен →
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
