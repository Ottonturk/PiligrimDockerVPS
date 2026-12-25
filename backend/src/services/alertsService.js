import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { pool } from '../db/pool.js';
import { redis } from '../db/redis.js';
import { aggregateFlightSearch } from './searchAggregator.js';
import { getLiveFxRates } from './currencyService.js';
import { rankFlights } from './rankingService.js';
import { getUserLanguage } from './userPrefsService.js';

const MAX_ALERTS_PER_USER = 10;
const NOTIFY_COOLDOWN_HOURS = 12;

// Fallback-хранилище в памяти (для тестов/локального запуска без PostgreSQL)
let memorySeq = 1;
const memoryAlerts = new Map();

function normalizeRow(row) {
  if (!row) return null;
  const depDate =
    row.departure_date instanceof Date
      ? row.departure_date.toISOString().slice(0, 10)
      : String(row.departure_date || '').slice(0, 10);

  return {
    id: Number(row.id),
    telegramId: Number(row.telegram_id),
    origin: String(row.origin).toUpperCase(),
    destination: String(row.destination).toUpperCase(),
    departureDate: depDate,
    targetPriceRub: Number(row.target_price_rub),
    lastPriceRub: row.last_price_rub !== null && row.last_price_rub !== undefined ? Number(row.last_price_rub) : null,
    isActive: Boolean(row.is_active),
    lastCheckedAt: row.last_checked_at || null,
    lastNotifiedAt: row.last_notified_at || null,
    createdAt: row.created_at || null,
  };
}

export async function listUserAlerts(telegramId) {
  const tgId = Number(telegramId);
  if (pool) {
    const { rows } = await pool.query(
      `SELECT id, telegram_id, origin, destination, departure_date, target_price_rub,
              last_price_rub, is_active, last_checked_at, last_notified_at, created_at
       FROM price_alerts
       WHERE telegram_id = $1 AND is_active = TRUE
       ORDER BY departure_date ASC, id DESC`,
      [tgId]
    );
    return rows.map(normalizeRow);
  }

  return Array.from(memoryAlerts.values())
    .filter((a) => a.telegramId === tgId && a.isActive)
    .sort((a, b) => a.departureDate.localeCompare(b.departureDate) || b.id - a.id);
}

export async function createOrUpdateAlert({ telegramId, origin, destination, departureDate, targetPriceRub }) {
  const tgId = Number(telegramId);
  const o = String(origin).trim().toUpperCase();
  const d = String(destination).trim().toUpperCase();
  const dep = String(departureDate).trim();
  const target = Math.round(Number(targetPriceRub));

  if (pool) {
    // Если подписка на этот же маршрут и дату уже есть — обновляем целевую цену
    const existing = await pool.query(
      `SELECT id FROM price_alerts
       WHERE telegram_id = $1 AND origin = $2 AND destination = $3
         AND departure_date = $4 AND is_active = TRUE
       LIMIT 1`,
      [tgId, o, d, dep]
    );

    if (existing.rows.length > 0) {
      const { rows } = await pool.query(
        `UPDATE price_alerts
         SET target_price_rub = $1, last_notified_at = NULL
         WHERE id = $2
         RETURNING *`,
        [target, existing.rows[0].id]
      );
      return { alert: normalizeRow(rows[0]), updated: true };
    }

    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM price_alerts WHERE telegram_id = $1 AND is_active = TRUE`,
      [tgId]
    );
    if (countRes.rows[0].cnt >= MAX_ALERTS_PER_USER) {
      const err = new Error(`Достигнут лимит активных подписок (${MAX_ALERTS_PER_USER}). Удалите лишние в личном кабинете.`);
      err.status = 400;
      throw err;
    }

    const { rows } = await pool.query(
      `INSERT INTO price_alerts (telegram_id, origin, destination, departure_date, target_price_rub)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [tgId, o, d, dep, target]
    );
    return { alert: normalizeRow(rows[0]), updated: false };
  }

  // Fallback в памяти
  const allForUser = Array.from(memoryAlerts.values()).filter((a) => a.telegramId === tgId && a.isActive);
  const existingMem = allForUser.find(
    (a) => a.origin === o && a.destination === d && a.departureDate === dep
  );

  if (existingMem) {
    existingMem.targetPriceRub = target;
    existingMem.lastNotifiedAt = null;
    return { alert: { ...existingMem }, updated: true };
  }

  if (allForUser.length >= MAX_ALERTS_PER_USER) {
    const err = new Error(`Достигнут лимит активных подписок (${MAX_ALERTS_PER_USER}). Удалите лишние в личном кабинете.`);
    err.status = 400;
    throw err;
  }

  const created = {
    id: memorySeq++,
    telegramId: tgId,
    origin: o,
    destination: d,
    departureDate: dep,
    targetPriceRub: target,
    lastPriceRub: null,
    isActive: true,
    lastCheckedAt: null,
    lastNotifiedAt: null,
    createdAt: new Date().toISOString(),
  };
  memoryAlerts.set(created.id, created);
  return { alert: { ...created }, updated: false };
}

