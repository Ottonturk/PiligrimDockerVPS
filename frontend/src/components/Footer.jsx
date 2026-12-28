'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CURATED_ROUTES, getLocalizedRoutes } from '../lib/routesCatalog.js';
import { SITE_CONFIG } from '../lib/formatters.js';
import { getLocaleFromPathname, localizePath } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';
import { openConsentBanner } from '../lib/consent.js';
import { useTelegram } from './TelegramProvider.jsx';

export default function Footer() {
  const pathname = usePathname() || '/';
  const locale = getLocaleFromPathname(pathname);
  const dict = getDictionary(locale);
  const { isTma } = useTelegram();

  // В Telegram Mini App скрываем тяжёлый веб-футер, оставляя компактное уведомление и ссылку на сбор аналитики
  if (isTma) {
    return (
      <footer className="tma-footer">
        <div className="container">
          <p className="tma-footer__note">
            {SITE_CONFIG.brandName} — {dict.footer.tmaNote}{' '}
            <Link href={localizePath('/about', locale)}>{dict.footer.tmaMore}</Link>
            {' · '}
            <Link href={localizePath('/privacy', locale)}>{dict.footer.linkPrivacy}</Link>
            {' · '}
            <Link href={localizePath('/consent', locale)}>{dict.footer.linkConsent}</Link>
            {' · '}
            <Link href={localizePath('/analytics', locale)}>{dict.footer.linkAnalytics}</Link>
          </p>
        </div>
      </footer>
    );
  }

  const topRoutes = getLocalizedRoutes(CURATED_ROUTES.slice(0, 6), locale);

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="grid-12 footer-grid">
          <div className="col-12 col-md-6 col-lg-4">
            <div className="brand brand--footer">
              <span className="brand__icon" aria-hidden="true">✈</span>
              <span className="brand__name">{SITE_CONFIG.brandName}</span>
            </div>
            <p className="footer-desc">{dict.footer.desc}</p>
          </div>

          <div className="col-12 col-sm-6 col-md-6 col-lg-3">
            <h3 className="footer-heading">{dict.footer.popularHeading}</h3>
            <ul className="footer-links">
              {topRoutes.map((route) => (
                <li key={route.slug}>
                  <Link href={localizePath(`/flights/${route.slug}`, locale)}>
                    {route.originName} — {route.destinationName}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={localizePath('/flights', locale)}>{dict.footer.allRoutes}</Link>
              </li>
            </ul>
          </div>

          <div className="col-12 col-sm-6 col-md-6 col-lg-2">
            <h3 className="footer-heading">{dict.footer.projectHeading}</h3>
            <ul className="footer-links">
              <li>
                <Link href={localizePath('/about', locale)}>{dict.footer.linkAbout}</Link>
              </li>
              <li>
                <Link href={localizePath('/contacts', locale)}>{dict.footer.linkContacts}</Link>
              </li>
              <li>
                <Link href={localizePath('/terms', locale)}>{dict.footer.linkTerms}</Link>
              </li>
              <li>
                <Link href={localizePath('/privacy', locale)}>{dict.footer.linkPrivacy}</Link>
              </li>
              <li>
                <Link href={localizePath('/consent', locale)}>{dict.footer.linkConsent}</Link>
              </li>
              <li>
                <Link href={localizePath('/analytics', locale)}>{dict.footer.linkAnalytics}</Link>
              </li>
              <li>
                <button
                  type="button"
                  className="footer-link-btn"
                  onClick={() => openConsentBanner()}
                >
                  {dict.footer.cookieSettingsBtn}
                </button>
              </li>
            </ul>
          </div>

          <div className="col-12 col-md-6 col-lg-3">
            <h3 className="footer-heading">{dict.footer.transparencyHeading}</h3>
            <p className="footer-disclosure">{dict.footer.disclosure}</p>
            <p className="footer-contact">
              {dict.footer.feedbackLabel}{' '}
              <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>
            </p>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} {SITE_CONFIG.brandName}. {dict.footer.rights}
          </span>
          <span>{dict.footer.bottomTag}</span>
        </div>
      </div>
    </footer>
  );
}
