'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import AirlineLogo from './AirlineLogo.jsx';
import ShareActionButton from './ShareActionButton.jsx';
import { useCurrency } from './CurrencyProvider.jsx';
import {
  SITE_CONFIG,
  formatMonthTitle,
  formatShortDate,
  getDefaultCalendarMonth,
  getStopsLabel,
} from '../lib/formatters.js';
import { getLocalizedOriginHubs } from '../lib/originHubsCatalog.js';
import { getRouteBySlug } from '../lib/routesCatalog.js';
import { buildOriginHubSharePayload } from '../lib/shareUtils.js';
import { getLocaleFromPathname, localizePath } from '../lib/i18n/config.js';
import { trackGoal } from '../lib/analytics.js';

const BUDGET_PRESETS = [
  { key: 'any', maxRub: 0, labelRu: 'Любой бюджет', labelEn: 'Any budget' },
  { key: '15k', maxRub: 15000, labelRu: 'До 15 000 ₽', labelEn: 'Up to 15k ₽' },
  { key: '30k', maxRub: 30000, labelRu: 'До 30 000 ₽', labelEn: 'Up to 30k ₽' },
  { key: '50k', maxRub: 50000, labelRu: 'До 50 000 ₽', labelEn: 'Up to 50k ₽' },
];

function buildMonthOptions() {
  return [
    { value: '', labelRu: 'Ближайшие даты', labelEn: 'Upcoming dates' },
    { value: getDefaultCalendarMonth(0) },
    { value: getDefaultCalendarMonth(1) },
    { value: getDefaultCalendarMonth(2) },
  ];
}