export async function deleteUserAlert(telegramId, alertId) {
  const tgId = Number(telegramId);
  const id = Number(alertId);

  if (pool) {
    const { rowCount } = await pool.query(
      `UPDATE price_alerts SET is_active = FALSE
       WHERE id = $1 AND telegram_id = $2 AND is_active = TRUE`,
      [id, tgId]
    );
    return rowCount > 0;
  }

  const existing = memoryAlerts.get(id);
  if (!existing || existing.telegramId !== tgId || !existing.isActive) {
    return false;
  }
  existing.isActive = false;
  return true;
}

async function getDueAlerts(limit = 25) {
  const today = new Date().toISOString().slice(0, 10);
  const cooldownMs = NOTIFY_COOLDOWN_HOURS * 3600_000;

  if (pool) {
    const { rows } = await pool.query(
      `SELECT pa.id, pa.telegram_id, pa.origin, pa.destination, pa.departure_date,
              pa.target_price_rub, pa.last_price_rub, pa.is_active,
              pa.last_checked_at, pa.last_notified_at, pa.created_at,
              COALESCE(u.language, 'ru') AS user_language
       FROM price_alerts pa
       LEFT JOIN users u ON u.telegram_id = pa.telegram_id
       WHERE pa.is_active = TRUE
         AND pa.departure_date >= CURRENT_DATE
         AND (pa.last_notified_at IS NULL OR pa.last_notified_at < NOW() - INTERVAL '12 hours')
       ORDER BY pa.last_checked_at ASC NULLS FIRST, pa.id ASC
       LIMIT $1`,
      [limit]
    );
    return rows.map((row) => ({
      ...normalizeRow(row),
      language: row.user_language === 'en' ? 'en' : 'ru',
    }));
  }

  const now = Date.now();
  const due = Array.from(memoryAlerts.values())
    .filter((a) => {
      if (!a.isActive || a.departureDate < today) return false;
      if (!a.lastNotifiedAt) return true;
      return now - new Date(a.lastNotifiedAt).getTime() >= cooldownMs;
    })
    .slice(0, limit);

  return Promise.all(
    due.map(async (item) => ({
      ...item,
      language: (await getUserLanguage(item.telegramId)) || 'ru',
    }))
  );
}

