import { Router } from 'express';
import { config } from '../config/env.js';
import { redis } from '../db/redis.js';
import { pool } from '../db/pool.js';
import { logger } from '../utils/logger.js';
import {
  getPoolForShard,
  getRequestResidencyHint,
  resolveInitialShard,
  resolveUserShard,
} from '../db/dbRouter.js';

const router = Router();
const TOKEN_REGEX = /^[a-f0-9]{8,32}$/i;

function isAllowedPartnerUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isAllowed = config.allowedRedirectHosts.some(
    (allowedHost) => host === allowedHost || host.endsWith(`.${allowedHost}`)
  );

  return isAllowed ? parsed.toString() : null;
}

router.get('/:token', async (req, res) => {
  // Гарантируем, что поисковые роботы никогда не индексируют трекер партнёрских редиректов
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  const token = String(req.params.token || '');
  if (!TOKEN_REGEX.test(token)) {
    return res.status(400).send('Некорректный формат ссылки перехода.');
  }

  try {
    const raw = await redis.get(`go:${token}`);
    if (!raw) {
      return res.status(404).send('Ссылка на билет устарела. Повторите поиск рейсов на сайте.');
    }

    const payload = JSON.parse(raw);
    const safeUrl = isAllowedPartnerUrl(payload.affiliateUrl);
    if (!safeUrl) {
      return res.status(400).send('Некорректная или неразрешённая партнёрская ссылка.');
    }

    if (pool) {
      const reqHint = getRequestResidencyHint(req);
      const writeClick = async () => {
        const targetPool = payload.telegramId
          ? (
              await resolveUserShard(payload.telegramId, {
                ...reqHint,
                explicitResidency: payload.residency || reqHint.explicitResidency,
              })
            ).pool
          : getPoolForShard(
              resolveInitialShard({
                ...reqHint,
                explicitResidency: payload.residency || reqHint.explicitResidency,
              })
            );

        if (!targetPool) return;
        await targetPool.query(
          `INSERT INTO partner_clicks (
             telegram_id, marketplace, external_id, product_title,
             price_rub, price_original, currency, origin, destination,
             departure_date, user_source, sub_id
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            payload.telegramId ?? null,
            payload.marketplace,
            payload.externalId,
            payload.title,
            payload.priceRub ?? null,
            payload.priceOriginal ?? null,
            payload.currency || 'RUB',
            payload.origin || null,
            payload.destination || null,
            payload.departureDate || null,
            payload.userSource || 'web',
            payload.subId || null,
          ]
        );
      };
      writeClick().catch((e) => logger.error('click_log_error', { error: e.message }));
    }

    logger.info('partner_clickout', {
      marketplace: payload.marketplace,
      origin: payload.origin || null,
      destination: payload.destination || null,
      currency: payload.currency || 'RUB',
      priceRub: payload.priceRub ?? null,
      userSource: payload.userSource || 'web',
    });

    return res.redirect(302, safeUrl);
  } catch (err) {
    console.error('Redirect error:', err);
    return res.status(500).send('Ошибка перенаправления.');
  }
});

export default router;
