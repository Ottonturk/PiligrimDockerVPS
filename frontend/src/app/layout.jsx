import Script from 'next/script';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import { TelegramProvider } from '../components/TelegramProvider.jsx';
import { SITE_CONFIG } from '../lib/formatters.js';
import './globals.css';

export const metadata = {
  metadataBase: new URL(SITE_CONFIG.siteUrl),
  title: {
    default: `${SITE_CONFIG.brandName} — Поиск и сравнение авиабилетов без скрытых комиссий`,
    template: `%s | ${SITE_CONFIG.brandName}`,
  },
  description:
    'Независимый метапоисковик авиабилетов: сравнение цен, календарь дешёвых дат, фильтры по багажу, пересадкам и доступным способам оплаты (карты РФ и зарубежные карты).',
  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    siteName: SITE_CONFIG.brandName,
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0b3b66',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <body>
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
        <TelegramProvider>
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
