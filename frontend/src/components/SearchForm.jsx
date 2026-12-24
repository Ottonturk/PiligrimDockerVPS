'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getDefaultSearchDate } from '../lib/formatters.js';
import { trackGoal } from '../lib/analytics.js';
import { saveRecentSearch } from '../lib/uxHelpers.js';
import { getLocaleFromPathname, localizePath } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

function getLocationDisplayName(loc, locale) {
  if (locale === 'en') {
    return loc.nameEn || loc.nameRu || loc.code;
  }
  return loc.nameRu || loc.nameEn || loc.code;
}

function getLocationMeta(loc, locale) {
  if (locale === 'en') {
    const cityPart = loc.cityEn ? `${loc.cityEn}, ` : '';
    const countryPart = loc.countryEn || loc.countryCode || loc.countryRu || '';
    return `${cityPart}${countryPart}`.trim();
  }
  return `${loc.cityRu ? `${loc.cityRu}, ` : ''}${loc.countryRu || ''}`.trim();
}

function LocationField({ id, label, value, code, locale, onSelect, onTextChange, placeholder }) {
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
          {suggestions.map((loc) => {
            const displayName = getLocationDisplayName(loc, locale);
            const metaText = getLocationMeta(loc, locale);
            return (
              <li key={loc.code} role="option">
                <button
                  type="button"
                  className="autocomplete-item"
                  onClick={() => {
                    onSelect(loc, displayName);
                    setOpen(false);
                  }}
                >
                  <span>
                    <strong>{displayName}</strong>
                    {metaText && <span className="autocomplete-item__meta"> {metaText}</span>}
                  </span>
                  <span className="autocomplete-item__code">{loc.code}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function SearchForm({
  locale: localeProp,
  initialOrigin = 'MOW',
  initialOriginLabel = '',
  initialDestination = 'IST',
  initialDestinationLabel = '',
  initialDepartureDate = '',
  initialReturnDate = '',
  initialAdults = 1,
  initialTravelClass = 'ECONOMY',
}) {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).searchForm;

  const resolvedInitialOriginLabel =
    initialOriginLabel || (initialOrigin === 'MOW' ? dict.defaultOriginLabel : initialOrigin);
  const resolvedInitialDestLabel =
    initialDestinationLabel || (initialDestination === 'IST' ? dict.defaultDestLabel : initialDestination);

  const [originCode, setOriginCode] = useState(initialOrigin);
  const [originText, setOriginText] = useState(resolvedInitialOriginLabel);
  const [destCode, setDestCode] = useState(initialDestination);
  const [destText, setDestText] = useState(resolvedInitialDestLabel);
  const [departureDate, setDepartureDate] = useState(initialDepartureDate || getDefaultSearchDate(14));
  const [returnDate, setReturnDate] = useState(initialReturnDate || '');
  const [adults, setAdults] = useState(Number(initialAdults) || 1);
  const [travelClass, setTravelClass] = useState(initialTravelClass || 'ECONOMY');
  const [error, setError] = useState('');

  // Синхронизируем поля формы при навигации (например, при смене языка или клике по соседней дате ±3 дня)
  useEffect(() => {
    if (initialOrigin) {
      setOriginCode(initialOrigin);
      setOriginText(resolvedInitialOriginLabel);
    }
  }, [initialOrigin, resolvedInitialOriginLabel]);

  useEffect(() => {
    if (initialDestination) {
      setDestCode(initialDestination);
      setDestText(resolvedInitialDestLabel);
    }
  }, [initialDestination, resolvedInitialDestLabel]);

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
      setError(dict.errInvalidIata);
      return;
    }
    if (origin === destination) {
      setError(dict.errSameCity);
      return;
    }
    if (!departureDate) {
      setError(dict.errNoDate);
      return;
    }
    if (returnDate && returnDate < departureDate) {
      setError(dict.errReturnBeforeDep);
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
      locale,
    });

    router.push(`${localizePath('/search', locale)}?${params.toString()}`);
  };

  const formatAdultsOption = (n) => {
    const cabin = travelClass === 'BUSINESS' ? dict.classBusiness : dict.classEconomy;
    if (locale === 'en') {
      return `${n} ${n === 1 ? 'adult' : 'adults'} · ${cabin}`;
    }
    return `${n} ${dict.adultShort} · ${cabin}`;
  };

  return (
    <form className="search-form" onSubmit={handleSubmit} noValidate>
      <div className="search-form__grid">
        <LocationField
          id="origin-input"
          label={dict.originLabel}
          value={originText}
          code={originCode}
          locale={locale}
          placeholder={dict.originPlaceholder}
          onTextChange={(val) => {
            setOriginText(val);
            const upper = val.trim().toUpperCase();
            setOriginCode(/^[A-Z]{3}$/.test(upper) ? upper : '');
          }}
          onSelect={(loc, displayName) => {
            setOriginCode(loc.code);
            setOriginText(displayName);
          }}
        />

        <button
          type="button"
          className="swap-btn"
          title={dict.swapTitle}
          aria-label={dict.swapTitle}
          onClick={handleSwap}
        >
          ⇄
        </button>

        <LocationField
          id="destination-input"
          label={dict.destLabel}
          value={destText}
          code={destCode}
          locale={locale}
          placeholder={dict.destPlaceholder}
          onTextChange={(val) => {
            setDestText(val);
            const upper = val.trim().toUpperCase();
            setDestCode(/^[A-Z]{3}$/.test(upper) ? upper : '');
          }}
          onSelect={(loc, displayName) => {
            setDestCode(loc.code);
            setDestText(displayName);
          }}
        />

        <div className="field">
          <div className="field__label-row">
            <label className="field__label" htmlFor="departure-date">
              {dict.departureLabel}
            </label>
            {departureDate && (
              <button
                type="button"
                className="field__clear-link"
                aria-label={dict.clearDepAria}
                onClick={() => setDepartureDate('')}
              >
                {dict.clear}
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
                title={dict.clearDepAria}
                aria-label={dict.clearDepAria}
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
              {returnDate ? dict.returnLabelFilled : dict.returnLabelEmpty}
            </label>
            {returnDate && (
              <button
                type="button"
                className="field__clear-link"
                aria-label={dict.clearRetAria}
                onClick={() => setReturnDate('')}
              >
                {dict.clear}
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
                title={dict.clearRetTitle}
                aria-label={dict.clearRetAria}
                onClick={() => setReturnDate('')}
              >
                ×
              </button>
            )}
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="adults-select">
            {dict.passengersLabel}
          </label>
          <select
            id="adults-select"
            className="field__select"
            value={adults}
            onChange={(e) => setAdults(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {formatAdultsOption(n)}
              </option>
            ))}
          </select>
        </div>

        <button type="submit" className="btn btn--primary">
          {dict.submitBtn}
        </button>
      </div>

      {error && <p className="search-form__error" role="alert">{error}</p>}
    </form>
  );
}
