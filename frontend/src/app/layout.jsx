import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import { TelegramProvider } from '../components/TelegramProvider.jsx';
import YandexMetrika from '../components/YandexMetrika.jsx';
import { getRuntimeSeoConfig } from '../lib/seo.js';
import './globals.css';

// Читаем runtime-настройки SEO/аналитики (DOMAIN_NAME, YANDEX_VERIFICATION, GOOGLE_SITE_VERIFICATION, YANDEX_METRIKA_ID)
// напрямую из окружения контейнера на VPS без пересборки Docker-образа.
export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const seo = getRuntimeSeoConfig();
  const defaultTitle = `${seo.brandName} — Поиск и сравнение авиабилетов без скрытых комиссий`;
  const defaultDescription =
    'Независимый метапоисковик авиабилетов: сравнение цен, календарь дешёвых дат, фильтры по багажу, пересадкам и доступным способам оплаты (карты РФ и зарубежные карты).';

  const verification = {};
  if (seo.googleVerification) verification.google = seo.googleVerification;
  if (seo.yandexVerification) verification.yandex = seo.yandexVerification;

  return {
    metadataBase: new URL(seo.siteUrl),
    title: {
      default: defaultTitle,
      template: `%s | ${seo.brandName}`,
    },
    description: defaultDescription,
    openGraph: {
      type: 'website',
      locale: 'ru_RU',
      siteName: seo.brandName,
      title: defaultTitle,
      description: defaultDescription,
      url: seo.siteUrl,
    },
    twitter: {
      card: 'summary',
      title: defaultTitle,
      description: defaultDescription,
    },
    ...(Object.keys(verification).length > 0 ? { verification } : {}),
  };
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0b3b66',
};

export default function RootLayout({ children }) {
  const seo = getRuntimeSeoConfig();

  return (
    <html lang="ru">
      <body>
        <YandexMetrika
          counterId={seo.yandexMetrikaId}
          webvisor={seo.yandexMetrikaWebvisor}
        />
        <TelegramProvider botUsername={seo.botUsername}>
          <div className="app-shell">
            <Header />
            <main className="app-main">{children}</main>
            <Footer />
          </div>
        </TelegramProvider>
      </body>
    </html>
  );
}
