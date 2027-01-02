'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { formatShortDate } from '../lib/formatters.js';
import { useCurrency } from './CurrencyProvider.jsx';
import { getLocaleFromPathname, localizePath } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

function getSurroundingDates(centerIso, radius = 3) {
  const match = String(centerIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return [];

  const baseMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const todayIso = new Date().toISOString().slice(0, 10);
  const dates = [];

  for (let delta = -radius; delta <= radius; delta += 1) {
    const dt = new Date(baseMs + delta * 86400_000);
    const iso = dt.toISOString().slice(0, 10);
    if (iso >= todayIso || iso === centerIso) {
      dates.push(iso);
    }
  }
  return dates;
}

export default function NearbyDatesStrip({
  locale: localeProp,
  origin,
  destination,
  departureDate,
  returnDate = '',
  adults = 1,
  travelClass = 'ECONOMY',
  directOnly = false,
}) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).searchPage;
  const { formatConvertedPrice } = useCurrency();
  const [priceByDate, setPriceByDate] = useState({});
  const [loading, setLoading] = useState(false);

  const surroundingDates = useMemo(() => getSurroundingDates(departureDate, 3), [departureDate]);

  useEffect(() => {
    if (!origin || !destination || surroundingDates.length === 0) return;

    let cancelled = false;
    setLoading(true);

    const uniqueMonths = Array.from(new Set(surroundingDates.map((d) => d.slice(0, 7))));

    Promise.all(
      uniqueMonths.map(async (month) => {
        try {
          const res = await fetch(
            `/api/v1/calendar?origin=${origin}&destination=${destination}&month=${month}&direct=${directOnly}`
          );
          if (!res.ok) return [];
          const data = await res.json();
          return Array.isArray(data.days) ? data.days : [];
        } catch {
          return [];
        }
      })
    )
      .then((monthArrays) => {
        if (cancelled) return;
        const map = {};
        for (const day of monthArrays.flat()) {
          if (day?.date && day?.price > 0) {
            map[day.date] = { price: day.price, currency: day.currency || 'RUB' };
          }
        }
        setPriceByDate(map);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [origin, destination, directOnly, surroundingDates]);

  if (surroundingDates.length === 0) return null;

  const availablePrices = surroundingDates
    .map((d) => priceByDate[d]?.price)
    .filter((p) => typeof p === 'number' && p > 0);
  const minPrice = availablePrices.length > 0 ? Math.min(...availablePrices) : null;

  return (
    <div className="nearby-strip" aria-label={dict.nearbyTitle}>
      <div className="nearby-strip__header">
        <span>{dict.nearbyTitle}</span>
        {loading && <span className="nearby-strip__hint">{dict.nearbyUpdating}</span>}
      </div>

      <div className="nearby-strip__grid">
        {surroundingDates.map((date) => {
          const info = priceByDate[date];
          const isCurrent = date === departureDate;
          const isCheapest = Boolean(minPrice && info && info.price === minPrice);

          const params = new URLSearchParams({
            origin,
            destination,
            departureDate: date,
            adults: String(adults),
            travelClass,
          });
          if (returnDate && returnDate >= date) {
            params.set('returnDate', returnDate);
          }

          return (
            <Link
              key={date}
              href={`${localizePath('/search', locale)}?${params.toString()}`}
              prefetch={false}
              rel="nofollow"
              className={`nearby-day${isCurrent ? ' nearby-day--active' : ''}${isCheapest ? ' nearby-day--best' : ''}`}
            >
              <span className="nearby-day__date">{formatShortDate(date, locale)}</span>
              <span className="nearby-day__price">
                {info ? formatConvertedPrice(info.price, info.currency, locale) : '—'}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
