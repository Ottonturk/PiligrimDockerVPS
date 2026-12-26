import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { redis } from '../db/redis.js';
import { pool } from '../db/pool.js';
import { getRequestResidencyHint, resolveUserShard } from '../db/dbRouter.js';

const ADMIN_IDS = new Set(config.adminIds);

function getClientIp(req) {
  const xff = req.header('x-forwarded-for');
  if (xff) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isTrustedInternalSsr(req) {
  // Внешние запросы через Caddy всегда несут x-forwarded-for; внутренние SSR-запросы идут напрямую на backend:3000
  if (req.header('x-forwarded-for')) return false;
  if (req.header('x-internal-service') !== 'frontend') return false;

  const expectedToken = (process.env.INTERNAL_API_SECRET || process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!expectedToken) {
    return process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development';
  }
  const providedToken = String(req.header('x-internal-token') || '').trim();
  return Boolean(providedToken && providedToken === expectedToken);
}

function resolveActor(req) {
  const rawTelegramId = req.header('X-Telegram-User-Id');
  const trimmedTg = rawTelegramId ? String(rawTelegramId).trim() : '';

  if (trimmedTg && /^\d+$/.test(trimmedTg)) {
    return {
      key: `tg:${trimmedTg}`,
      source: 'telegram',
      telegramId: Number(trimmedTg),
      isAdmin: ADMIN_IDS.has(trimmedTg),
    };
  }

  const clientIp = getClientIp(req);
  const ipHash = crypto.createHash('sha256').update(clientIp).digest('hex').slice(0, 16);
  return {
    key: `web:${ipHash}`,
    source: 'web',
    telegramId: null,
    isAdmin: false,
  };
}

export function createRateLimiter({
  bucket = 'search',
  perMinute = config.rateLimit.perMinute,
  perDay = config.rateLimit.perDay,
  skipInternalSsr = false,
  trackDailyUsage = true,
} = {}) {
  return async function rateLimitMiddleware(req, res, next) {
    const actor = resolveActor(req);
    req.actor = actor;

    if (actor.isAdmin) {
      return next();
    }

    if (skipInternalSsr && isTrustedInternalSsr(req)) {
      return next();
    }

    const today = new Date().toISOString().slice(0, 10);
    const minuteKey = `rl:${bucket}:min:${actor.key}`;
    const dayKey = `rl:${bucket}:day:${today}:${actor.key}`;

    try {
      if (perMinute > 0) {
        const minuteCount = await redis.incrWithExpire(minuteKey, 60);
        if (minuteCount > perMinute) {
          return res.status(429).json({
            error: 'Слишком много запросов. Подождите минуту.',
          });
        }
      }

      if (perDay > 0) {
        const dayCount = await redis.incrWithExpire(dayKey, 86400);
        if (dayCount > perDay) {
          return res.status(429).json({
            error: `Дневной лимит поиска исчерпан (${perDay}/день).`,
          });
        }
      }
    } catch (err) {
      console.warn('RateLimiter Redis error:', err.message);
    }

    // Сохраняем статистику дневного использования в домашний шард PostgreSQL для Telegram-пользователей
    if (trackDailyUsage && pool && actor.telegramId) {
      resolveUserShard(actor.telegramId, getRequestResidencyHint(req))
        .then(({ pool: targetPool }) =>
          targetPool?.query(
            `INSERT INTO user_daily_usage (telegram_id, usage_date, requests_count)
             VALUES ($1, CURRENT_DATE, 1)
             ON CONFLICT (telegram_id, usage_date)
             DO UPDATE SET requests_count = user_daily_usage.requests_count + 1`,
            [actor.telegramId]
          )
        )
        .catch((err) => console.error('RateLimiter DB error:', err.message));
    }

    return next();
  };
}

// Лимитер для поисковых запросов (/api/v1/search и /stream)
export const rateLimiter = createRateLimiter({
  bucket: 'search',
  perMinute: config.rateLimit.perMinute,
  perDay: config.rateLimit.perDay,
  skipInternalSsr: false,
  trackDailyUsage: true,
});

// Отдельный мягкий лимитер для кэшированного календаря (/api/v1/calendar) без дневного капа
// и с пропуском доверенных внутренних SSR-запросов контейнера frontend
export const calendarRateLimiter = createRateLimiter({
  bucket: 'calendar',
  perMinute: config.rateLimit.calendarPerMinute,
  perDay: 0,
  skipInternalSsr: true,
  trackDailyUsage: false,
});
