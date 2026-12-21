import AlertsCabinetClient from '../../components/AlertsCabinetClient.jsx';
import { SITE_CONFIG } from '../../lib/formatters.js';

export const metadata = {
  title: 'Мои подписки на снижение цен',
  description: `Личный кабинет подписок на снижение цен на авиабилеты в ${SITE_CONFIG.brandName}.`,
  robots: {
    index: false,
    follow: false,
  },
};

export default function AlertsPage() {
  return (
    <>
      <section className="hero" style={{ padding: '24px 0 28px' }}>
        <div className="container">
          <h1 className="hero__title">Мои подписки на цены</h1>
          <p className="hero__subtitle" style={{ marginBottom: 0 }}>
            Отслеживайте снижение цен по выбранным маршрутам. Как только появится билет дешевле
            целевой цены, наш Telegram-бот пришлёт уведомление.
          </p>
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <AlertsCabinetClient />
        </div>
      </section>
    </>
  );
}
