import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { redis } from '../db/redis.js';
import { pool } from '../db/pool.js';

const ADMIN_IDS = new Set(config.adminIds);

function getClientIp(req) {
  const xff = req.header('x-forwarded-for');
  if (xff) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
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

export async function rateLimiter(req, res, next) {
  const actor = resolveActor(req);
  req.actor = actor;

  if (actor.isAdmin) {
    return next();
  }

  const today = new Date().toISOString().slice(0, 10);
  const minuteKey = `rl:min:${actor.key}`;
  const dayKey = `rl:day:${today}:${actor.key}`;

  try {
    const minuteCount = await redis.incrWithExpire(minuteKey, 60);
    if (minuteCount > config.rateLimit.perMinute) {
      return res.status(429).json({
        error: 'Слишком много поисковых запросов. Подождите минуту.',
      });
    }

    const dayCount = await redis.incrWithExpire(dayKey, 86400);
    if (dayCount > config.rateLimit.perDay) {
      return res.status(429).json({
        error: `Дневной лимит поиска исчерпан (${config.rateLimit.perDay}/день).`,
      });
    }
  } catch (err) {
    console.warn('RateLimiter Redis error:', err.message);
  }

  // Сохраняем статистику дневного использования в PostgreSQL для Telegram-пользователей
  if (pool && actor.telegramId) {
    pool
      .query(
        `INSERT INTO user_daily_usage (telegram_id, usage_date, requests_count)
         VALUES ($1, CURRENT_DATE, 1)
         ON CONFLICT (telegram_id, usage_date)
         DO UPDATE SET requests_count = user_daily_usage.requests_count + 1`,
        [actor.telegramId]
      )
      .catch((err) => console.error('RateLimiter DB error:', err.message));
  }

  return next();
}
