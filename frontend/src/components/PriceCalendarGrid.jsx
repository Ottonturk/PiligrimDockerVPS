'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SITE_CONFIG, formatMonthTitle, formatShortDate, getStopsLabel } from '../lib/formatters.js';
import { buildPriceChartBars } from '../lib/uxHelpers.js';
import { buildCalendarSharePayload } from '../lib/shareUtils.js';
import { useTelegram } from './TelegramProvider.jsx';
import { useCurrency } from './CurrencyProvider.jsx';
import AirlineLogo from './AirlineLogo.jsx';
import ShareActionButton from './ShareActionButton.jsx';
import { getLocaleFromPathname, localizePath } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

function buildUpcomingMonths(startMonth, count = 6) {
  const match = String(startMonth || '').match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  const baseYear = match ? Number(match[1]) : now.getUTCFullYear();
  const baseMonthIdx = match ? Number(match[2]) - 1 : now.getUTCMonth();

  const currentMonthStr = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const months = [];
  if (currentMonthStr < startMonth) {
    months.push(currentMonthStr);
  }

  for (let i = 0; i < count; i += 1) {
    const dt = new Date(Date.UTC(baseYear, baseMonthIdx + i, 1));
    const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    if (!months.includes(ym)) months.push(ym);
  }

  return months.slice(0, count);
}

