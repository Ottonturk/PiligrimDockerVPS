'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getDefaultSearchDate } from '../lib/formatters.js';
import { trackGoal } from '../lib/analytics.js';
import { saveRecentSearch } from '../lib/uxHelpers.js';

function LocationField({ id, label, value, code, onSelect, onTextChange, placeholder }) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const timerRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const fetchSuggestions = (q) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/locations?q=${encodeURIComponent(q)}&limit=7`);
        if (!res.ok) return;
        const data = await res.json();
        setSuggestions(Array.isArray(data.items) ? data.items : []);
      } catch {
        setSuggestions([]);
      }
    }, 180);
  };

  return (
    <div className="field" ref={containerRef}>
      <label className="field__label" htmlFor={id}>
        {label} {code ? `(${code})` : ''}
      </label>
      <input
        id={id}
        type="text"
        className="field__input"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => {
          setOpen(true);
          fetchSuggestions(value);
        }}
        onChange={(e) => {
          const nextVal = e.target.value;
          onTextChange(nextVal);
          setOpen(true);
          fetchSuggestions(nextVal);
        }}
      />
      {open && suggestions.length > 0 && (
        <ul className="autocomplete-list" role="listbox">
          {suggestions.map((loc) => (
            <li key={loc.code} role="option">
              <button
                type="button"
                className="autocomplete-item"
                onClick={() => {
                  onSelect(loc);
                  setOpen(false);
                }}
              >
                <span>
                  <strong>{loc.nameRu}</strong>
                  <span className="autocomplete-item__meta">
                    {' '}
                    {loc.cityRu ? `${loc.cityRu}, ` : ''}
                    {loc.countryRu}
                  </span>
                </span>
                <span className="autocomplete-item__code">{loc.code}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SearchForm({
  initialOrigin = 'MOW',
  initialOriginLabel = 'Москва',
  initialDestination = 'IST',
  initialDestinationLabel = 'Стамбул',
  initialDepartureDate = '',
  initialReturnDate = '',
  initialAdults = 1,
  initialTravelClass = 'ECONOMY',
}) {
  const router = useRouter();
  const [originCode, setOriginCode] = useState(initialOrigin);
  const [originText, setOriginText] = useState(initialOriginLabel || initialOrigin);
  const [destCode, setDestCode] = useState(initialDestination);
  const [destText, setDestText] = useState(initialDestinationLabel || initialDestination);
  const [departureDate, setDepartureDate] = useState(initialDepartureDate || getDefaultSearchDate(14));
  const [returnDate, setReturnDate] = useState(initialReturnDate || '');
  const [adults, setAdults] = useState(Number(initialAdults) || 1);
  const [travelClass, setTravelClass] = useState(initialTravelClass || 'ECONOMY');
  const [error, setError] = useState('');

  // Синхронизируем поля формы при навигации (например, при клике по соседней дате ±3 дня)
  useEffect(() => {
    if (initialOrigin) {
      setOriginCode(initialOrigin);
      setOriginText(initialOriginLabel || initialOrigin);
    }
  }, [initialOrigin, initialOriginLabel]);

  useEffect(() => {
    if (initialDestination) {
      setDestCode(initialDestination);
      setDestText(initialDestinationLabel || initialDestination);
    }
  }, [initialDestination, initialDestinationLabel]);

  useEffect(() => {
    if (initialDepartureDate) {
      setDepartureDate(initialDepartureDate);
    }
  }, [initialDepartureDate]);

  useEffect(() => {
    setReturnDate(initialReturnDate || '');
  }, [initialReturnDate]);

  const handleSwap = () => {
    setOriginCode(destCode);
    setOriginText(destText);
    setDestCode(originCode);
    setDestText(originText);
  };

  const resolveIata = (code, text) => {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(cleanCode)) return cleanCode;
    const match = String(text || '').trim().toUpperCase().match(/\b([A-Z]{3})\b/);
    return match ? match[1] : '';
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    const origin = resolveIata(originCode, originText);
    const destination = resolveIata(destCode, destText);

    if (!origin || !destination) {
      setError('Выберите город вылета и прилёта из списка подсказок или укажите 3-буквенный IATA-код (например, MOW, IST).');
      return;
    }
    if (origin === destination) {
      setError('Город вылета и город прилёта должны отличаться.');
      return;
    }
    if (!departureDate) {
      setError('Выберите дату вылета.');
      return;
    }
    if (returnDate && returnDate < departureDate) {
      setError('Дата обратного вылета не может быть раньше даты вылета туда.');
      return;
    }

    const params = new URLSearchParams({
      origin,
      destination,
      departureDate,
      adults: String(adults),
      travelClass,
      // Уникальный маркер запуска позволяет повторно запускать поиск по кнопке «Найти билеты» с теми же параметрами
      _r: String(Date.now()),
    });
    if (returnDate) params.set('returnDate', returnDate);

    saveRecentSearch({
      origin,
      originLabel: originText || origin,
      destination,
      destinationLabel: destText || destination,
      departureDate,
      returnDate,
      adults: Number(adults) || 1,
      travelClass,
    });

    trackGoal('flight_search', {
      origin,
      destination,
      hasReturn: Boolean(returnDate),
      adults: Number(adults) || 1,
    });

    router.push(`/search?${params.toString()}`);
  };

  return (
    <form className="search-form" onSubmit={handleSubmit} noValidate>
      <div className="search-form__grid">
        <LocationField
          id="origin-input"
          label="Откуда"
          value={originText}
          code={originCode}
          placeholder="Город или IATA (MOW)"
          onTextChange={(val) => {
            setOriginText(val);
            const upper = val.trim().toUpperCase();
            setOriginCode(/^[A-Z]{3}$/.test(upper) ? upper : '');
          }}
          onSelect={(loc) => {
            setOriginCode(loc.code);
            setOriginText(loc.nameRu);
          }}
        />

        <button
          type="button"
          className="swap-btn"
          title="Поменять направления местами"
          aria-label="Поменять город вылета и прилёта местами"
          onClick={handleSwap}
        >
          ⇄
        </button>

        <LocationField
          id="destination-input"
          label="Куда"
          value={destText}
          code={destCode}
          placeholder="Город или IATA (IST)"
          onTextChange={(val) => {
            setDestText(val);
            const upper = val.trim().toUpperCase();
            setDestCode(/^[A-Z]{3}$/.test(upper) ? upper : '');
          }}
          onSelect={(loc) => {
            setDestCode(loc.code);
            setDestText(loc.nameRu);
          }}
        />

        <div className="field">
          <div className="field__label-row">
            <label className="field__label" htmlFor="departure-date">
              Туда
            </label>
            {departureDate && (
              <button
                type="button"
                className="field__clear-link"
                aria-label="Очистить дату вылета туда"
                onClick={() => setDepartureDate('')}
              >
                Очистить
              </button>
            )}
          </div>
          <div className="date-field-wrap">
            <input
              id="departure-date"
              type="date"
              className="field__input date-field-wrap__input"
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setDepartureDate('');
              }}
              required
            />
            {departureDate && (
              <button
                type="button"
                className="date-clear-btn"
                title="Очистить дату вылета"
                aria-label="Очистить дату вылета"
                onClick={() => setDepartureDate('')}
              >
                ×
              </button>
            )}
          </div>
        </div>

        <div className="field">
          <div className="field__label-row">
            <label className="field__label" htmlFor="return-date">
              {returnDate ? 'Обратно' : 'Обратно (необяз.)'}
            </label>
            {returnDate && (
              <button
                type="button"
                className="field__clear-link"
                aria-label="Очистить обратную дату"
                onClick={() => setReturnDate('')}
              >
                Очистить
              </button>
            )}
          </div>
          <div className="date-field-wrap">
            <input
              id="return-date"
              type="date"
              className="field__input date-field-wrap__input"
              value={returnDate}
              min={departureDate || undefined}
              onChange={(e) => setReturnDate(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setReturnDate('');
              }}
            />
            {returnDate && (
              <button
                type="button"
                className="date-clear-btn"
                title="Убрать обратную дату (в одну сторону)"
                aria-label="Убрать обратную дату"
                onClick={() => setReturnDate('')}
              >
                ×
              </button>
            )}
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="adults-select">
            Пассажиры
          </label>
          <select
            id="adults-select"
            className="field__select"
            value={adults}
            onChange={(e) => setAdults(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n} взр. · {travelClass === 'BUSINESS' ? 'Бизнес' : 'Эконом'}
              </option>
            ))}
          </select>
        </div>

        <button type="submit" className="btn btn--primary">
          Найти билеты
        </button>
      </div>

      {error && <p className="search-form__error" role="alert">{error}</p>}
    </form>
  );
}
