import Link from 'next/link';
import { CURATED_ROUTES } from '../../lib/routesCatalog.js';
import { SITE_CONFIG } from '../../lib/formatters.js';

export const metadata = {
  title: `Популярные направления авиаперелётов`,
  description: `Каталог популярных авианаправлений из России: календарь низких цен, список авиакомпаний, аэропорты и среднее время в пути в ${SITE_CONFIG.brandName}.`,
};

export default function FlightsDirectoryPage() {
  return (
    <>
      <section className="hero" style={{ padding: '28px 0 32px' }}>
        <div className="container">
          <h1 className="hero__title">Популярные направления авиабилетов</h1>
          <p className="hero__subtitle" style={{ marginBottom: 0 }}>
            Выберите маршрут, чтобы посмотреть календарь минимальных цен на ближайший месяц,
            сравнить прямые и стыковочные рейсы и уточнить условия перелёта.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="grid-12">
            {CURATED_ROUTES.map((route) => (
              <div key={route.slug} className="col-12 col-sm-6 col-lg-4">
                <Link href={`/flights/${route.slug}`} className="card card--hover route-card">
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                      <span className="badge badge--blue">
                        {route.origin} → {route.destination}
                      </span>
                      <span className="badge badge--neutral">{route.country}</span>
                    </div>
                    <h2 className="route-card__title">
                      Авиабилеты {route.originName} — {route.destinationName}
                    </h2>
                    <p className="route-card__meta" style={{ marginTop: '6px' }}>
                      В пути: {route.avgDuration} · {route.directAvailable ? 'Есть прямые рейсы' : 'Со стыковкой'}
                    </p>
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    Открыть календарь цен и расписание →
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
