import crypto from 'node:crypto';

/**
 * Нормализация номера рейса (убирает ведущие нули: '0414' -> '414')
 */
export function normalizeFlightNumber(num) {
  const raw = String(num || '').trim().toUpperCase();
  if (/^\d+$/.test(raw)) {
    return String(parseInt(raw, 10));
  }
  return raw;
}

/**
 * Нормализация локального времени вылета до YYYY-MM-DDTHH:MM (без таймзоны)
 * для стабильной дедупликации между Amadeus и Travelpayouts/Aviasales.
 */
export function normalizeLocalDepartureMinute(isoDateTime = '') {
  const match = String(isoDateTime).match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  return match ? match[1] : String(isoDateTime).slice(0, 16);
}

/**
 * Преобразование длительности в минутах в формат ISO 8601 (например, 225 -> 'PT3H45M')
 */
export function minutesToIsoDuration(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const remMins = mins % 60;

  let result = 'P';
  if (days > 0) result += `${days}D`;
  result += 'T';
  if (hours > 0) result += `${hours}H`;
  if (remMins > 0 || (days === 0 && hours === 0)) result += `${remMins}M`;
  return result;
}

/**
 * Генерация уникального отпечатка рейса для дедупликации между провайдерами
 */
export function buildFlightHash(itineraries) {
  const segmentsKey = (itineraries || [])
    .map((it) =>
      (it.segments || [])
        .map((seg) => {
          const carrier = String(seg.carrierCode || '').trim().toUpperCase();
          const number = normalizeFlightNumber(seg.number || String(seg.flightNumber || '').split('-')[1]);
          const depIata = String(seg.departure?.iataCode || seg.origin || '').trim().toUpperCase();
          const arrIata = String(seg.arrival?.iataCode || seg.destination || '').trim().toUpperCase();
          const depMinute = normalizeLocalDepartureMinute(seg.departure?.at || seg.departureAt);
          return `${carrier}_${number}_${depIata}_${arrIata}_${depMinute}`;
        })
        .join('|')
    )
    .join('::');

  return crypto.createHash('sha256').update(segmentsKey).digest('hex').slice(0, 16);
}
