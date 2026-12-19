'use client';

import { useEffect, useMemo, useState } from 'react';
import FlightCard from './FlightCard.jsx';
import NearbyDatesStrip from './NearbyDatesStrip.jsx';
import { formatShortDate } from '../lib/formatters.js';
import { useTelegram } from './TelegramProvider.jsx';

const SORT_OPTIONS = [
  { key: 'smart_score', label: 'Оптимальные' },
  { key: 'price_asc', label: 'Сначала дешёвые' },
  { key: 'duration_asc', label: 'Сначала быстрые' },
];

/**
 * Мгновенная клиентская фильтрация и сортировка уже загруженных карточек рейсов
 * (без повторных запросов в API и без траты лимитов при переключении фильтров).
 */
function filterAndSortFlights(rawFlights, { directOnly, withBaggage, paymentRegion, sortBy }) {
  const filtered = [];

  for (const flight of rawFlights || []) {
    if (directOnly && Number(flight.maxStops || 0) > 0) continue;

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
  const { telegramUserId } = useTelegram();
  const [sortBy, setSortBy] = useState('smart_score');
  const [directOnly, setDirectOnly] = useState(false);
  const [withBaggage, setWithBaggage] = useState(false);
  const [paymentRegion, setPaymentRegion] = useState('');
  const [manualRefreshTick, setManualRefreshTick] = useState(0);
  const [rawFlights, setRawFlights] = useState([]);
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

    es.addEventListener('done', () => {
      if (cancelled) return;
      receivedAnyEvent = true;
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

  const flights = useMemo(
    () => filterAndSortFlights(rawFlights, { directOnly, withBaggage, paymentRegion, sortBy }),
    [rawFlights, directOnly, withBaggage, paymentRegion, sortBy]
  );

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

          {(directOnly || withBaggage || paymentRegion) && (
            <button
              type="button"
              className="btn btn--secondary btn--sm btn--block"
              onClick={() => {
                setDirectOnly(false);
                setWithBaggage(false);
                setPaymentRegion('');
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
            <h3 style={{ margin: '0 0 8px' }}>Подходящих рейсов не найдено</h3>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              Попробуйте отключить часть фильтров (например, «Только с багажом» или «Только прямые»)
              или выбрать соседнюю дату в полосе выше.
            </p>
          </div>
        ) : (
          <div className="flight-list">
            {flights.map((flight) => (
              <FlightCard key={flight.flightHash} flight={flight} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
