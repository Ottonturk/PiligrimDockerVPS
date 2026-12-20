'use client';

import {
  formatIsoDuration,
  formatPrice,
  formatShortDate,
  formatTime,
  getProviderLabel,
  getStopsLabel,
} from '../lib/formatters.js';
import { useTelegram } from './TelegramProvider.jsx';
import { trackGoal } from '../lib/analytics.js';

export default function FlightCard({ flight }) {
  const { isTma, openPartnerLink } = useTelegram();
  const itineraries = flight.itineraries || [];
  const offers = flight.offers || [];

  return (
    <article className="card flight-card">
      <div>
        {itineraries.map((leg, idx) => {
          const segments = leg.segments || [];
          const firstSeg = segments[0];
          const lastSeg = segments[segments.length - 1];
          if (!firstSeg || !lastSeg) return null;

          return (
            <div className="flight-leg" key={`${flight.flightHash}-leg-${idx}`}>
              <div className="flight-leg__top">
                <span>
                  <strong>{firstSeg.carrierName || firstSeg.carrierCode}</strong> · {firstSeg.flightNumber}
                </span>
                <span>{formatShortDate(firstSeg.departureAt)}</span>
              </div>

              <div className="flight-leg__route">
                <div>
                  <div className="flight-time">{formatTime(firstSeg.departureAt)}</div>
                  <div className="flight-iata">{firstSeg.origin}</div>
                </div>

                <div className="flight-line">
                  <span>{formatIsoDuration(leg.duration)}</span>
                  <span className="flight-line__bar" />
                  <span className={`badge ${leg.stops === 0 ? 'badge--green' : 'badge--neutral'}`}>
                    {getStopsLabel(leg.stops)}
                  </span>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div className="flight-time">{formatTime(lastSeg.arrivalAt)}</div>
                  <div className="flight-iata">{lastSeg.destination}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flight-offers">
        {offers.map((offer) => {
          const handleClick = (e) => {
            trackGoal('partner_clickout', {
              source: offer.source,
              paymentRegion: offer.paymentRegion,
              currency: offer.currency,
              price: Math.round(Number(offer.priceOriginal) || 0),
            });
            if (isTma) {
              e.preventDefault();
              openPartnerLink(offer.redirectUrl);
            }
          };

          return (
            <div className="offer-row" key={offer.offerId}>
              <div className="offer-price">
                {formatPrice(offer.priceOriginal, offer.currency)}
              </div>

              <div className="offer-meta">
                <span className={`badge ${offer.paymentRegion === 'RU' ? 'badge--green' : 'badge--blue'}`}>
                  {offer.paymentRegion === 'RU' ? 'Карты РФ' : 'Зарубежные карты'}
                </span>

                {offer.baggageIncluded ? (
                  <span className="badge badge--green">С багажом</span>
                ) : offer.baggageUnknown ? (
                  <span className="badge badge--neutral">Багаж на сайте партнёра</span>
                ) : (
                  <span className="badge badge--neutral">Без багажа</span>
                )}

                {offer.isReferencePrice && (
                  <span className="badge badge--amber">Ориентировочная цена GDS</span>
                )}
              </div>

              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Источник: {getProviderLabel(offer.source)}
              </div>

              <a
                href={offer.redirectUrl}
                target="_blank"
                rel="nofollow sponsored noopener noreferrer"
                className="btn btn--primary btn--block"
                onClick={handleClick}
              >
                {offer.isReferencePrice ? 'Проверить на сайте партнёра' : 'Перейти к покупке'} →
              </a>
            </div>
          );
        })}
      </div>
    </article>
  );
}
