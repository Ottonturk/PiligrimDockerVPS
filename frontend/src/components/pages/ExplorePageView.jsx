import Link from 'next/link';
import ExploreDealsWidget from '../ExploreDealsWidget.jsx';
import { getLocalizedOriginHubs } from '../../lib/originHubsCatalog.js';
import { fetchExploreDealsSSR } from '../../lib/serverApi.js';
import {
  buildBreadcrumbJsonLd,
  buildOgImageUrl,
  getRuntimeSeoConfig,
} from '../../lib/seo.js';
import { LOCALE_META, buildLocaleAlternates, localizePath } from '../../lib/i18n/config.js';

export function buildExploreMetadata(locale = 'ru') {
  const seo = getRuntimeSeoConfig();
  const meta = LOCALE_META[locale];
  const alternates = buildLocaleAlternates('/explore', locale, seo.siteUrl);
  const ogImage = buildOgImageUrl({ siteUrl: seo.siteUrl, locale, type: 'explore' });

  const title =
    locale === 'en'
      ? 'Where to Fly from Your City — Live Low-Fare Finder'
      : 'Куда улететь из моего города — подбор дешёвых авиабилетов по бюджету';
  const description =
    locale === 'en'
      ? 'Pick Moscow, Saint Petersburg, Sochi, Yekaterinburg, Kazan, Novosibirsk, Vladivostok, Khabarovsk, or Yakutsk and filter live low fares by budget and direct flights.'
      : 'Выберите город вылета (Москва, СПб, Сочи, Екатеринбург, Казань, Новосибирск, Владивосток, Хабаровск, Якутск) и найдите самые дешёвые авиабилеты в рамках вашего бюджета.';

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

export default async function ExplorePageView({ locale = 'ru' }) {
  const isEn = locale === 'en';
  const seo = getRuntimeSeoConfig();
  const hubs = getLocalizedOriginHubs(locale);
  const initialExplore = await fetchExploreDealsSSR({ origin: 'MOW', limit: 16 });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: isEn ? 'Home' : 'Главная', path: localizePath('/', locale) },
      { name: isEn ? 'Where to fly' : 'Куда улететь', path: localizePath('/explore', locale) },
    ],
    seo.siteUrl
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <section className="hero">
        <div className="container">
          <nav className="breadcrumbs" aria-label={isEn ? 'Breadcrumb' : 'Хлебные крошки'}>
            <Link href={localizePath('/', locale)}>{isEn ? 'Home' : 'Главная'}</Link>
            <span>/</span>
            <span>{isEn ? 'Where to fly' : 'Куда улететь'}</span>
          </nav>

          <h1 className="hero__title">
            {isEn ? 'Where to fly from your city' : 'Куда улететь из моего города'}
          </h1>
          <p className="hero__subtitle">
            {isEn
              ? 'Compare live minimum fares from 9 Russian departure hubs by budget, month, and direct availability — zero hidden commissions.'
              : 'Интерактивный радар низких цен из 9 городов России: отфильтруйте направления по бюджету, месяцу и наличию прямых рейсов без наценок.'}
          </p>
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
            limit={12}
          />
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <div className="section__header">
            <div>
              <h2 className="section__title">
                {isEn ? 'Regional departure hubs' : 'Страницы городов вылета'}
              </h2>
              <p className="section__subtitle">
                {isEn
                  ? 'Dedicated fare guides, airport tips, and curated routes for each Russian hub'
                  : 'Отдельные витрины с подборками, советами по аэропортам и календарями цен по каждому городу'}
              </p>
            </div>
          </div>

          <div className="grid-12">
            {hubs.map((hub) => (
              <div className="col-12 col-sm-6 col-lg-4" key={hub.slug}>
                <Link
                  href={localizePath(`/from/${hub.slug}`, locale)}
                  className="card card--hover"
                  style={{ display: 'flex', flexDirection: 'column', gap: '8px', height: '100%' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge--blue">{hub.iata}</span>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{hub.region}</span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '18px' }}>
                    {isEn ? `Flights from ${hub.name}` : `Авиабилеты ${hub.nameFrom}`}
                  </h3>
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', flex: 1 }}>
                    {hub.airports.join(', ')}
                  </p>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    {isEn ? 'Open hub deals →' : 'Открыть подборку →'}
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
