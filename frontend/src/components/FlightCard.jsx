'use client';

import { usePathname } from 'next/navigation';
import {
  SITE_CONFIG,
  formatIsoDuration,
  formatShortDate,
  formatTime,
  getProviderLabel,
  getStopsLabel,
} from '../lib/formatters.js';
import { useTelegram } from './TelegramProvider.jsx';
import { useCurrency } from './CurrencyProvider.jsx';
import AirlineLogo from './AirlineLogo.jsx';
import ShareActionButton from './ShareActionButton.jsx';
import { buildTicketSharePayload } from '../lib/shareUtils.js';
import { trackGoal } from '../lib/analytics.js';
import { getLocaleFromPathname } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

export default function FlightCard({ flight, locale: localeProp }) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).flightCard;
  const { isTma, openPartnerLink } = useTelegram();
  const { formatConvertedPrice } = useCurrency();
  const itineraries = flight.itineraries || [];
  const offers = flight.offers || [];
  const firstLeg = itineraries[0];
  const firstSeg0 = firstLeg?.segments?.[0];
  const lastSeg0 = firstLeg?.segments?.[firstLeg.segments.length - 1];
  const returnLeg = itineraries[1];
  const returnSeg0 = returnLeg?.segments?.[0];
  const bestOffer = offers[0];

  const sharePayload =
    firstSeg0 && lastSeg0
      ? buildTicketSharePayload({
          siteUrl: SITE_CONFIG.siteUrl,
          locale,
          origin: firstSeg0.origin,
          destination: lastSeg0.destination,
          departureDate: String(firstSeg0.departureAt || '').slice(0, 10),
          returnDate: returnSeg0 ? String(returnSeg0.departureAt || '').slice(0, 10) : '',
          priceText: bestOffer
            ? formatConvertedPrice(bestOffer.priceOriginal, bestOffer.currency, locale)
            : '',
          carrierName: firstSeg0.carrierName || firstSeg0.carrierCode,
        })
      : null;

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
                <span className="carrier-inline">
                  <AirlineLogo
                    code={firstSeg.carrierCode}
                    name={firstSeg.carrierName || firstSeg.carrierCode}
                    size={26}
                  />
                  <span>
                    <strong>{firstSeg.carrierName || firstSeg.carrierCode}</strong> ·{' '}
                    {firstSeg.flightNumber}
                  </span>
                </span>
                <span>{formatShortDate(firstSeg.departureAt, locale)}</span>
              </div>

              <div className="flight-leg__route">
                <div>
                  <div className="flight-time">{formatTime(firstSeg.departureAt)}</div>
                  <div className="flight-iata">{firstSeg.origin}</div>
                </div>

                <div className="flight-line">
                  <span>{formatIsoDuration(leg.duration, locale)}</span>
                  <span className="flight-line__bar" />
                  <span className={`badge ${leg.stops === 0 ? 'badge--green' : 'badge--neutral'}`}>
                    {getStopsLabel(leg.stops, locale)}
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
              locale,
            });
            if (isTma) {
              e.preventDefault();
              openPartnerLink(offer.redirectUrl);
            }
          };

          return (
            <div className="offer-row" key={offer.offerId}>
              <div className="offer-price">
                {formatConvertedPrice(offer.priceOriginal, offer.currency, locale)}
              </div>

              <div className="offer-meta">
                <span className={`badge ${offer.paymentRegion === 'RU' ? 'badge--green' : 'badge--blue'}`}>
                  {offer.paymentRegion === 'RU' ? dict.cardsRu : dict.cardsGlobal}
                </span>

                {offer.baggageIncluded ? (
                  <span className="badge badge--green">{dict.baggageIncluded}</span>
                ) : offer.baggageUnknown ? (
                  <span className="badge badge--neutral">{dict.baggageUnknown}</span>
                ) : (
                  <span className="badge badge--neutral">{dict.baggageNo}</span>
                )}

                {offer.isReferencePrice && (
                  <span className="badge badge--amber">{dict.referencePrice}</span>
                )}
              </div>

              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {dict.sourcePrefix} {getProviderLabel(offer.source, locale)}
              </div>

              <a
                href={offer.redirectUrl}
                target="_blank"
                rel="nofollow sponsored noopener noreferrer"
                className="btn btn--primary btn--block"
                onClick={handleClick}
              >
                {offer.isReferencePrice ? dict.ctaCheck : dict.ctaBuy} →
              </a>
            </div>
          );
        })}

        {sharePayload ? (
          <div className="flight-card__share">
            <ShareActionButton
              url={sharePayload.url}
              text={sharePayload.text}
              title={sharePayload.title}
              campaign={sharePayload.campaign}
              content={sharePayload.content}
              locale={locale}
              label={locale === 'en' ? 'Share ticket' : 'Поделиться билетом'}
              compact
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}
