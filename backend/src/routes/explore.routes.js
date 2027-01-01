import { Router } from 'express';
import { getExploreDeals } from '../adapters/travelpayoutsAdapter.js';
import { getLocationByIata } from '../services/locationsService.js';
import { calendarRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const IATA_REGEX = /^[A-Z]{3}$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * GET /api/v1/explore?origin=MOW&month=2027-02&maxPrice=30000&direct=false&limit=16
 * Витрина «Куда улететь из моего города»: возвращает самые дешёвые направления из указанного города
 * с RU/EN названиями городов и стран из справочника локаций.
 */
router.get('/', calendarRateLimiter, async (req, res) => {
  const origin = String(req.query.origin || 'MOW').trim().toUpperCase();
  const rawMonth = String(req.query.month || '').trim();
  const direct = String(req.query.direct || 'false').trim().toLowerCase() === 'true';
  const maxPrice = Number(req.query.maxPrice || 0);
  const limit = Math.min(24, Math.max(4, Number(req.query.limit) || 16));

  if (!IATA_REGEX.test(origin)) {
    return res.status(400).json({ error: 'Укажите корректный 3-буквенный IATA-код города вылета (origin).' });
  }
  if (rawMonth && !MONTH_REGEX.test(rawMonth)) {
    return res.status(400).json({ error: 'Параметр month должен быть в формате YYYY-MM.' });
  }

  try {
    const data = await getExploreDeals({
      origin,
      month: rawMonth,
      direct,
      limit: 30,
      currencyCode: 'RUB',
    });

    const filtered = Number.isFinite(maxPrice) && maxPrice > 0
      ? data.items.filter((item) => item.price <= maxPrice)
      : data.items;

    const originLoc = await getLocationByIata(origin);
    const enriched = await Promise.all(
      filtered.slice(0, limit).map(async (item) => {
        const destLoc = await getLocationByIata(item.destination);
        return {
          ...item,
          destinationNameRu: destLoc?.nameRu || item.destination,
          destinationNameEn: destLoc?.nameEn || destLoc?.nameRu || item.destination,
          countryRu: destLoc?.countryRu || '',
          countryCode: destLoc?.countryCode || '',
        };
      })
    );

    return res.json({
      origin,
      originNameRu: originLoc?.nameRu || origin,
      originNameEn: originLoc?.nameEn || origin,
      month: data.month,
      direct,
      maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? Math.round(maxPrice) : null,
      currency: data.currency,
      totalFound: filtered.length,
      items: enriched,
    });
  } catch (err) {
    console.error('Explore API error:', err);
    return res.status(500).json({ error: 'Ошибка загрузки подборки направлений из города.' });
  }
});

export default router;
