'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatMonthTitle, formatPrice, formatShortDate, getStopsLabel } from '../lib/formatters.js';
import { useTelegram } from './TelegramProvider.jsx';

export default function PriceCalendarGrid({ initialCalendar, origin, destination }) {
  const { isTma, openPartnerLink } = useTelegram();
  const [calendar, setCalendar] = useState(initialCalendar);
  const [directOnly, setDirectOnly] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadMonth = async (month, direct) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v1/calendar?origin=${origin}&destination=${destination}&month=${month}&direct=${direct}`
      );
      if (res.ok) {
        setCalendar(await res.json());
      }
    } catch {
      // Оставляем предыдущие данные
    } finally {
      setLoading(false);
    }
  };

  if (!calendar || !Array.isArray(calendar.days) || calendar.days.length === 0) {
    return (
      <div className="card">
        <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
          Кэш цен для выбранного месяца обновляется. Воспользуйтесь живым поиском выше, чтобы
          получить актуальные предложения.
        </p>
      </div>
    );
  }

  const minPrice = calendar.stats?.minPrice;

  return (
    <div className="card">
      <div className="section__header" style={{ marginBottom: '14px' }}>
        <div>
          <h2 className="section__title" style={{ fontSize: '20px' }}>
            Календарь низких цен — {formatMonthTitle(calendar.month)}
          </h2>
          <p className="section__subtitle">
            Минимальные найденные тарифы по дням месяца. Нажмите на дату, чтобы сравнить рейсы или
            перейти к билету.
          </p>
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={directOnly}
            disabled={loading}
            onChange={(e) => {
              const nextDirect = e.target.checked;
              setDirectOnly(nextDirect);
              loadMonth(calendar.month, nextDirect);
            }}
          />
          <span>Только прямые</span>
        </label>
      </div>

      <div className="stats-strip">
        <div className="stat-box">
          <div className="stat-box__label">Минимальная цена</div>
          <div className="stat-box__value">
            {calendar.stats?.minPrice ? formatPrice(calendar.stats.minPrice, calendar.currency) : '—'}
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-box__label">Средняя цена в месяце</div>
          <div className="stat-box__value">
            {calendar.stats?.avgPrice ? formatPrice(calendar.stats.avgPrice, calendar.currency) : '—'}
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-box__label">Прямой рейс от</div>
          <div className="stat-box__value">
            {calendar.stats?.directMinPrice
              ? formatPrice(calendar.stats.directMinPrice, calendar.currency)
              : '—'}
          </div>
        </div>
      </div>

      <div className="calendar-grid" style={{ opacity: loading ? 0.6 : 1 }}>
        {calendar.days.map((day) => {
          const isBest = minPrice && day.price <= minPrice * 1.05;
          const searchHref = `/search?origin=${origin}&destination=${destination}&departureDate=${day.date}&adults=1`;

          return (
            <div key={day.date} className={`calendar-day${isBest ? ' calendar-day--best' : ''}`}>
              <Link href={searchHref} style={{ color: 'inherit', textDecoration: 'none' }}>
                <div className="calendar-day__date">{formatShortDate(day.date)}</div>
                <div className="calendar-day__price">{formatPrice(day.price, day.currency)}</div>
                <div className="calendar-day__meta">
                  {day.airlineName || day.airline} · {getStopsLabel(day.transfers)}
                </div>
              </Link>

              {day.redirectUrl && (
                <a
                  href={day.redirectUrl}
                  target="_blank"
                  rel="nofollow sponsored noopener noreferrer"
                  style={{ fontSize: '12px', fontWeight: 600 }}
                  onClick={(e) => {
                    if (isTma) {
                      e.preventDefault();
                      openPartnerLink(day.redirectUrl);
                    }
                  }}
                >
                  К билету →
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
