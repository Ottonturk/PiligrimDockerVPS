'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { SITE_CONFIG } from '../lib/formatters.js';
import {
  LOCALE_META,
  SUPPORTED_LOCALES,
  getLocaleFromPathname,
  localizePath,
  stripLocalePrefix,
} from '../lib/i18n/config.js';
import { CURRENCY_META, SUPPORTED_CURRENCIES } from '../lib/currency.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';
import { useTelegram } from './TelegramProvider.jsx';
import { useCurrency } from './CurrencyProvider.jsx';

function CurrencySwitcher({ locale, compact = false }) {
  const dict = getDictionary(locale);
  const { currency, setCurrency } = useCurrency();

  return (
    <select
      className={`currency-select${compact ? ' currency-select--compact' : ''}`}
      value={currency}
      aria-label={dict.nav.currencySwitchLabel}
      title={dict.nav.currencySwitchLabel}
      onChange={(e) => setCurrency(e.target.value)}
    >
      {SUPPORTED_CURRENCIES.map((code) => {
        const meta = CURRENCY_META[code];
        return (
          <option key={code} value={code}>
            {meta.symbol} {code}
          </option>
        );
      })}
    </select>
  );
}

function LanguageSwitcherInner({ pathname, locale, compact = false, onSwitch }) {
  const searchParams = useSearchParams();
  const dict = getDictionary(locale);
  const queryStr = searchParams?.toString();

  return (
    <div
      className={`lang-switch${compact ? ' lang-switch--compact' : ''}`}
      role="group"
      aria-label={dict.nav.langSwitchLabel}
    >
      {SUPPORTED_LOCALES.map((code) => {
        const meta = LOCALE_META[code];
        const targetPath = localizePath(pathname || '/', code);
        const href = queryStr ? `${targetPath}?${queryStr}` : targetPath;
        const isActive = code === locale;

        return (
          <Link
            key={code}
            href={href}
            hrefLang={meta.hreflang}
            aria-current={isActive ? 'true' : undefined}
            title={meta.nativeName}
            className={`lang-switch__item${isActive ? ' lang-switch__item--active' : ''}`}
            onClick={onSwitch}
          >
            {meta.label}
          </Link>
        );
      })}
    </div>
  );
}

function LanguageSwitcher(props) {
  const dict = getDictionary(props.locale);
  return (
    <Suspense
      fallback={
        <div
          className={`lang-switch${props.compact ? ' lang-switch--compact' : ''}`}
          aria-label={dict.nav.langSwitchLabel}
        >
          {SUPPORTED_LOCALES.map((code) => (
            <span
              key={code}
              className={`lang-switch__item${code === props.locale ? ' lang-switch__item--active' : ''}`}
            >
              {LOCALE_META[code].label}
            </span>
          ))}
        </div>
      }
    >
      <LanguageSwitcherInner {...props} />
    </Suspense>
  );
}

export default function Header() {
  const pathname = usePathname() || '/';
  const locale = getLocaleFromPathname(pathname);
  const basePath = stripLocalePrefix(pathname);
  const dict = getDictionary(locale);
  const { isTma } = useTelegram();
  const [menuOpen, setMenuOpen] = useState(false);

  // Синхронизируем атрибут <html lang="..."> при клиентских переходах между / и /en
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = LOCALE_META[locale].htmlLang;
    }
  }, [locale]);

  const navLinks = [
    { base: '/', label: dict.nav.search },
    { base: '/flights', label: dict.nav.flights },
    { base: '/about', label: dict.nav.about },
    { base: '/contacts', label: dict.nav.contacts },
  ];

  if (isTma) {
    const isAlerts = basePath.startsWith('/alerts');
    return (
      <header className="tma-header">
        <div className="container tma-header__inner">
          <Link href={localizePath('/', locale)} className="brand brand--compact">
            <span className="brand__icon" aria-hidden="true">✈</span>
            <span className="brand__name">{SITE_CONFIG.brandName}</span>
          </Link>
          <div className="header-actions">
            <nav className="tma-nav" aria-label={dict.nav.mainNavLabel}>
              <Link
                href={localizePath('/', locale)}
                className={`tma-nav__link${!isAlerts ? ' tma-nav__link--active' : ''}`}
              >
                {dict.nav.tmaSearch}
              </Link>
              <Link
                href={localizePath('/alerts', locale)}
                className={`tma-nav__link${isAlerts ? ' tma-nav__link--active' : ''}`}
              >
                {dict.nav.tmaAlerts}
              </Link>
            </nav>
            <CurrencySwitcher locale={locale} compact />
            <LanguageSwitcher pathname={pathname} locale={locale} compact />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link href={localizePath('/', locale)} className="brand" onClick={() => setMenuOpen(false)}>
          <span className="brand__icon" aria-hidden="true">✈</span>
          <span className="brand__text">
            <span className="brand__name">{SITE_CONFIG.brandName}</span>
            <span className="brand__tagline">{dict.brandTagline}</span>
          </span>
        </Link>

        <nav className="desktop-nav" aria-label={dict.nav.mainNavLabel}>
          {navLinks.map((item) => {
            const href = localizePath(item.base, locale);
            const isActive =
              item.base === '/' ? basePath === '/' : basePath.startsWith(item.base);
            return (
              <Link
                key={item.base}
                href={href}
                className={`nav-link${isActive ? ' nav-link--active' : ''}`}
              >
                {item.label}
              </Link>
            );
          })}
          <CurrencySwitcher locale={locale} />
          <LanguageSwitcher pathname={pathname} locale={locale} />
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="burger-btn"
            aria-label={menuOpen ? dict.nav.closeMenu : dict.nav.openMenu}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className="burger-btn__line" />
            <span className="burger-btn__line" />
            <span className="burger-btn__line" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="mobile-nav" aria-label={dict.nav.mobileNavLabel}>
          <div className="container mobile-nav__list">
            {navLinks.map((item) => {
              const href = localizePath(item.base, locale);
              const isActive =
                item.base === '/' ? basePath === '/' : basePath.startsWith(item.base);
              return (
                <Link
                  key={item.base}
                  href={href}
                  className={`mobile-nav__link${isActive ? ' mobile-nav__link--active' : ''}`}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mobile-nav__lang">
              <span>{dict.nav.currencySwitchLabel}</span>
              <CurrencySwitcher locale={locale} compact />
            </div>
            <div className="mobile-nav__lang">
              <span>{dict.nav.langSwitchLabel}</span>
              <LanguageSwitcher
                pathname={pathname}
                locale={locale}
                compact
                onSwitch={() => setMenuOpen(false)}
              />
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
