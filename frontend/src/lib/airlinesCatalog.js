/**
 * Справочник визуальных бейджей авиакомпаний (100% авторская процедурная графика без нарушения прав на товарные знаки).
 * При желании владелец может отдельно включить партнёрский CDN логотипов Travelpayouts (pics.avs.io)
 * через переменную окружения ENABLE_PARTNER_AIRLINE_LOGOS=true — в рамках партнёрского соглашения Aviasales.
 */

const CURATED_CARRIER_COLORS = {
  SU: { bg: '#0c3b75', accent: '#e31e24', text: '#ffffff' }, // Aeroflot
  S7: { bg: '#4f8a10', accent: '#a8d100', text: '#ffffff' }, // S7 Airlines
  DP: { bg: '#1557b0', accent: '#38bdf8', text: '#ffffff' }, // Pobeda
  U6: { bg: '#1a2f5c', accent: '#d92d20', text: '#ffffff' }, // Ural Airlines
  UT: { bg: '#123e8a', accent: '#60a5fa', text: '#ffffff' }, // UTair
  N4: { bg: '#9f1239', accent: '#fb7185', text: '#ffffff' }, // Nordwind
  WZ: { bg: '#b91c1c', accent: '#f87171', text: '#ffffff' }, // Red Wings
  TK: { bg: '#c8102e', accent: '#f43f5e', text: '#ffffff' }, // Turkish Airlines
  PC: { bg: '#d97706', accent: '#fbbf24', text: '#ffffff' }, // Pegasus
  EK: { bg: '#b91c1c', accent: '#eab308', text: '#ffffff' }, // Emirates
  EY: { bg: '#785a28', accent: '#d4af37', text: '#ffffff' }, // Etihad
  QR: { bg: '#5c0632', accent: '#a8326a', text: '#ffffff' }, // Qatar Airways
  FZ: { bg: '#0369a1', accent: '#f97316', text: '#ffffff' }, // flydubai
  G9: { bg: '#be123c', accent: '#fb7185', text: '#ffffff' }, // Air Arabia
  WY: { bg: '#0f4c5c', accent: '#c9a227', text: '#ffffff' }, // Oman Air
  ET: { bg: '#166534', accent: '#eab308', text: '#ffffff' }, // Ethiopian
  HM: { bg: '#0e7490', accent: '#14b8a6', text: '#ffffff' }, // Air Seychelles
  CA: { bg: '#991b1b', accent: '#f59e0b', text: '#ffffff' }, // Air China
  CZ: { bg: '#0369a1', accent: '#ef4444', text: '#ffffff' }, // China Southern
  MU: { bg: '#1d4ed8', accent: '#ef4444', text: '#ffffff' }, // China Eastern
  HU: { bg: '#b45309', accent: '#ef4444', text: '#ffffff' }, // Hainan Airlines
  NH: { bg: '#1e3a8a', accent: '#38bdf8', text: '#ffffff' }, // ANA
  JL: { bg: '#b91c1c', accent: '#f87171', text: '#ffffff' }, // Japan Airlines
  KE: { bg: '#0284c7', accent: '#7dd3fc', text: '#ffffff' }, // Korean Air
  OZ: { bg: '#374151', accent: '#ef4444', text: '#ffffff' }, // Asiana
  TG: { bg: '#581c87', accent: '#d946ef', text: '#ffffff' }, // Thai Airways
  SQ: { bg: '#1e293b', accent: '#eab308', text: '#ffffff' }, // Singapore Airlines
  MH: { bg: '#1d4ed8', accent: '#dc2626', text: '#ffffff' }, // Malaysia Airlines
  VN: { bg: '#0f5e6e', accent: '#eab308', text: '#ffffff' }, // Vietnam Airlines
  PR: { bg: '#1e3a8a', accent: '#ef4444', text: '#ffffff' }, // Philippine Airlines
  GA: { bg: '#0e7490', accent: '#38bdf8', text: '#ffffff' }, // Garuda Indonesia
  HY: { bg: '#0369a1', accent: '#10b981', text: '#ffffff' }, // Uzbekistan Airways
  J2: { bg: '#1d4ed8', accent: '#38bdf8', text: '#ffffff' }, // AZAL
  KC: { bg: '#1e3a8a', accent: '#d4af37', text: '#ffffff' }, // Air Astana
  B2: { bg: '#1e40af', accent: '#60a5fa', text: '#ffffff' }, // Belavia
  JU: { bg: '#1e3a8a', accent: '#ef4444', text: '#ffffff' }, // Air Serbia
  JS: { bg: '#1d4ed8', accent: '#dc2626', text: '#ffffff' }, // Air Koryo
};

const FALLBACK_PALETTE = [
  { bg: '#0f4c81', accent: '#38bdf8', text: '#ffffff' },
  { bg: '#14532d', accent: '#4ade80', text: '#ffffff' },
  { bg: '#4c1d95', accent: '#a78bfa', text: '#ffffff' },
  { bg: '#7c2d12', accent: '#fb923c', text: '#ffffff' },
  { bg: '#155e75', accent: '#22d3ee', text: '#ffffff' },
  { bg: '#334155', accent: '#94a3b8', text: '#ffffff' },
];

export function normalizeCarrierCode(rawCode, fallbackName = '') {
  const clean = String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z0-9]{2,3}$/.test(clean)) {
    return clean.slice(0, 2);
  }
  const letters = String(fallbackName || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-ZА-ЯЁ0-9]/g, '');
  return letters.slice(0, 2) || '✈';
}

export function getCarrierBadgeStyle(rawCode, fallbackName = '') {
  const code = normalizeCarrierCode(rawCode, fallbackName);
  if (CURATED_CARRIER_COLORS[code]) {
    return { code, ...CURATED_CARRIER_COLORS[code] };
  }

  let hash = 0;
  for (let i = 0; i < code.length; i += 1) {
    hash = (hash * 31 + code.charCodeAt(i)) % 997;
  }
  const palette = FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
  return { code, ...palette };
}

/**
 * Официальный партнёрский URL квадратных иконок авиакомпаний Travelpayouts / Aviasales.
 * Возвращает null, если код не является валидным 2-символьным IATA-кодом.
 */
export function getPartnerAirlineLogoUrl(rawCode, size = 64) {
  const clean = String(rawCode || '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z0-9]{2}$/.test(clean)) {
    return null;
  }
  const px = Math.max(32, Math.min(128, Number(size) || 64));
  return `https://pics.avs.io/al_square/${px}/${px}/${clean}.png`;
}
