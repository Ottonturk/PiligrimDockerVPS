import { headers } from 'next/headers';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import CookieConsentBanner from '../components/CookieConsentBanner.jsx';
import NewYearSnow from '../components/NewYearSnow.jsx';
import { TelegramProvider } from '../components/TelegramProvider.jsx';
import { CurrencyProvider } from '../components/CurrencyProvider.jsx';
import YandexMetrika from '../components/YandexMetrika.jsx';
import { buildOgImageUrl, getRuntimeSeoConfig } from '../lib/seo.js';
import { LOCALE_META, normalizeLocale } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';
import './globals.css';

// Читаем runtime-настройки SEO/аналитики и текущую локаль (x-piligrim-locale из middleware)
// напрямую при запросе без пересборки Docker-образа.
export const dynamic = 'force-dynamic';

async function getRequestLocale() {
  const hdrs = await headers();
  return normalizeLocale(hdrs.get('x-piligrim-locale'));
}

export async function generateMetadata() {
  const seo = getRuntimeSeoConfig();
  const locale = await getRequestLocale();
  const meta = LOCALE_META[locale];
  const dict = getDictionary(locale);

  const defaultTitle =
    locale === 'en'
      ? `${seo.brandName} — ${dict.home.metaTitleSuffix}`
      : `${seo.brandName} — Поиск и сравнение авиабилетов без скрытых комиссий`;
  const defaultDescription = dict.home.metaDescription;
  const ogImageUrl = buildOgImageUrl({ siteUrl: seo.siteUrl, locale, type: 'home' });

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
      locale: meta.ogLocale,
      alternateLocale: locale === 'en' ? ['ru_RU'] : ['en_GB'],
      siteName: seo.brandName,
      title: defaultTitle,
      description: defaultDescription,
      url: locale === 'en' ? `${seo.siteUrl}/en` : seo.siteUrl,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: defaultTitle,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: defaultTitle,
      description: defaultDescription,
      images: [ogImageUrl],
    },
    ...(Object.keys(verification).length > 0 ? { verification } : {}),
  };
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#13223a',
};

export default async function RootLayout({ children }) {
  const seo = getRuntimeSeoConfig();
  const locale = await getRequestLocale();
  const meta = LOCALE_META[locale];

  return (
    <html lang={meta.htmlLang}>
      <body>
        <YandexMetrika
          counterId={seo.yandexMetrikaId}
          webvisor={seo.yandexMetrikaWebvisor}
        />
        <TelegramProvider
          botUsername={seo.botUsername}
          telegramUiMode={seo.telegramUiMode}
          telegramShareMode={seo.telegramShareMode}
        >
          <CurrencyProvider partnerLogosEnabled={seo.enablePartnerAirlineLogos}>
            <NewYearSnow enabled={seo.newYearThemeEnabled} />
            <div className="app-shell">
              <Header newYearTheme={seo.newYearThemeEnabled} />
              <main className="app-main">{children}</main>
              <Footer />
              <CookieConsentBanner />
            </div>
          </CurrencyProvider>
        </TelegramProvider>
      </body>
    </html>
  );
}
