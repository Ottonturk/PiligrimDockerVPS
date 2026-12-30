import { convertToBaseRub } from './currencyService.js';

function toBoolean(value) {
  if (typeof value === 'boolean') return value;
  const normalized = String(value || '').trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
}

/**
 * Парсит длительность формата ISO 8601 (например, PT3H45M или P1DT2H15M) в минуты
 */
export function parseIsoDurationToMinutes(isoDuration = '') {
  const match = String(isoDuration).match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/);
  if (!match || (!match[1] && !match[2] && !match[3])) return 9999;
  const days = parseInt(match[1] || '0', 10);
  const hours = parseInt(match[2] || '0', 10);
  const minutes = parseInt(match[3] || '0', 10);
  return days * 1440 + hours * 60 + minutes;
}

/**
 * Считает общую длительность перелета (туда + обратно) в минутах
 */
function getTotalDurationMinutes(itineraries = []) {
  return itineraries.reduce((sum, it) => sum + parseIsoDurationToMinutes(it.duration), 0);
}

/**
 * Считает максимальное число пересадок на любом из плеч маршрута
 */
function getMaxStops(itineraries = []) {
  return itineraries.reduce((max, it) => Math.max(max, Number(it.stops) || 0), 0);
}

/**
 * Фильтрация и ранжирование сгруппированных карточек авиарейсов
 * с приведением цен к единой базовой валюте (RUB) для честного сравнения.
 */
export function rankFlights(
  flights,
  {
    sortBy = 'smart_score', // 'smart_score' | 'price_asc' | 'duration_asc'
    directOnly = false,
    withBaggage = false,
    paymentRegion = null, // 'RU' | 'GLOBAL' | null
    fxRates = null,
  } = {}
) {
  const filterDirect = toBoolean(directOnly);
  const filterBaggage = toBoolean(withBaggage);
  const normalizedRegion = paymentRegion ? String(paymentRegion).trim().toUpperCase() : null;
  const list = [];

  for (const flight of flights || []) {
    // 1. Нормализуем цену офферов в RUB и применяем фильтры
    let validOffers = (flight.offers || []).map((offer) => ({
      ...offer,
      priceBaseRub:
        typeof offer.priceBaseRub === 'number' && Number.isFinite(offer.priceBaseRub)
          ? offer.priceBaseRub
          : convertToBaseRub(offer.priceOriginal, offer.currency, fxRates),
    }));

    if (filterBaggage) {
      validOffers = validOffers.filter((o) => o.baggageIncluded);
    }
    if (normalizedRegion === 'RU' || normalizedRegion === 'GLOBAL') {
      validOffers = validOffers.filter((o) => o.paymentRegion === normalizedRegion);
    }

    if (validOffers.length === 0) continue;

    // 2. Фильтр по пересадкам (прямые рейсы)
    const maxStops = getMaxStops(flight.itineraries);
    if (filterDirect && maxStops > 0) continue;

    // 3. Сортируем офферы внутри карточки по возрастанию цены в базовой валюте (RUB);
    // при равной цене (объективный tie-breaker, 149-ФЗ ст. 10.2-2) выше идёт оффер с багажом и реальной (не справочной) ценой.
    validOffers.sort((a, b) => {
      const priceDiff = a.priceBaseRub - b.priceBaseRub;
      if (priceDiff !== 0) return priceDiff;
      const bagDiff = Number(Boolean(b.baggageIncluded)) - Number(Boolean(a.baggageIncluded));
      if (bagDiff !== 0) return bagDiff;
      return Number(Boolean(a.isReferencePrice)) - Number(Boolean(b.isReferencePrice));
    });

    const bestOffer = validOffers[0];
    const totalDurationMin = getTotalDurationMinutes(flight.itineraries);
    const availableSources = Array.from(new Set(validOffers.map((o) => o.source).filter(Boolean)));

    list.push({
      ...flight,
      offers: validOffers,
      availableSources,
      bestPrice: bestOffer.priceOriginal,
      bestCurrency: bestOffer.currency,
      bestPriceRub: bestOffer.priceBaseRub,
      totalDurationMin,
      maxStops,
    });
  }

  if (list.length === 0) return [];

  if (sortBy === 'price_asc') {
    return list.sort((a, b) => a.bestPriceRub - b.bestPriceRub || a.totalDurationMin - b.totalDurationMin);
  }

  if (sortBy === 'duration_asc') {
    return list.sort((a, b) => a.totalDurationMin - b.totalDurationMin || a.bestPriceRub - b.bestPriceRub);
  }

  // Оптимальный рейтинг (smart_score): баланс цены (в RUB), времени в пути и пересадок
  const maxPriceRub = Math.max(...list.map((f) => f.bestPriceRub), 1);
  const maxDuration = Math.max(...list.map((f) => f.totalDurationMin), 1);

  return list
    .map((item) => {
      const priceScore = 1 - item.bestPriceRub / (maxPriceRub * 1.1);
      const durationScore = 1 - item.totalDurationMin / (maxDuration * 1.1);
      const directBonus = item.maxStops === 0 ? 0.2 : item.maxStops === 1 ? 0.05 : 0;

      const score = Math.round((priceScore * 0.5 + durationScore * 0.3 + directBonus) * 10000) / 10000;
      return { ...item, _score: score };
    })
    .sort((a, b) => b._score - a._score);
}
