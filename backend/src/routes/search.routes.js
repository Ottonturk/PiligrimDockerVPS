import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { redis } from '../db/redis.js';
import { pool } from '../db/pool.js';
import { logger } from '../utils/logger.js';
import { getRequestResidencyHint, resolveUserShard } from '../db/dbRouter.js';
import { aggregateFlightSearch, getEnabledProviderKeys } from '../services/searchAggregator.js';
import { buildLiveSearchFallback } from '../adapters/travelpayoutsAdapter.js';
import { createPartnerComparisonRedirects } from '../services/partnerComparisons.js';
import { getLiveFxRates } from '../services/currencyService.js';
import { rankFlights } from '../services/rankingService.js';
import { rateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

const IATA_REGEX = /^[A-Z]{3}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_CLASSES = new Set(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']);
const ALLOWED_SORTS = new Set(['smart_score', 'price_asc', 'duration_asc']);

function isValidIsoDate(dateStr) {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parseProviders(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((p) => String(p).trim().toLowerCase()).filter(Boolean);
  }
  return String(raw)
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
}

function validateFlightParams(input = {}) {
  const origin = String(input.origin || '').trim().toUpperCase();
  const destination = String(input.destination || '').trim().toUpperCase();
  const departureDate = String(input.departureDate || '').trim();
  const returnDate = input.returnDate ? String(input.returnDate).trim() : null;

  if (!IATA_REGEX.test(origin) || !IATA_REGEX.test(destination)) {
    return { error: 'Укажите корректные 3-буквенные IATA-коды аэропортов (origin и destination).' };
  }
  if (origin === destination) {
    return { error: 'Аэропорт вылета и прилёта должны отличаться.' };
  }
  if (!isValidIsoDate(departureDate)) {
    return { error: 'Укажите корректную дату вылета departureDate в формате YYYY-MM-DD.' };
  }
  if (returnDate) {
    if (!isValidIsoDate(returnDate)) {
      return { error: 'Укажите корректную дату возврата returnDate в формате YYYY-MM-DD.' };
    }
    if (returnDate < departureDate) {
      return { error: 'Дата возврата returnDate не может быть раньше даты вылета.' };
    }
  }

  const adults = Number(input.adults ?? 1);
  if (!Number.isInteger(adults) || adults < 1 || adults > 9) {
    return { error: 'Количество пассажиров adults должно быть целым числом от 1 до 9.' };
  }

  const travelClass = String(input.travelClass || 'ECONOMY').trim().toUpperCase();
  if (!ALLOWED_CLASSES.has(travelClass)) {
    return { error: 'Некорректный класс перелёта travelClass.' };
  }

  const sortByRaw = String(input.sortBy || 'smart_score').trim().toLowerCase();
  const sortBy = ALLOWED_SORTS.has(sortByRaw) ? sortByRaw : 'smart_score';

  const paymentRegionRaw = input.paymentRegion ? String(input.paymentRegion).trim().toUpperCase() : null;
  const paymentRegion = paymentRegionRaw === 'RU' || paymentRegionRaw === 'GLOBAL' ? paymentRegionRaw : null;

  const page = Math.max(1, Number(input.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(input.pageSize) || 10));
  const refreshRaw = String(input.refresh ?? '').trim().toLowerCase();
  const refresh = input.refresh === true || refreshRaw === 'true' || refreshRaw === '1';

  return {
    params: {
      origin,
      destination,
      departureDate,
      returnDate,
      adults,
      travelClass,
      providers: parseProviders(input.providers),
      sortBy,
      directOnly: input.directOnly ?? false,
      withBaggage: input.withBaggage ?? false,
      paymentRegion,
      page,
      pageSize,
      refresh,
    },
  };
}

/**
 * Контролируемый обход кэша Redis при повторном нажатии «Найти билеты» / «Обновить выдачу»:
 * разрешаем до 5 принудительных обновлений за 5 минут на пользователя.
 */
async function allowCacheBypass(actor, requestedRefresh) {
  if (!requestedRefresh) return false;
  if (actor?.isAdmin) return true;
  try {
    const key = `rl:refresh:${actor?.key || 'anon'}`;
    const count = await redis.incrWithExpire(key, 300);
    return count <= 5;
  } catch {
    return false;
  }
}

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

async function attachRedirectTokens(flights, { domain, actor, origin, destination, departureDate }) {
  const userSource = actor?.source || 'web';
  const telegramId = actor?.telegramId || null;
  const routeTitle = `${origin}-${destination} ${departureDate}`;
  const subId = `${userSource}_${origin}_${destination}`.slice(0, 64);

  return Promise.all(
    flights.map(async (flight) => {
      const wrappedOffers = await Promise.all(
        (flight.offers || []).map(async (offer) => {
          const token = crypto.randomBytes(6).toString('hex');
          const targetUrl = appendSubId(offer.affiliateUrl, subId);

          await redis.setEx(
            `go:${token}`,
            86400,
            JSON.stringify({
              telegramId,
              userSource,
              marketplace: offer.source,
              externalId: offer.offerId,
              title: routeTitle,
              priceRub: offer.priceBaseRub ?? offer.priceOriginal,
              priceOriginal: offer.priceOriginal,
              currency: offer.currency,
              origin,
              destination,
              departureDate,
              subId,
              affiliateUrl: targetUrl,
            })
          );

          const { affiliateUrl: _hiddenRawUrl, ...publicOffer } = offer;
          return {
            ...publicOffer,
            redirectUrl: `${domain}/go/${token}`,
          };
        })
      );

      return {
        ...flight,
        offers: wrappedOffers,
      };
    })
  );
}

async function createLiveSearchRedirect({ domain, actor, origin, destination, departureDate, returnDate, adults }) {
  const userSource = actor?.source || 'web';
  const telegramId = actor?.telegramId || null;
  const subId = `live_${userSource}_${origin}_${destination}`.slice(0, 64);
  const fallback = buildLiveSearchFallback({ origin, destination, departureDate, returnDate, adults });
  const targetUrl = appendSubId(fallback.url, subId);
  const token = crypto.randomBytes(6).toString('hex');

  await redis.setEx(
    `go:${token}`,
    86400,
    JSON.stringify({
      telegramId,
      userSource,
      marketplace: fallback.isWhiteLabel ? 'whitelabel' : 'aviasales_live',
      externalId: `live_${origin}_${destination}_${departureDate}`,
      title: `${origin}-${destination} ${departureDate} (live)`,
      priceRub: null,
      priceOriginal: null,
      currency: 'RUB',
      origin,
      destination,
      departureDate,
      subId,
      affiliateUrl: targetUrl,
    })
  );

  return {
    liveSearchRedirectUrl: `${domain}/go/${token}`,
    liveSearchLabel: fallback.label,
    liveSearchIsWhiteLabel: fallback.isWhiteLabel,
  };
}

function upsertTelegramUser(actor, paymentRegion, req) {
  if (!pool || !actor?.telegramId) return;
  const safeRegion = paymentRegion === 'GLOBAL' ? 'GLOBAL' : 'RU';
  const hints = { ...getRequestResidencyHint(req), paymentRegion: safeRegion };
  // Обновляем регион только для уже существующих (давших согласие) пользователей (152-ФЗ ст. 9)
  resolveUserShard(actor.telegramId, hints)
    .then(({ pool: targetPool }) =>
      targetPool?.query(
        `UPDATE users SET region = $2 WHERE telegram_id = $1`,
        [actor.telegramId, safeRegion]
      )
    )
    .catch(() => {});
}

/**
 * POST /api/v1/search — Классический JSON-поиск авиабилетов (Web / TMA / Bot)
 */
router.post('/', rateLimiter, async (req, res) => {
  const { error, params } = validateFlightParams(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  upsertTelegramUser(req.actor, params.paymentRegion, req);
  const searchStartedAt = Date.now();

  try {
    const bypassCache = await allowCacheBypass(req.actor, params.refresh);
    const [rawFlights, fxRates] = await Promise.all([
      aggregateFlightSearch({
        origin: params.origin,
        destination: params.destination,
        departureDate: params.departureDate,
        returnDate: params.returnDate,
        adults: params.adults,
        travelClass: params.travelClass,
        providers: params.providers,
        bypassCache,
      }),
      getLiveFxRates(),
    ]);

    const ranked = rankFlights(rawFlights, {
      sortBy: params.sortBy,
      directOnly: params.directOnly,
      withBaggage: params.withBaggage,
      paymentRegion: params.paymentRegion,
      fxRates,
    });

    const total = ranked.length;
    const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
    const safePage = Math.min(params.page, totalPages);
    const slice = ranked.slice((safePage - 1) * params.pageSize, safePage * params.pageSize);

    const domain = (process.env.DOMAIN_NAME || config.domainName).replace(/\/$/, '');
    const [items, liveFallback, partnerComparisons] = await Promise.all([
      attachRedirectTokens(slice, {
        domain,
        actor: req.actor,
        origin: params.origin,
        destination: params.destination,
        departureDate: params.departureDate,
      }),
      createLiveSearchRedirect({
        domain,
        actor: req.actor,
        origin: params.origin,
        destination: params.destination,
        departureDate: params.departureDate,
        returnDate: params.returnDate,
        adults: params.adults,
      }),
      createPartnerComparisonRedirects({
        domain,
        actor: req.actor,
        origin: params.origin,
        destination: params.destination,
        departureDate: params.departureDate,
        returnDate: params.returnDate,
        adults: params.adults,
      }),
    ]);

    logger.info('flight_search', {
      origin: params.origin,
      destination: params.destination,
      hasReturn: Boolean(params.returnDate),
      resultsCount: total,
      durationMs: Date.now() - searchStartedAt,
      userSource: req.actor?.source || 'web',
      transport: 'post',
    });

    return res.json({
      query: {
        origin: params.origin,
        destination: params.destination,
        departureDate: params.departureDate,
        returnDate: params.returnDate,
        adults: params.adults,
        travelClass: params.travelClass,
      },
      activeProviders: getEnabledProviderKeys(),
      ...liveFallback,
      partnerComparisons,
      page: safePage,
      pageSize: params.pageSize,
      totalPages,
      totalItems: total,
      items,
    });
  } catch (err) {
    console.error('Flight search error:', err);
    return res.status(500).json({ error: 'Ошибка при поиске авиабилетов. Попробуйте позже.' });
  }
});

/**
 * GET /api/v1/search/stream — Прогрессивный SSE-стриминг выдачи по мере ответа провайдеров
 */
router.get('/stream', rateLimiter, async (req, res) => {
  const { error, params } = validateFlightParams(req.query);
  if (error) {
    return res.status(400).json({ error });
  }

  upsertTelegramUser(req.actor, params.paymentRegion, req);
  const searchStartedAt = Date.now();

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.flushHeaders?.();

  let clientClosed = false;
  req.on('close', () => {
    clientClosed = true;
  });

  const domain = (process.env.DOMAIN_NAME || config.domainName).replace(/\/$/, '');

  try {
    const [fxRates, bypassCache] = await Promise.all([
      getLiveFxRates(),
      allowCacheBypass(req.actor, params.refresh),
    ]);
    const finalRaw = await aggregateFlightSearch(
      {
        origin: params.origin,
        destination: params.destination,
        departureDate: params.departureDate,
        returnDate: params.returnDate,
        adults: params.adults,
        travelClass: params.travelClass,
        providers: params.providers,
        bypassCache,
      },
      async (partialFlights, meta) => {
        if (clientClosed) return;
        const rankedPartial = rankFlights(partialFlights, {
          sortBy: params.sortBy,
          directOnly: params.directOnly,
          withBaggage: params.withBaggage,
          paymentRegion: params.paymentRegion,
          fxRates,
        }).slice(0, params.pageSize);

        const wrapped = await attachRedirectTokens(rankedPartial, {
          domain,
          actor: req.actor,
          origin: params.origin,
          destination: params.destination,
          departureDate: params.departureDate,
        });

        if (clientClosed) return;
        res.write(
          `event: partial\ndata: ${JSON.stringify({
            meta,
            totalItems: rankedPartial.length,
            items: wrapped,
          })}\n\n`
        );
      }
    );

    if (!clientClosed) {
      const totalRanked = rankFlights(finalRaw, {
        sortBy: params.sortBy,
        directOnly: params.directOnly,
        withBaggage: params.withBaggage,
        paymentRegion: params.paymentRegion,
        fxRates,
      }).length;

      const [liveFallback, partnerComparisons] = await Promise.all([
        createLiveSearchRedirect({
          domain,
          actor: req.actor,
          origin: params.origin,
          destination: params.destination,
          departureDate: params.departureDate,
          returnDate: params.returnDate,
          adults: params.adults,
        }),
        createPartnerComparisonRedirects({
          domain,
          actor: req.actor,
          origin: params.origin,
          destination: params.destination,
          departureDate: params.departureDate,
          returnDate: params.returnDate,
          adults: params.adults,
        }),
      ]);

      logger.info('flight_search', {
        origin: params.origin,
        destination: params.destination,
        hasReturn: Boolean(params.returnDate),
        resultsCount: totalRanked,
        durationMs: Date.now() - searchStartedAt,
        userSource: req.actor?.source || 'web',
        transport: 'sse',
      });

      res.write(
        `event: done\ndata: ${JSON.stringify({ totalItems: totalRanked, ...liveFallback, partnerComparisons })}\n\n`
      );
      res.end();
    }
  } catch (err) {
    console.error('SSE flight search error:', err);
    if (!clientClosed) {
      res.write(`event: error\ndata: ${JSON.stringify({ error: 'Ошибка потокового поиска авиабилетов.' })}\n\n`);
      res.end();
    }
  }
});

export default router;
