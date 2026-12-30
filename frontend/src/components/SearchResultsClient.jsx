'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import FlightCard from './FlightCard.jsx';
import NearbyDatesStrip from './NearbyDatesStrip.jsx';
import PriceAlertWidget from './PriceAlertWidget.jsx';
import { formatShortDate } from '../lib/formatters.js';
import { useTelegram } from './TelegramProvider.jsx';
import { useCurrency } from './CurrencyProvider.jsx';
import AirlineLogo from './AirlineLogo.jsx';
import { trackGoal } from '../lib/analytics.js';
import {
  TIME_SLOTS,
  extractAirlinesSummary,
  getFlightDepartureTimeSlot,
  getFlightPrimaryAirline,
} from '../lib/uxHelpers.js';
import { getLocaleFromPathname } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

/**
 * Мгновенная клиентская фильтрация и сортировка уже загруженных карточек рейсов
 * (без повторных запросов в API и без траты лимитов при переключении фильтров).
 */
function filterAndSortFlights(
  rawFlights,
  { directOnly, withBaggage, paymentRegion, selectedTimeSlots = [], selectedAirlines = [], sortBy }
) {
  const filtered = [];

  for (const flight of rawFlights || []) {
    if (directOnly && Number(flight.maxStops || 0) > 0) continue;

    if (selectedTimeSlots.length > 0) {
      const slot = getFlightDepartureTimeSlot(flight);
      if (!slot || !selectedTimeSlots.includes(slot)) continue;
    }

    if (selectedAirlines.length > 0) {
      const carrier = getFlightPrimaryAirline(flight);
      if (!carrier || !selectedAirlines.includes(carrier.code)) continue;
    }

    let offers = flight.offers || [];
    if (withBaggage) {
      offers = offers.filter((o) => o.baggageIncluded);
    }
    if (paymentRegion === 'RU' || paymentRegion === 'GLOBAL') {
      offers = offers.filter((o) => o.paymentRegion === paymentRegion);
    }
    if (offers.length === 0) continue;

    const sortedOffers = [...offers].sort((a, b) => {
      const priceDiff = Number(a.priceBaseRub ?? a.priceOriginal) - Number(b.priceBaseRub ?? b.priceOriginal);
      if (priceDiff !== 0) return priceDiff;
      const bagDiff = Number(Boolean(b.baggageIncluded)) - Number(Boolean(a.baggageIncluded));
      if (bagDiff !== 0) return bagDiff;
      return Number(Boolean(a.isReferencePrice)) - Number(Boolean(b.isReferencePrice));
    });
    const best = sortedOffers[0];

    filtered.push({
      ...flight,
      offers: sortedOffers,
      bestPrice: best.priceOriginal,
      bestCurrency: best.currency,
      bestPriceRub: Number(best.priceBaseRub ?? best.priceOriginal),
    });
  }

  if (sortBy === 'price_asc') {
    return filtered.sort(
      (a, b) => a.bestPriceRub - b.bestPriceRub || (a.totalDurationMin || 0) - (b.totalDurationMin || 0)
    );
  }

  if (sortBy === 'duration_asc') {
    return filtered.sort(
      (a, b) => (a.totalDurationMin || 0) - (b.totalDurationMin || 0) || a.bestPriceRub - b.bestPriceRub
    );
  }

  return filtered.sort((a, b) => (b._score ?? 0) - (a._score ?? 0) || a.bestPriceRub - b.bestPriceRub);
}

