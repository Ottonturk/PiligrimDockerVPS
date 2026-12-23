'use client';

import { useEffect, useMemo, useState } from 'react';
import FlightCard from './FlightCard.jsx';
import NearbyDatesStrip from './NearbyDatesStrip.jsx';
import PriceAlertWidget from './PriceAlertWidget.jsx';
import { formatPrice, formatShortDate } from '../lib/formatters.js';
import { useTelegram } from './TelegramProvider.jsx';
import { trackGoal } from '../lib/analytics.js';
import {
  TIME_SLOTS,
  extractAirlinesSummary,
  getFlightDepartureTimeSlot,
  getFlightPrimaryAirline,
} from '../lib/uxHelpers.js';

const SORT_OPTIONS = [
  { key: 'smart_score', label: 'Оптимальные' },
  { key: 'price_asc', label: 'Сначала дешёвые' },
  { key: 'duration_asc', label: 'Сначала быстрые' },
];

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

    const sortedOffers = [...offers].sort(
      (a, b) => Number(a.priceBaseRub ?? a.priceOriginal) - Number(b.priceBaseRub ?? b.priceOriginal)
    );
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

  // smart_score — используем серверный _score или рассчитываем локально
  return filtered.sort((a, b) => (b._score ?? 0) - (a._score ?? 0) || a.bestPriceRub - b.bestPriceRub);
}