async function markAlertChecked(alertId, lastPriceRub, notified) {
  const nowIso = new Date().toISOString();
  if (pool) {
    if (notified) {
      await pool.query(
        `UPDATE price_alerts
         SET last_price_rub = $1, last_checked_at = NOW(), last_notified_at = NOW()
         WHERE id = $2`,
        [lastPriceRub, alertId]
      );
    } else {
      await pool.query(
        `UPDATE price_alerts
         SET last_price_rub = $1, last_checked_at = NOW()
         WHERE id = $2`,
        [lastPriceRub, alertId]
      );
    }
    return;
  }

  const mem = memoryAlerts.get(alertId);
  if (mem) {
    mem.lastPriceRub = lastPriceRub;
    mem.lastCheckedAt = nowIso;
    if (notified) mem.lastNotifiedAt = nowIso;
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

/**
 * Фоновая проверка активных подписок на снижение цены.
 * Группирует подписки по (origin, destination, departureDate), чтобы не делать лишних запросов в API.
 */
export async function checkDueAlerts({ limit = 25 } = {}) {
  const dueAlerts = await getDueAlerts(limit);
  if (dueAlerts.length === 0) {
    return { checked: 0, triggered: [] };
  }

  const fxRates = await getLiveFxRates();
  const domain = (process.env.DOMAIN_NAME || config.domainName).replace(/\/$/, '');

  // Группируем по маршруту и дате
  const routeGroups = new Map();
  for (const alert of dueAlerts) {
    const key = `${alert.origin}:${alert.destination}:${alert.departureDate}`;
    if (!routeGroups.has(key)) routeGroups.set(key, []);
    routeGroups.get(key).push(alert);
  }

  const triggered = [];

  for (const alertsForRoute of routeGroups.values()) {
    const sample = alertsForRoute[0];
    let ranked = [];
    try {
      const rawFlights = await aggregateFlightSearch({
        origin: sample.origin,
        destination: sample.destination,
        departureDate: sample.departureDate,
        adults: 1,
      });
      ranked = rankFlights(rawFlights, { sortBy: 'price_asc', fxRates });
    } catch (err) {
      console.warn(`Alert route check failed (${sample.origin}-${sample.destination}):`, err.message);
      continue;
    }

    const bestFlight = ranked[0];
    const bestOffer = bestFlight?.offers?.[0];
    if (!bestFlight || !bestOffer) {
      continue;
    }

    const bestPriceRub = Math.round(bestFlight.bestPriceRub);
    const firstSeg = bestFlight.itineraries?.[0]?.segments?.[0];

    for (const alert of alertsForRoute) {
      const shouldNotify = bestPriceRub <= alert.targetPriceRub;
      await markAlertChecked(alert.id, bestPriceRub, shouldNotify);

      if (shouldNotify) {
        const token = crypto.randomBytes(6).toString('hex');
        const subId = `alert_tg_${alert.origin}_${alert.destination}`.slice(0, 64);
        const targetUrl = appendSubId(bestOffer.affiliateUrl, subId);

        await redis.setEx(
          `go:${token}`,
          86400,
          JSON.stringify({
            telegramId: alert.telegramId,
            userSource: 'telegram',
            marketplace: bestOffer.source,
            externalId: bestOffer.offerId,
            title: `${alert.origin}-${alert.destination} ${alert.departureDate}`,
            priceRub: bestPriceRub,
            priceOriginal: bestOffer.priceOriginal,
            currency: bestOffer.currency,
            origin: alert.origin,
            destination: alert.destination,
            departureDate: alert.departureDate,
            subId,
            affiliateUrl: targetUrl,
          })
        );

        triggered.push({
          alertId: alert.id,
          telegramId: alert.telegramId,
          language: alert.language === 'en' ? 'en' : 'ru',
          origin: alert.origin,
          destination: alert.destination,
          departureDate: alert.departureDate,
          targetPriceRub: alert.targetPriceRub,
          bestPriceRub,
          priceOriginal: bestOffer.priceOriginal,
          currency: bestOffer.currency,
          airline: firstSeg?.carrierName || firstSeg?.carrierCode || '',
          flightNumber: firstSeg?.flightNumber || '',
          maxStops: bestFlight.maxStops,
          redirectUrl: `${domain}/go/${token}`,
        });
      }
    }
  }

  return { checked: dueAlerts.length, triggered };
}