export default function SearchResultsClient({
  locale: localeProp,
  origin,
  destination,
  departureDate,
  returnDate = '',
  adults = 1,
  travelClass = 'ECONOMY',
  refreshKey = '',
}) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).searchPage;

  const { isTma, telegramUserId, openPartnerLink } = useTelegram();
  const { formatConvertedPrice } = useCurrency();
  const [sortBy, setSortBy] = useState('smart_score');
  const [directOnly, setDirectOnly] = useState(false);
  const [withBaggage, setWithBaggage] = useState(false);
  const [paymentRegion, setPaymentRegion] = useState('');
  const [selectedTimeSlots, setSelectedTimeSlots] = useState([]);
  const [selectedAirlines, setSelectedAirlines] = useState([]);
  const [manualRefreshTick, setManualRefreshTick] = useState(0);
  const [rawFlights, setRawFlights] = useState([]);
  const [liveFallback, setLiveFallback] = useState(null);
  const [partnerComparisons, setPartnerComparisons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [streamStatus, setStreamStatus] = useState('');
  const [error, setError] = useState('');

  const sortOptions = useMemo(
    () => [
      { key: 'smart_score', label: dict.sortSmart },
      { key: 'price_asc', label: dict.sortCheapest },
      { key: 'duration_asc', label: dict.sortFastest },
    ],
    [dict.sortSmart, dict.sortCheapest, dict.sortFastest]
  );

  // Запрос к бэкенду отправляется при смене маршрута/дат/пассажиров ИЛИ при явном повторном запуске поиска
  useEffect(() => {
    if (!origin || !destination || !departureDate) {
      setLoading(false);
      setRawFlights([]);
      return;
    }

    let cancelled = false;
    const forceRefresh = Boolean(refreshKey) || manualRefreshTick > 0;
    setLoading(true);
    setError('');
    setLiveFallback(null);
    setPartnerComparisons([]);
    setStreamStatus(forceRefresh ? dict.statusRefreshing : dict.statusQuerying);

    const query = new URLSearchParams({
      origin,
      destination,
      departureDate,
      adults: String(adults),
      travelClass,
      sortBy: 'smart_score',
      pageSize: '50',
    });
    if (returnDate) query.set('returnDate', returnDate);
    if (forceRefresh) query.set('refresh', 'true');

    const runFallbackPost = async () => {
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (telegramUserId) headers['X-Telegram-User-Id'] = telegramUserId;

        const res = await fetch('/api/v1/search', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            origin,
            destination,
            departureDate,
            returnDate: returnDate || null,
            adults: Number(adults) || 1,
            travelClass,
            sortBy: 'smart_score',
            pageSize: 50,
            refresh: forceRefresh,
          }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error || dict.errSearchFailed);
          setRawFlights([]);
        } else {
          setRawFlights(Array.isArray(data.items) ? data.items : []);
          if (data.liveSearchRedirectUrl) {
            setLiveFallback({
              url: data.liveSearchRedirectUrl,
              label: data.liveSearchLabel || 'Aviasales',
              isWhiteLabel: Boolean(data.liveSearchIsWhiteLabel),
            });
          }
          setPartnerComparisons(Array.isArray(data.partnerComparisons) ? data.partnerComparisons : []);
          setStreamStatus('');
        }
      } catch {
        if (!cancelled) setError(dict.errServerUnavailable);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
      runFallbackPost();
      return () => {
        cancelled = true;
      };
    }

    let receivedAnyEvent = false;
    const es = new EventSource(`/api/v1/search/stream?${query.toString()}`);

    es.addEventListener('partial', (event) => {
      if (cancelled) return;
      receivedAnyEvent = true;
      try {
        const payload = JSON.parse(event.data);
        setRawFlights(Array.isArray(payload.items) ? payload.items : []);
        const doneCount = payload.meta?.completedProviders?.length || 1;
        const totalCount = payload.meta?.totalProviders || 1;
        setStreamStatus(
          payload.meta?.fromCache
            ? dict.statusCached
            : dict.statusProgress(doneCount, totalCount)
        );
      } catch {}
    });

    es.addEventListener('done', (event) => {
      if (cancelled) return;
      receivedAnyEvent = true;
      try {
        const donePayload = JSON.parse(event.data);
        if (donePayload?.liveSearchRedirectUrl) {
          setLiveFallback({
            url: donePayload.liveSearchRedirectUrl,
            label: donePayload.liveSearchLabel || 'Aviasales',
            isWhiteLabel: Boolean(donePayload.liveSearchIsWhiteLabel),
          });
        }
        if (Array.isArray(donePayload?.partnerComparisons)) {
          setPartnerComparisons(donePayload.partnerComparisons);
        }
      } catch {}
      setLoading(false);
      setStreamStatus('');
      es.close();
    });

    es.addEventListener('error', () => {
      es.close();
      if (cancelled) return;
      if (!receivedAnyEvent) {
        runFallbackPost();
      } else {
        setLoading(false);
        setStreamStatus('');
      }
    });

    return () => {
      cancelled = true;
      es.close();
    };
  }, [
    origin,
    destination,
    departureDate,
    returnDate,
    adults,
    travelClass,
    telegramUserId,
    refreshKey,
    manualRefreshTick,
    dict,
  ]);

  useEffect(() => {
    setSelectedAirlines([]);
  }, [origin, destination, departureDate, returnDate]);

  const availableAirlines = useMemo(() => extractAirlinesSummary(rawFlights), [rawFlights]);

  const flights = useMemo(
    () =>
      filterAndSortFlights(rawFlights, {
        directOnly,
        withBaggage,
        paymentRegion,
        selectedTimeSlots,
        selectedAirlines,
        sortBy,
      }),
    [rawFlights, directOnly, withBaggage, paymentRegion, selectedTimeSlots, selectedAirlines, sortBy]
  );

  const toggleTimeSlot = (slotKey) => {
    setSelectedTimeSlots((prev) =>
      prev.includes(slotKey) ? prev.filter((k) => k !== slotKey) : [...prev, slotKey]
    );
  };

  const toggleAirline = (code) => {
    setSelectedAirlines((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const hasActiveFilters =
    directOnly ||
    withBaggage ||
    Boolean(paymentRegion) ||
    selectedTimeSlots.length > 0 ||
    selectedAirlines.length > 0;

  const cheapestFoundRub = useMemo(() => {
    let min = null;
    for (const item of rawFlights || []) {
      const val = Number(item.bestPriceRub);
      if (Number.isFinite(val) && val > 0 && (min === null || val < min)) {
        min = val;
      }
    }
    return min;
  }, [rawFlights]);

  const renderPartnerComparisons = (placement) => {
    if (!partnerComparisons || partnerComparisons.length === 0) return null;
    return (
      <div className="partner-compare-bar">
        <span className="partner-compare-bar__title">{dict.compareAlsoTitle}</span>
        <div className="partner-compare-list">
          {partnerComparisons.map((partner) => {
            const label = locale === 'en' ? partner.labelEn : partner.labelRu;
            const badge = locale === 'en' ? partner.badgeEn : partner.badgeRu;
            return (
              <a
                key={partner.id}
                href={partner.redirectUrl}
                target="_blank"
                rel="nofollow sponsored noopener noreferrer"
                className="partner-compare-btn"
                onClick={(e) => {
                  trackGoal('partner_clickout', {
                    marketplace: partner.marketplace,
                    origin,
                    destination,
                    placement,
                    locale,
                  });
                  if (isTma) {
                    e.preventDefault();
                    openPartnerLink(partner.redirectUrl);
                  }
                }}
              >
                <span className="partner-compare-btn__label">
                  {dict.comparePartnerPrefix} {label} →
                </span>
                {badge && <span className="partner-compare-btn__badge">{badge}</span>}
              </a>
            );
          })}
        </div>
      </div>
    );
  };

  if (!origin || !destination || !departureDate) {
    return (
      <div className="card">
        <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{dict.emptyPrompt}</p>
      </div>
    );
  }

  return (
    <div className="grid-12">
      <aside className="col-12 col-lg-3">
        <div className="card filter-panel">
          <div>
            <h2 className="filter-group__title">{dict.filtersTitle}</h2>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={directOnly}
                onChange={(e) => setDirectOnly(e.target.checked)}
              />
              <span>{dict.directOnly}</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={withBaggage}
                onChange={(e) => setWithBaggage(e.target.checked)}
              />
              <span>{dict.withBaggage}</span>
            </label>
          </div>

          <div>
            <h3 className="filter-group__title">{dict.departureTimeTitle}</h3>
            <div className="time-slot-grid" role="group" aria-label={dict.departureTimeTitle}>
              {TIME_SLOTS.map((slot) => {
                const active = selectedTimeSlots.includes(slot.key);
                const localizedSlot = dict.timeSlots[slot.key] || slot;
                return (
                  <button
                    key={slot.key}
                    type="button"
                    aria-pressed={active}
                    className={`time-slot-btn${active ? ' time-slot-btn--active' : ''}`}
                    onClick={() => toggleTimeSlot(slot.key)}
                  >
                    <span className="time-slot-btn__label">{localizedSlot.label}</span>
                    <span className="time-slot-btn__range">{localizedSlot.range}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {availableAirlines.length > 1 && (
            <div>
              <h3 className="filter-group__title">
                {dict.airlinesTitle} ({availableAirlines.length})
              </h3>
              <div className="airline-filter-list">
                {availableAirlines.map((airline) => {
                  const checked = selectedAirlines.includes(airline.code);
                  return (
                    <label key={airline.code} className="checkbox-row airline-row">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAirline(airline.code)}
                      />
                      <AirlineLogo code={airline.code} name={airline.name} size={20} />
                      <span className="airline-row__name" title={airline.name}>
                        {airline.name}
                      </span>
                      {airline.minPriceRub ? (
                        <span className="airline-row__price">
                          {dict.fromPricePrefix}{' '}
                          {formatConvertedPrice(airline.minPriceRub, 'RUB', locale)}
                        </span>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <h3 className="filter-group__title">{dict.paymentTitle}</h3>
            <select
              className="field__select"
              aria-label={dict.paymentTitle}
              value={paymentRegion}
              onChange={(e) => setPaymentRegion(e.target.value)}
            >
              <option value="">{dict.paymentAny}</option>
              <option value="RU">{dict.paymentRu}</option>
              <option value="GLOBAL">{dict.paymentGlobal}</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn--secondary btn--sm btn--block"
              onClick={() => {
                setDirectOnly(false);
                setWithBaggage(false);
                setPaymentRegion('');
                setSelectedTimeSlots([]);
                setSelectedAirlines([]);
              }}
            >
              {dict.resetFilters}
            </button>
          )}
        </div>
      </aside>

      <section className="col-12 col-lg-9">
        <div className="disclosure-banner">
          {dict.disclosurePrefix}{' '}
          <strong>
            {origin} → {destination}
          </strong>{' '}
          {dict.disclosureOn} <strong>{formatShortDate(departureDate, locale)}</strong>
          {returnDate ? ` – ${formatShortDate(returnDate, locale)}` : ''}. {dict.disclosureTail}
        </div>

        <NearbyDatesStrip
          locale={locale}
          origin={origin}
          destination={destination}
          departureDate={departureDate}
          returnDate={returnDate}
          adults={adults}
          travelClass={travelClass}
          directOnly={directOnly}
        />

        <PriceAlertWidget
          locale={locale}
          origin={origin}
          destination={destination}
          departureDate={departureDate}
          bestPriceRub={cheapestFoundRub}
        />

        <div className="results-toolbar">
          <div className="sort-tabs" role="tablist" aria-label={dict.filtersTitle} style={{ marginBottom: 0 }}>
            {sortOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={sortBy === opt.key}
                className={`sort-tab${sortBy === opt.key ? ' sort-tab--active' : ''}`}
                onClick={() => setSortBy(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={loading}
            onClick={() => setManualRefreshTick((n) => n + 1)}
          >
            {loading ? dict.refreshingBtn : dict.refreshBtn}
          </button>
        </div>

        {!loading && rawFlights.length > 0 && (
          <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
            {dict.shownPrefix} {flights.length} {dict.shownOf} {rawFlights.length} {dict.shownSuffix}
          </p>
        )}

        {streamStatus && (
          <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
            {streamStatus}
          </p>
        )}

        {error && (
          <div className="card" style={{ borderColor: 'var(--accent-red)', color: 'var(--accent-red)' }}>
            {error}
          </div>
        )}

        {loading && rawFlights.length === 0 ? (
          <div className="flight-list">
            <div className="skeleton" />
            <div className="skeleton" />
            <div className="skeleton" />
          </div>
        ) : flights.length === 0 && !error ? (
          <div className="card">
            <h3 style={{ margin: '0 0 8px' }}>{dict.noCacheTitle}</h3>
            <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)' }}>{dict.noCacheText}</p>
            {liveFallback?.url && (
              <a
                href={liveFallback.url}
                target="_blank"
                rel="nofollow sponsored noopener noreferrer"
                className="btn btn--primary"
                onClick={(e) => {
                  trackGoal('whitelabel_clickout', {
                    origin,
                    destination,
                    isWhiteLabel: Boolean(liveFallback.isWhiteLabel),
                    placement: 'empty_state',
                    locale,
                  });
                  if (isTma) {
                    e.preventDefault();
                    openPartnerLink(liveFallback.url);
                  }
                }}
              >
                {dict.showAllLiveBtn} ({liveFallback.label}) →
              </a>
            )}
            {renderPartnerComparisons('empty_state')}
          </div>
        ) : (
          <>
            <div className="flight-list">
              {flights.map((flight) => (
                <FlightCard key={flight.flightHash} flight={flight} locale={locale} />
              ))}
            </div>

            {!loading && (liveFallback?.url || partnerComparisons.length > 0) && (
              <div className="card live-fallback-card live-fallback-card--stacked">
                {liveFallback?.url && (
                  <div className="live-fallback-card__top">
                    <div>
                      <h3 className="live-fallback-card__title">
                        {dict.liveFallbackTitlePrefix} {formatShortDate(departureDate, locale)}?
                      </h3>
                      <p className="live-fallback-card__text">{dict.liveFallbackText}</p>
                    </div>
                    <a
                      href={liveFallback.url}
                      target="_blank"
                      rel="nofollow sponsored noopener noreferrer"
                      className="btn btn--primary"
                      style={{ flexShrink: 0 }}
                      onClick={(e) => {
                        trackGoal('whitelabel_clickout', {
                          origin,
                          destination,
                          isWhiteLabel: Boolean(liveFallback.isWhiteLabel),
                          placement: 'results_footer',
                          locale,
                        });
                        if (isTma) {
                          e.preventDefault();
                          openPartnerLink(liveFallback.url);
                        }
                      }}
                    >
                      {dict.liveFallbackBtn} ({liveFallback.label}) →
                    </a>
                  </div>
                )}
                {renderPartnerComparisons('results_footer')}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
