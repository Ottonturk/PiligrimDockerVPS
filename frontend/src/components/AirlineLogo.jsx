'use client';

import { useState } from 'react';
import { getCarrierBadgeStyle, getPartnerAirlineLogoUrl } from '../lib/airlinesCatalog.js';
import { useCurrency } from './CurrencyProvider.jsx';

/**
 * Визуальный значок авиакомпании:
 * - По умолчанию рендерит 100% авторский SVG-бейджик с IATA-кодом (0 внешних запросов, без рисков по товарным знакам).
 * - При ENABLE_PARTNER_AIRLINE_LOGOS=true использует официальный партнёрский CDN Travelpayouts (pics.avs.io)
 *   с автоматическим бесшовным фоллбэком на SVG-бейджик при ошибке загрузки.
 */
export default function AirlineLogo({ code = '', name = '', size = 28 }) {
  const { partnerLogosEnabled } = useCurrency();
  const [imgFailed, setImgFailed] = useState(false);

  const badge = getCarrierBadgeStyle(code, name);
  const partnerUrl = partnerLogosEnabled && !imgFailed ? getPartnerAirlineLogoUrl(code, size * 2) : null;
  const label = name || badge.code;

  if (partnerUrl) {
    return (
      <span
        className="airline-logo airline-logo--img"
        style={{ width: `${size}px`, height: `${size}px` }}
        title={label}
      >
        <img
          src={partnerUrl}
          alt={label}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
        />
      </span>
    );
  }

  return (
    <span
      className="airline-logo"
      style={{ width: `${size}px`, height: `${size}px` }}
      title={label}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width="32" height="32" rx="8" fill={badge.bg} />
        <path d="M21 0H32V11L21 0Z" fill={badge.accent} fillOpacity="0.9" />
        <path d="M0 24L32 16V32H0V24Z" fill="#ffffff" fillOpacity="0.08" />
        <text
          x="16"
          y="20.5"
          textAnchor="middle"
          fill={badge.text}
          fontFamily="system-ui, -apple-system, sans-serif"
          fontSize="12"
          fontWeight="700"
          letterSpacing="0.4"
        >
          {badge.code}
        </text>
      </svg>
    </span>
  );
}
