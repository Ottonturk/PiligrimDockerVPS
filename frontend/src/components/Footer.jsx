'use client';

import Link from 'next/link';
import { CURATED_ROUTES } from '../lib/routesCatalog.js';
import { SITE_CONFIG } from '../lib/formatters.js';
import { useTelegram } from './TelegramProvider.jsx';

export default function Footer() {
  const { isTma } = useTelegram();

  // В Telegram Mini App скрываем тяжёлый веб-футер, оставляя компактное уведомление
  if (isTma) {
    return (
      <footer className="tma-footer">
        <div className="container">
          <p className="tma-footer__note">
            {SITE_CONFIG.brandName} — независимый метапоисковик. Мы не продаём билеты напрямую и не берём комиссию.{' '}
            <Link href="/about">Подробнее</Link>
          </p>
        </div>
      </footer>
    );
  }

  const topRoutes = CURATED_ROUTES.slice(0, 6);

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="grid-12 footer-grid">
          <div className="col-12 col-md-6 col-lg-4">
            <div className="brand brand--footer">
              <span className="brand__icon" aria-hidden="true">✈</span>
              <span className="brand__name">{SITE_CONFIG.brandName}</span>
            </div>
            <p className="footer-desc">
              Независимый сервис поиска и сравнения цен на авиабилеты. Мы помогаем сравнить тарифы
              с учётом багажа, пересадок и доступных способов оплаты — без скрытых наценок.
            </p>
          </div>

          <div className="col-12 col-sm-6 col-md-6 col-lg-3">
            <h3 className="footer-heading">Популярные направления</h3>
            <ul className="footer-links">
              {topRoutes.map((route) => (
                <li key={route.slug}>
                  <Link href={`/flights/${route.slug}`}>
                    {route.originName} — {route.destinationName}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/flights">Все направления →</Link>
              </li>
            </ul>
          </div>

          <div className="col-12 col-sm-6 col-md-6 col-lg-2">
            <h3 className="footer-heading">О проекте</h3>
            <ul className="footer-links">
              <li>
                <Link href="/about">О сервисе</Link>
              </li>
              <li>
                <Link href="/contacts">Контакты</Link>
              </li>
              <li>
                <Link href="/terms">Соглашение</Link>
              </li>
              <li>
                <Link href="/privacy">Конфиденциальность</Link>
              </li>
            </ul>
          </div>

          <div className="col-12 col-md-6 col-lg-3">
            <h3 className="footer-heading">Прозрачность</h3>
            <p className="footer-disclosure">
              Мы не продаём авиабилеты напрямую и не взимаем комиссию с покупателей. При клике на
              выбранный билет вы переходите на сайт официального партнёра (Aviasales, авиакомпании
              или онлайн-кассы) для оформления бронирования.
            </p>
            <p className="footer-contact">
              Обратная связь:{' '}
              <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>
            </p>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} {SITE_CONFIG.brandName}. Все права защищены.</span>
          <span>Партнёрский метапоисковик авиабилетов</span>
        </div>
      </div>
    </footer>
  );
}
