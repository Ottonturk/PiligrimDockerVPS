'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { formatShortDate } from '../lib/formatters.js';
import { clearRecentSearches, loadRecentSearches, removeRecentSearch } from '../lib/uxHelpers.js';
import { trackGoal } from '../lib/analytics.js';
import { getLocaleFromPathname, localizePath } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

export default function RecentSearchesBar({ locale: localeProp }) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).recentSearches;
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(loadRecentSearches());
  }, []);

  if (items.length === 0) {
    return null;
  }

  return (
    <div className="recent-searches" aria-label={dict.title}>
      <div className="recent-searches__header">
        <span className="recent-searches__title">{dict.title}</span>
        <button
          type="button"
          className="recent-searches__clear"
          onClick={() => {
            clearRecentSearches();
            setItems([]);
          }}
        >
          {dict.clear}
        </button>
      </div>

      <div className="recent-searches__list">
        {items.map((item) => {
          const params = new URLSearchParams({
            origin: item.origin,
            destination: item.destination,
            departureDate: item.departureDate,
            adults: String(item.adults || 1),
            travelClass: item.travelClass || 'ECONOMY',
          });
          if (item.returnDate) params.set('returnDate', item.returnDate);

          const dateLabel = item.returnDate
            ? `${formatShortDate(item.departureDate, locale)} – ${formatShortDate(item.returnDate, locale)}`
            : formatShortDate(item.departureDate, locale);

          const adultsNum = item.adults || 1;
          const adultsLabel =
            locale === 'en'
              ? `${adultsNum} ${adultsNum === 1 ? 'adult' : 'adults'}`
              : `${adultsNum} ${dict.adultShort}`;

          return (
            <div key={item.id} className="recent-chip">
              <Link
                href={`${localizePath('/search', locale)}?${params.toString()}`}
                className="recent-chip__link"
                onClick={() => {
                  trackGoal('flight_search', {
                    origin: item.origin,
                    destination: item.destination,
                    hasReturn: Boolean(item.returnDate),
                    adults: adultsNum,
                    source: 'recent_searches',
                    locale,
                  });
                }}
              >
                <span className="recent-chip__route">
                  {item.originLabel} → {item.destinationLabel}
                </span>
                <span className="recent-chip__meta">
                  {dateLabel} · {adultsLabel}
                </span>
              </Link>
              <button
                type="button"
                className="recent-chip__remove"
                aria-label={`${dict.removeTitle}: ${item.originLabel} — ${item.destinationLabel}`}
                title={dict.removeTitle}
                onClick={() => setItems(removeRecentSearch(item.id))}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