export default function ExploreDealsWidget({
  locale: localeProp,
  initialOrigin = 'MOW',
  initialData = null,
  showCitySwitcher = true,
  limit = 8,
  title = '',
  subtitle = '',
  showHubLink = true,
}) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const isEn = locale === 'en';
  const { formatConvertedPrice } = useCurrency();

  const hubs = useMemo(() => getLocalizedOriginHubs(locale), [locale]);
  const monthOptions = useMemo(() => buildMonthOptions(), []);

  const [origin, setOrigin] = useState(String(initialOrigin || 'MOW').toUpperCase());
  const [month, setMonth] = useState('');
  const [budgetRub, setBudgetRub] = useState(0);
  const [directOnly, setDirectOnly] = useState(false);
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState('');
  const isFirstRender = useRef(true);

  const activeHub = useMemo(
    () => hubs.find((h) => h.iata === origin) || hubs[0],
    [hubs, origin]
  );

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      if (initialData && origin === String(initialOrigin || 'MOW').toUpperCase() && !month && !directOnly) {
        return;
      }
    }

    let cancelled = false;
    setLoading(true);
    setError('');

    const params = new URLSearchParams({
      origin,
      direct: directOnly ? 'true' : 'false',
      limit: String(Math.max(limit, 16)),
    });
    if (month) params.set('month', month);

    fetch(`/api/v1/explore?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((payload) => {
        if (!cancelled) {
          setData(payload);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(
            isEn
              ? 'Could not refresh fares right now. Please try again.'
              : 'Не удалось обновить подборку прямо сейчас — попробуйте чуть позже.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [origin, month, directOnly, limit, initialData, initialOrigin, isEn]);

  const rawItems = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  const visibleItems = useMemo(() => {
    const filtered = budgetRub > 0 ? rawItems.filter((item) => Number(item.price) <= budgetRub) : rawItems;
    return filtered.slice(0, limit);
  }, [rawItems, budgetRub, limit]);

  const searchBase = localizePath('/search', locale);
  const sharePayload = useMemo(
    () =>
      buildOriginHubSharePayload({
        siteUrl: SITE_CONFIG.siteUrl,
        locale,
        originIata: activeHub.iata,
        originName: activeHub.name,
      }),
    [activeHub.iata, activeHub.name, locale]
  );

  const heading =
    title ||
    (isEn
      ? `Where to fly from ${activeHub.name}`
      : `Куда улететь ${activeHub.nameFrom}`);
  const subheading =
    subtitle ||
    (isEn
      ? 'Pick your departure city and budget to see live low fares across Russia, CIS, Turkey, UAE, and Asia'
      : 'Выберите свой город вылета и бюджет — покажем самые выгодные направления с актуальными ценами');

  return (
    <div className="card explore-widget">
      <div className="section__header" style={{ marginBottom: '14px' }}>
        <div>
          <h2 className="section__title" style={{ fontSize: '22px' }}>
            {heading}
          </h2>
          <p className="section__subtitle">{subheading}</p>
        </div>
        <div className="explore-widget__actions">
          <ShareActionButton
            url={sharePayload.url}
            text={sharePayload.text}
            title={sharePayload.title}
            campaign={sharePayload.campaign}
            content={sharePayload.content}
            locale={locale}
            label={isEn ? 'Share deals' : 'Поделиться подборкой'}
            compact
          />
          {showHubLink ? (
            <Link
              href={localizePath(`/from/${activeHub.slug}`, locale)}
              className="btn btn--secondary btn--sm"
            >
              {isEn ? `All from ${activeHub.name} →` : `Все вылеты ${activeHub.nameFrom} →`}
            </Link>
          ) : null}
        </div>
      </div>

      {showCitySwitcher ? (
        <div className="explore-cities" role="tablist" aria-label={isEn ? 'Departure city' : 'Город вылета'}>
          {hubs.map((hub) => {
            const isSelected = hub.iata === origin;
            return (
              <button
                key={hub.iata}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`explore-city-chip${isSelected ? ' explore-city-chip--active' : ''}`}
                onClick={() => {
                  setOrigin(hub.iata);
                  trackGoal('explore_city_select', { origin: hub.iata, locale });
                }}
              >
                <span>{hub.name}</span>
                <span className="explore-city-chip__code">{hub.iata}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="explore-controls">
        <div className="explore-budgets" role="group" aria-label={isEn ? 'Budget filter' : 'Фильтр бюджета'}>
          {BUDGET_PRESETS.map((preset) => {
            const active = budgetRub === preset.maxRub;
            return (
              <button
                key={preset.key}
                type="button"
                className={`chip${active ? ' chip--active' : ''}`}
                onClick={() => setBudgetRub(preset.maxRub)}
              >
                {isEn ? preset.labelEn : preset.labelRu}
              </button>
            );
          })}
        </div>

        <div className="explore-controls__right">
          <select
            className="input explore-month-select"
            value={month}
            aria-label={isEn ? 'Departure month' : 'Месяц вылета'}
            onChange={(e) => setMonth(e.target.value)}
          >
            {monthOptions.map((opt) => (
              <option key={opt.value || 'any'} value={opt.value}>
                {opt.value
                  ? formatMonthTitle(opt.value, locale)
                  : isEn
                    ? opt.labelEn
                    : opt.labelRu}
              </option>
            ))}
          </select>

          <label className="checkbox-row" style={{ whiteSpace: 'nowrap' }}>
            <input
              type="checkbox"
              checked={directOnly}
              onChange={(e) => setDirectOnly(e.target.checked)}
            />
            <span>{isEn ? 'Direct only' : 'Только прямые'}</span>
          </label>
        </div>
      </div>

      {error ? (
        <p style={{ margin: '14px 0 0', fontSize: '14px', color: 'var(--brand-danger)' }}>{error}</p>
      ) : loading ? (
        <div className="explore-grid" aria-busy="true">
          {Array.from({ length: Math.min(limit, 8) }).map((_, i) => (
            <div key={i} className="explore-card explore-card--skeleton" />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="explore-empty">
          <p style={{ margin: '0 0 10px', color: 'var(--text-secondary)', fontSize: '14px' }}>
            {isEn
              ? 'No destinations matched the selected budget or direct-only filter. Try increasing the budget or allowing connections.'
              : 'По выбранному бюджету или фильтру прямых рейсов направлений пока не нашлось. Попробуйте увеличить бюджет или отключить фильтр «Только прямые».'}
          </p>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => {
              setBudgetRub(0);
              setDirectOnly(false);
              setMonth('');
            }}
          >
            {isEn ? 'Reset filters' : 'Сбросить фильтры'}
          </button>
        </div>
      ) : (
        <div className="explore-grid">
          {visibleItems.map((item) => {
            const curatedSlug = `${item.origin.toLowerCase()}-${item.destination.toLowerCase()}`;
            const hasCuratedPage = Boolean(getRouteBySlug(curatedSlug));
            const targetHref = hasCuratedPage
              ? localizePath(`/flights/${curatedSlug}`, locale)
              : `${searchBase}?origin=${item.origin}&destination=${item.destination}&departureDate=${item.departureDate}&adults=1`;
            const destTitle = isEn
              ? item.destinationNameEn || item.destination
              : item.destinationNameRu || item.destination;

            return (
              <Link
                key={`${item.origin}-${item.destination}-${item.departureDate}`}
                href={targetHref}
                prefetch={hasCuratedPage ? undefined : false}
                rel={hasCuratedPage ? undefined : 'nofollow'}
                className="explore-card"
              >
                <div className="explore-card__top">
                  <span className="badge badge--blue">
                    {item.origin} → {item.destination}
                  </span>
                  <span
                    className={`badge ${item.transfers === 0 ? 'badge--green' : 'badge--neutral'}`}
                  >
                    {getStopsLabel(item.transfers, locale)}
                  </span>
                </div>

                <div className="explore-card__city">{destTitle}</div>
                {item.countryRu && !isEn ? (
                  <div className="explore-card__country">{item.countryRu}</div>
                ) : item.countryCode && isEn ? (
                  <div className="explore-card__country">{item.countryCode}</div>
                ) : null}

                <div className="explore-card__price">
                  {isEn ? 'from ' : 'от '}
                  <strong>{formatConvertedPrice(item.price, item.currency || 'RUB', locale)}</strong>
                </div>

                <div className="explore-card__footer">
                  <span className="carrier-inline">
                    <AirlineLogo
                      code={item.airline}
                      name={item.airlineName || item.airline}
                      size={20}
                    />
                    <span>{formatShortDate(item.departureDate, locale)}</span>
                  </span>
                  <span className="explore-card__cta">
                    {hasCuratedPage
                      ? isEn
                        ? 'Calendar →'
                        : 'Календарь →'
                      : isEn
                        ? 'Search →'
                        : 'Билеты →'}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