export default function SearchResultsClient({
  origin,
  destination,
  departureDate,
  returnDate = '',
  adults = 1,
  travelClass = 'ECONOMY',
  refreshKey = '',
}) {
  const { isTma, telegramUserId, openPartnerLink } = useTelegram();
  const [sortBy, setSortBy] = useState('smart_score');
  const [directOnly, setDirectOnly] = useState(false);
  const [withBaggage, setWithBaggage] = useState(false);
  const [paymentRegion, setPaymentRegion] = useState('');
  const [selectedTimeSlots, setSelectedTimeSlots] = useState([]);
  const [selectedAirlines, setSelectedAirlines] = useState([]);
  const [manualRefreshTick, setManualRefreshTick] = useState(0);
  const [rawFlights, setRawFlights] = useState([]);
  const [liveFallback, setLiveFallback] = useState(null);
  const [loading, setLoading] = useState(true);
  const [streamStatus, setStreamStatus] = useState('');
  const [error, setError] = useState('');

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
    setStreamStatus(
      forceRefresh ? 'Обновляем выдачу у партнёров...' : 'Опрашиваем подключённых партнёров...'
    );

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
          setError(data.error || 'Не удалось выполнить поиск рейсов.');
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
          setStreamStatus('');
        }
      } catch {
        if (!cancelled) setError('Сервер поиска временно недоступен. Попробуйте обновить страницу.');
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
            ? 'Загружено из кэша'
            : `Получены данные (${doneCount} из ${totalCount} источников)...`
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
  }, [origin, destination, departureDate, returnDate, adults, travelClass, telegramUserId, refreshKey, manualRefreshTick]);

  // При смене маршрута или дат сбрасываем выбранные авиакомпании (чтобы фильтр прошлого маршрута не скрывал новую выдачу)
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

  if (!origin || !destination || !departureDate) {
    return (
      <div className="card">
        <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
          Укажите маршрут и дату вылета в форме выше, чтобы сравнить предложения партнёров.
        </p>
      </div>
    );
  }

  return (
    <div className="grid-12">
      <aside className="col-12 col-lg-3">
        <div className="card filter-panel">
          <div>
            <h2 className="filter-group__title">Фильтры рейсов</h2>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={directOnly}
                onChange={(e) => setDirectOnly(e.target.checked)}
              />
              <span>Только прямые рейсы</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={withBaggage}
                onChange={(e) => setWithBaggage(e.target.checked)}
              />
              <span>Только с багажом</span>
            </label>
          </div>

          <div>
            <h3 className="filter-group__title">Время вылета</h3>
            <div className="time-slot-grid" role="group" aria-label="Фильтр по времени вылета">
              {TIME_SLOTS.map((slot) => {
                const active = selectedTimeSlots.includes(slot.key);
                return (
                  <button
                    key={slot.key}
                    type="button"
                    aria-pressed={active}
                    className={`time-slot-btn${active ? ' time-slot-btn--active' : ''}`}
                    onClick={() => toggleTimeSlot(slot.key)}
                  >
                    <span className="time-slot-btn__label">{slot.label}</span>
                    <span className="time-slot-btn__range">{slot.range}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {availableAirlines.length > 1 && (
            <div>
              <h3 className="filter-group__title">Авиакомпании ({availableAirlines.length})</h3>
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
                      <span className="airline-row__name" title={airline.name}>
                        {airline.name}
                      </span>
                      {airline.minPriceRub ? (
                        <span className="airline-row__price">
                          от {formatPrice(airline.minPriceRub, 'RUB')}
                        </span>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <h3 className="filter-group__title">Способ оплаты</h3>
            <select
              className="field__select"
              aria-label="Способ оплаты"
              value={paymentRegion}
              onChange={(e) => setPaymentRegion(e.target.value)}
            >
              <option value="">Любые карты</option>
              <option value="RU">Российские карты (Мир / РФ)</option>
              <option value="GLOBAL">Зарубежные карты (Global)</option>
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
              Сбросить фильтры
            </button>
          )}
        </div>
      </aside>

      <section className="col-12 col-lg-9">
        <div className="disclosure-banner">
          Выдача по маршруту <strong>{origin} → {destination}</strong> на{' '}
          <strong>{formatShortDate(departureDate)}</strong>
          {returnDate ? ` – ${formatShortDate(returnDate)}` : ''}. Окончательная цена и наличие
          подтверждаются на сайте выбранного партнёра — мы не берём комиссию.
        </div>

        <NearbyDatesStrip
          origin={origin}
          destination={destination}
          departureDate={departureDate}
          returnDate={returnDate}
          adults={adults}
          travelClass={travelClass}
          directOnly={directOnly}
        />

        <PriceAlertWidget
          origin={origin}
          destination={destination}
          departureDate={departureDate}
          bestPriceRub={cheapestFoundRub}
        />

        <div className="results-toolbar">
          <div className="sort-tabs" role="tablist" aria-label="Сортировка билетов" style={{ marginBottom: 0 }}>
            {SORT_OPTIONS.map((opt) => (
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
            {loading ? 'Обновляем...' : '↻ Обновить выдачу'}
          </button>
        </div>

        {!loading && rawFlights.length > 0 && (
          <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
            Показано {flights.length} из {rawFlights.length} найденных рейсов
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
            <h3 style={{ margin: '0 0 8px' }}>В быстром кэше подходящих рейсов не нашлось</h3>
            <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)' }}>
              Попробуйте отключить часть фильтров, выбрать соседнюю дату в полосе выше или откройте
              полный живой поиск всех авиакомпаний на эту дату.
            </p>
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
                  });
                  if (isTma) {
                    e.preventDefault();
                    openPartnerLink(liveFallback.url);
                  }
                }}
              >
                Показать все живые рейсы ({liveFallback.label}) →
              </a>
            )}
          </div>
        ) : (
          <>
            <div className="flight-list">
              {flights.map((flight) => (
                <FlightCard key={flight.flightHash} flight={flight} />
              ))}
            </div>

            {!loading && liveFallback?.url && (
              <div className="card live-fallback-card">
                <div>
                  <h3 className="live-fallback-card__title">
                    Нужно больше рейсов и все авиакомпании на {formatShortDate(departureDate)}?
                  </h3>
                  <p className="live-fallback-card__text">
                    Выше показаны лучшие найденные в быстром кэше тарифы. Откройте полный живой
                    поиск, чтобы увидеть все доступные вылеты, стыковки и наличие мест в реальном
                    времени — без наценок и комиссий.
                  </p>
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
                    });
                    if (isTma) {
                      e.preventDefault();
                      openPartnerLink(liveFallback.url);
                    }
                  }}
                >
                  Все живые рейсы ({liveFallback.label}) →
                </a>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
