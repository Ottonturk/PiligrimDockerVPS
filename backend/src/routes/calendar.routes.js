import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { redis } from '../db/redis.js';
import { getCalendarPrices } from '../adapters/travelpayoutsAdapter.js';
import { calendarRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const IATA_REGEX = /^[A-Z]{3}$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function appendSubId(rawUrl, subId) {
  if (!rawUrl || !subId) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.searchParams.has('sub_id')) {
      parsed.searchParams.set('sub_id', subId);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/**
 * GET /api/v1/calendar?origin=MOW&destination=IST&month=2026-07&direct=false
 * Календарь минимальных цен по дням месяца (Travelpayouts Data API v3, кэш 6 часов).
 * Используется для SSR-страниц направлений и виджета календаря низких цен.
 */
router.get('/', calendarRateLimiter, async (req, res) => {
  const origin = String(req.query.origin || '').trim().toUpperCase();
  const destination = String(req.query.destination || '').trim().toUpperCase();
  const month = String(req.query.month || '').trim();
  const direct = String(req.query.direct || 'false').trim().toLowerCase() === 'true';

  if (!IATA_REGEX.test(origin) || !IATA_REGEX.test(destination)) {
    return res.status(400).json({ error: 'Укажите корректные 3-буквенные IATA-коды (origin и destination).' });
  }
  if (origin === destination) {
    return res.status(400).json({ error: 'Аэропорт вылета и прилёта должны отличаться.' });
  }
  if (!MONTH_REGEX.test(month)) {
    return res.status(400).json({ error: 'Укажите месяц month в формате YYYY-MM (например, 2026-07).' });
  }

  try {
    const calendar = await getCalendarPrices({
      origin,
      destination,
      month,
      direct,
      currencyCode: 'RUB',
    });

    const domain = (process.env.DOMAIN_NAME || config.domainName).replace(/\/$/, '');
    const userSource = req.actor?.source || 'web';
    const telegramId = req.actor?.telegramId || null;
    const subId = `cal_${userSource}_${origin}_${destination}`.slice(0, 64);

    const days = await Promise.all(
      calendar.days.map(async (day) => {
        const token = crypto.randomBytes(6).toString('hex');
        const targetUrl = appendSubId(day.affiliateUrl, subId);

        await redis.setEx(
          `go:${token}`,
          86400,
          JSON.stringify({
            telegramId,
            userSource,
            marketplace: 'aviasales',
            externalId: `cal_${origin}_${destination}_${day.date}_${day.price}`,
            title: `${origin}-${destination} ${day.date}`,
            priceRub: day.price,
            priceOriginal: day.price,
            currency: day.currency,
            origin,
            destination,
            departureDate: day.date,
            subId,
            affiliateUrl: targetUrl,
          })
        );

        const { affiliateUrl: _hiddenRawUrl, ...publicDay } = day;
        return {
          ...publicDay,
          redirectUrl: `${domain}/go/${token}`,
        };
      })
    );

    return res.json({
      origin: calendar.origin,
      destination: calendar.destination,
      month: calendar.month,
      currency: calendar.currency,
      stats: calendar.stats,
      days,
    });
  } catch (err) {
    console.error('Calendar API error:', err);
    return res.status(500).json({ error: 'Ошибка загрузки календаря низких цен.' });
  }
});

export default router;
