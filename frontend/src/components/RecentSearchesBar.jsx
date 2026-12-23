'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatShortDate } from '../lib/formatters.js';
import { clearRecentSearches, loadRecentSearches, removeRecentSearch } from '../lib/uxHelpers.js';
import { trackGoal } from '../lib/analytics.js';

export default function RecentSearchesBar() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(loadRecentSearches());
  }, []);

  if (items.length === 0) {
    return null;
  }

  return (
    <div className="recent-searches" aria-label="Недавние поиски">
      <div className="recent-searches__header">
        <span className="recent-searches__title">Недавние поиски</span>
        <button
          type="button"
          className="recent-searches__clear"
          onClick={() => {
            clearRecentSearches();
            setItems([]);
          }}
        >
          Очистить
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
            ? `${formatShortDate(item.departureDate)} – ${formatShortDate(item.returnDate)}`
            : formatShortDate(item.departureDate);

          return (
            <div key={item.id} className="recent-chip">
              <Link
                href={`/search?${params.toString()}`}
                className="recent-chip__link"
                onClick={() => {
                  trackGoal('flight_search', {
                    origin: item.origin,
                    destination: item.destination,
                    hasReturn: Boolean(item.returnDate),
                    adults: item.adults || 1,
                    source: 'recent_searches',
                  });
                }}
              >
                <span className="recent-chip__route">
                  {item.originLabel} → {item.destinationLabel}
                </span>
                <span className="recent-chip__meta">
                  {dateLabel} · {item.adults || 1} взр.
                </span>
              </Link>
              <button
                type="button"
                className="recent-chip__remove"
                aria-label={`Удалить поиск ${item.originLabel} — ${item.destinationLabel}`}
                title="Убрать из истории"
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
