import AlertsCabinetClient from '../AlertsCabinetClient.jsx';
import { getDictionary } from '../../lib/i18n/dictionaries.js';

export function buildAlertsMetadata(locale = 'ru') {
  const dict = getDictionary(locale).alerts;
  return {
    title: dict.metaTitle,
    description: dict.metaDescription,
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default function AlertsPageView({ locale = 'ru' }) {
  const dict = getDictionary(locale).alerts;

  return (
    <>
      <section className="hero" style={{ padding: '24px 0 28px' }}>
        <div className="container">
          <h1 className="hero__title">{dict.heroTitle}</h1>
          <p className="hero__subtitle" style={{ marginBottom: 0 }}>
            {dict.heroSubtitle}
          </p>
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <AlertsCabinetClient locale={locale} />
        </div>
      </section>
    </>
  );
}
