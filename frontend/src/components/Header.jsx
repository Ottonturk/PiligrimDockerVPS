'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SITE_CONFIG } from '../lib/formatters.js';
import { useTelegram } from './TelegramProvider.jsx';

const NAV_LINKS = [
  { href: '/', label: 'Поиск билетов' },
  { href: '/flights', label: 'Направления' },
  { href: '/about', label: 'О сервисе' },
  { href: '/contacts', label: 'Контакты' },
];

export default function Header() {
  const pathname = usePathname();
  const { isTma } = useTelegram();
  const [menuOpen, setMenuOpen] = useState(false);

  if (isTma) {
    const isAlerts = pathname?.startsWith('/alerts');
    return (
      <header className="tma-header">
        <div className="container tma-header__inner">
          <Link href="/" className="brand brand--compact">
            <span className="brand__icon" aria-hidden="true">✈</span>
            <span className="brand__name">{SITE_CONFIG.brandName}</span>
          </Link>
          <nav className="tma-nav" aria-label="Навигация Mini App">
            <Link
              href="/"
              className={`tma-nav__link${!isAlerts ? ' tma-nav__link--active' : ''}`}
            >
              Поиск
            </Link>
            <Link
              href="/alerts"
              className={`tma-nav__link${isAlerts ? ' tma-nav__link--active' : ''}`}
            >
              🔔 Подписки
            </Link>
          </nav>
        </div>
      </header>
    );
  }

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link href="/" className="brand" onClick={() => setMenuOpen(false)}>
          <span className="brand__icon" aria-hidden="true">✈</span>
          <span className="brand__text">
            <span className="brand__name">{SITE_CONFIG.brandName}</span>
            <span className="brand__tagline">Честное сравнение авиабилетов</span>
          </span>
        </Link>

        <nav className="desktop-nav" aria-label="Основная навигация">
          {NAV_LINKS.map((item) => {
            const isActive =
              item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link${isActive ? ' nav-link--active' : ''}`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          className="burger-btn"
          aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span className="burger-btn__line" />
          <span className="burger-btn__line" />
          <span className="burger-btn__line" />
        </button>
      </div>

      {menuOpen && (
        <nav className="mobile-nav" aria-label="Мобильная навигация">
          <div className="container mobile-nav__list">
            {NAV_LINKS.map((item) => {
              const isActive =
                item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`mobile-nav__link${isActive ? ' mobile-nav__link--active' : ''}`}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