export default function PriceCalendarGrid({
  locale: localeProp,
  initialCalendar,
  origin,
  destination,
  initialMonth = '',
}) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).calendar;

  const { isTma, openPartnerLink } = useTelegram();
  const { formatConvertedPrice } = useCurrency();
  const [calendar, setCalendar] = useState(initialCalendar);
  const [selectedMonth, setSelectedMonth] = useState(initialCalendar?.month || initialMonth);
  const [directOnly, setDirectOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hoveredBar, setHoveredBar] = useState(null);

  const monthOptions = useMemo(
    () => buildUpcomingMonths(initialCalendar?.month || initialMonth, 6),
    [initialCalendar?.month, initialMonth]
  );

  const loadMonth = async (month, direct) => {
    setSelectedMonth(month);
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

  const days = Array.isArray(calendar?.days) ? calendar.days : [];
  const minPrice = calendar?.stats?.minPrice;
  const chartBars = useMemo(() => buildPriceChartBars(days), [days]);
  const cheapestBar = useMemo(
    () => chartBars.reduce((best, cur) => (!best || cur.price < best.price ? cur : best), null),
    [chartBars]
  );
  const activeHintBar = hoveredBar || cheapestBar;
  const searchBase = localizePath('/search', locale);
  const minPriceFormatted = minPrice
    ? formatConvertedPrice(minPrice, calendar?.currency || 'RUB', locale)
    : '';
  const calendarShare = useMemo(
    () =>
      buildCalendarSharePayload({
        siteUrl: SITE_CONFIG.siteUrl,
        locale,
        origin,
        destination,
        month: selectedMonth,
        minPriceText: minPriceFormatted,
      }),
    [locale, origin, destination, selectedMonth, minPriceFormatted]
  );

  return (
    <div className="card">
      <div className="section__header" style={{ marginBottom: '14px' }}>
        <div>
          <h2 className="section__title" style={{ fontSize: '20px' }}>
            {dict.titlePrefix} {formatMonthTitle(selectedMonth, locale)}
          </h2>
          <p className="section__subtitle">{dict.subtitle}</p>
        </div>

        <div className="calendar-header-actions">
          <ShareActionButton
            url={calendarShare.url}
            text={calendarShare.text}
            title={calendarShare.title}
            campaign={calendarShare.campaign}
            content={calendarShare.content}
            locale={locale}
            label={locale === 'en' ? 'Share chart' : 'Поделиться графиком'}
            compact
          />
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={directOnly}
              disabled={loading}
              onChange={(e) => {
                const nextDirect = e.target.checked;
                setDirectOnly(nextDirect);
                loadMonth(selectedMonth, nextDirect);
              }}
            />
            <span>{dict.directOnly}</span>
          </label>
        </div>
      </div>

      <div className="month-tabs" role="tablist" aria-label={dict.titlePrefix}>
        {monthOptions.map((ym) => (
          <button
            key={ym}
            type="button"
            role="tab"
            aria-selected={ym === selectedMonth}
            disabled={loading}
            className={`month-tab${ym === selectedMonth ? ' month-tab--active' : ''}`}
            onClick={() => {
              if (ym !== selectedMonth) loadMonth(ym, directOnly);
            }}
          >
            {formatMonthTitle(ym, locale)}
          </button>
        ))}
      </div>

      {days.length === 0 ? (
        <p style={{ margin: '12px 0 0', color: 'var(--text-secondary)', fontSize: '14px' }}>
          {loading ? dict.loading : dict.empty}
        </p>
      ) : (
        <>
          <div className="stats-strip">
            <div className="stat-box">
              <div className="stat-box__label">{dict.statMin}</div>
              <div className="stat-box__value">
                {calendar.stats?.minPrice
                  ? formatConvertedPrice(calendar.stats.minPrice, calendar.currency, locale)
                  : '—'}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-box__label">{dict.statAvg}</div>
              <div className="stat-box__value">
                {calendar.stats?.avgPrice
                  ? formatConvertedPrice(calendar.stats.avgPrice, calendar.currency, locale)
                  : '—'}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-box__label">{dict.statDirect}</div>
              <div className="stat-box__value">
                {calendar.stats?.directMinPrice
                  ? formatConvertedPrice(calendar.stats.directMinPrice, calendar.currency, locale)
                  : '—'}
              </div>
            </div>
          </div>

          {chartBars.length >= 2 && (
            <div
              className="price-chart"
              style={{ opacity: loading ? 0.55 : 1 }}
              onMouseLeave={() => setHoveredBar(null)}
            >
              <div className="price-chart__header">
                <div className="price-chart__caption">
                  <strong>{dict.chartTitle}</strong>
                  {activeHintBar && (
                    <span className="price-chart__hint">
                      {' '}
                      · {formatShortDate(activeHintBar.date, locale)}:{' '}
                      <strong>
                        {formatConvertedPrice(activeHintBar.price, activeHintBar.currency, locale)}
                      </strong>
                      {activeHintBar.airline ? ` (${activeHintBar.airline})` : ''}
                    </span>
                  )}
                </div>
                <div className="price-chart__legend">
                  <span className="price-chart__legend-item">
                    <span className="price-chart__dot price-chart__dot--best" /> {dict.legendBest}
                  </span>
                  <span className="price-chart__legend-item">
                    <span className="price-chart__dot" /> {dict.legendRegular}
                  </span>
                </div>
              </div>

              <div className="price-chart__scroll">
                <div className="price-chart__bars" role="list" aria-label={dict.chartTitle}>
                  {chartBars.map((bar) => {
                    const searchHref = `${searchBase}?origin=${origin}&destination=${destination}&departureDate=${bar.date}&adults=1`;
                    const titleText = `${formatShortDate(bar.date, locale)} — ${formatConvertedPrice(bar.price, bar.currency, locale)}${bar.airline ? ` (${bar.airline})` : ''}, ${getStopsLabel(bar.transfers, locale)}`;
                    return (
                      <Link
                        key={bar.date}
                        href={searchHref}
                        prefetch={false}
                        rel="nofollow"
                        role="listitem"
                        className="price-chart__col"
                        title={titleText}
                        aria-label={titleText}
                        onMouseEnter={() => setHoveredBar(bar)}
                        onFocus={() => setHoveredBar(bar)}
                      >
                        <span className="price-chart__track">
                          <span
                            className={`price-chart__bar${bar.isBest ? ' price-chart__bar--best' : ''}`}
                            style={{ height: `${bar.heightPct}%` }}
                          />
                        </span>
                        <span className="price-chart__day">{bar.dayNum}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="calendar-grid" style={{ opacity: loading ? 0.55 : 1 }}>
            {days.map((day) => {
              const isBest = minPrice && day.price <= minPrice * 1.05;
              const searchHref = `${searchBase}?origin=${origin}&destination=${destination}&departureDate=${day.date}&adults=1`;

              return (
                <div key={day.date} className={`calendar-day${isBest ? ' calendar-day--best' : ''}`}>
                  <Link
                    href={searchHref}
                    prefetch={false}
                    rel="nofollow"
                    style={{ color: 'inherit', textDecoration: 'none' }}
                  >
                    <div className="calendar-day__date">{formatShortDate(day.date, locale)}</div>
                    <div className="calendar-day__price">
                      {formatConvertedPrice(day.price, day.currency, locale)}
                    </div>
                    <div className="calendar-day__meta carrier-inline">
                      <AirlineLogo
                        code={day.airline}
                        name={day.airlineName || day.airline}
                        size={18}
                      />
                      <span>
                        {day.airlineName || day.airline} · {getStopsLabel(day.transfers, locale)}
                      </span>
                    </div>
                  </Link>

                  {day.redirectUrl && (
                    <button
                      type="button"
                      className="calendar-day__ticket-btn"
                      onClick={() => {
                        if (isTma) {
                          openPartnerLink(day.redirectUrl);
                        } else if (typeof window !== 'undefined') {
                          window.open(day.redirectUrl, '_blank', 'noopener,noreferrer');
                        }
                      }}
                    >
                      {dict.toTicket}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
