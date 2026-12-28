import { pool } from '../db/pool.js';
import { getActiveShards, requireUserShard, resolveUserShard } from '../db/dbRouter.js';
import { redis } from '../db/redis.js';
import { logger } from '../utils/logger.js';

export const CURRENT_CONSENT_VERSION = '2026-12-v2';

const memoryLanguages = new Map();
const memoryConsents = new Map();

export function normalizeUserLanguage(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'en' || clean.startsWith('en-') || clean.startsWith('en_')) {
    return 'en';
  }
  if (clean === 'ru' || clean.startsWith('ru-') || clean.startsWith('ru_')) {
    return 'ru';
  }
  return null;
}

export async function getUserLanguage(telegramId) {
  const tgId = Number(telegramId);
  if (!Number.isFinite(tgId) || tgId <= 0) return null;

  if (pool) {
    const { pool: targetPool } = await resolveUserShard(tgId);
    if (!targetPool) return null;
    const { rows } = await targetPool.query(
      'SELECT language FROM users WHERE telegram_id = $1 LIMIT 1',
      [tgId]
    );
    return normalizeUserLanguage(rows[0]?.language);
  }

  return memoryLanguages.get(tgId) || null;
}

/**
 * Сохраняет язык пользователя (минимизация ПД по ст. 5 152-ФЗ: username не сохраняется в БД).
 */
export async function setUserLanguage(telegramId, language, hints = {}) {
  const tgId = Number(telegramId);
  const normalized = normalizeUserLanguage(language);
  if (!Number.isFinite(tgId) || tgId <= 0 || !normalized) {
    return null;
  }

  if (pool) {
    const { shard, pool: targetPool } = await requireUserShard(tgId, {
      ...hints,
      language: normalized,
    });
    await targetPool.query(
      `INSERT INTO users (telegram_id, username, language, data_residency)
       VALUES ($1, NULL, $2, $3)
       ON CONFLICT (telegram_id) DO UPDATE
       SET language = EXCLUDED.language,
           username = NULL`,
      [tgId, normalized, shard]
    );
    return normalized;
  }

  memoryLanguages.set(tgId, normalized);
  return normalized;
}

/**
 * Проверяет наличие зафиксированного согласия субъекта ПД (ст. 9 152-ФЗ).
 */
export async function getUserConsentStatus(telegramId, hints = {}) {
  const tgId = Number(telegramId);
  if (!Number.isFinite(tgId) || tgId <= 0) {
    return {
      consented: false,
      consentAcceptedAt: null,
      consentVersion: null,
      currentVersion: CURRENT_CONSENT_VERSION,
    };
  }

  if (pool) {
    const resolved = await resolveUserShard(tgId, hints);
    if (!resolved.pool) {
      return {
        consented: false,
        consentAcceptedAt: null,
        consentVersion: null,
        currentVersion: CURRENT_CONSENT_VERSION,
        unavailable: Boolean(resolved.unavailable),
      };
    }
    const { rows } = await resolved.pool.query(
      `SELECT consent_accepted_at, consent_version, language
       FROM users
       WHERE telegram_id = $1
       LIMIT 1`,
      [tgId]
    );
    const row = rows[0];
    return {
      consented: Boolean(row?.consent_accepted_at),
      consentAcceptedAt: row?.consent_accepted_at ? new Date(row.consent_accepted_at).toISOString() : null,
      consentVersion: row?.consent_version || null,
      language: normalizeUserLanguage(row?.language),
      currentVersion: CURRENT_CONSENT_VERSION,
    };
  }

  const mem = memoryConsents.get(tgId);
  return {
    consented: Boolean(mem?.consentAcceptedAt),
    consentAcceptedAt: mem?.consentAcceptedAt || null,
    consentVersion: mem?.consentVersion || null,
    language: memoryLanguages.get(tgId) || null,
    currentVersion: CURRENT_CONSENT_VERSION,
  };
}

/**
 * Фиксирует явное согласие пользователя на обработку ПД (ст. 9 152-ФЗ) в его домашнем шарде.
 */
export async function recordUserConsent(
  telegramId,
  { version = CURRENT_CONSENT_VERSION, language = null, hints = {} } = {}
) {
  const tgId = Number(telegramId);
  if (!Number.isFinite(tgId) || tgId <= 0) return null;

  const cleanVersion = String(version || CURRENT_CONSENT_VERSION).trim().slice(0, 32) || CURRENT_CONSENT_VERSION;
  const cleanLang = normalizeUserLanguage(language);

  if (pool) {
    const { shard, pool: targetPool } = await requireUserShard(tgId, {
      ...hints,
      language: cleanLang || hints.language,
    });
    const { rows } = await targetPool.query(
      `INSERT INTO users (telegram_id, username, language, data_residency, consent_accepted_at, consent_version)
       VALUES ($1, NULL, COALESCE($2, 'ru'), $3, NOW(), $4)
       ON CONFLICT (telegram_id) DO UPDATE
       SET username = NULL,
           language = COALESCE($2, users.language),
           consent_accepted_at = COALESCE(users.consent_accepted_at, NOW()),
           consent_version = $4
       RETURNING consent_accepted_at, consent_version, language`,
      [tgId, cleanLang, shard, cleanVersion]
    );
    const row = rows[0];
    logger.info('user_consent_recorded', { shard, version: cleanVersion });
    return {
      consented: true,
      consentAcceptedAt: row?.consent_accepted_at ? new Date(row.consent_accepted_at).toISOString() : new Date().toISOString(),
      consentVersion: row?.consent_version || cleanVersion,
      language: normalizeUserLanguage(row?.language),
      currentVersion: CURRENT_CONSENT_VERSION,
    };
  }

  const nowIso = new Date().toISOString();
  memoryConsents.set(tgId, { consentAcceptedAt: nowIso, consentVersion: cleanVersion });
  if (cleanLang) memoryLanguages.set(tgId, cleanLang);
  return {
    consented: true,
    consentAcceptedAt: nowIso,
    consentVersion: cleanVersion,
    language: cleanLang || memoryLanguages.get(tgId) || null,
    currentVersion: CURRENT_CONSENT_VERSION,
  };
}

/**
 * Полное уничтожение персональных данных пользователя по его запросу (ст. 14, 21 152-ФЗ):
 * - удаляет все подписки (price_alerts), статистику дневных лимитов (user_daily_usage) и профиль (users);
 * - обезличивает partner_clicks (обнуляет telegram_id, сохраняя агрегированную статистику маршрутов);
 * - очищает привязку шарда в Redis.
 */
export async function deleteUserPersonalData(telegramId, { hints = {}, clearMemoryAlerts } = {}) {
  const tgId = Number(telegramId);
  if (!Number.isFinite(tgId) || tgId <= 0) {
    return { deleted: false, alertsDeleted: 0, usageDeleted: 0, clicksAnonymized: 0, userDeleted: false };
  }

  let alertsDeleted = 0;
  let usageDeleted = 0;
  let clicksAnonymized = 0;
  let userDeleted = false;

  if (pool) {
    const { shard, pool: targetPool } = await requireUserShard(tgId, hints);
    const [alertsRes, usageRes, clicksRes, userRes] = await Promise.all([
      targetPool.query('DELETE FROM price_alerts WHERE telegram_id = $1', [tgId]),
      targetPool.query('DELETE FROM user_daily_usage WHERE telegram_id = $1', [tgId]),
      targetPool.query('UPDATE partner_clicks SET telegram_id = NULL WHERE telegram_id = $1', [tgId]),
      targetPool.query('DELETE FROM users WHERE telegram_id = $1', [tgId]),
    ]);

    alertsDeleted = alertsRes.rowCount || 0;
    usageDeleted = usageRes.rowCount || 0;
    clicksAnonymized = clicksRes.rowCount || 0;
    userDeleted = (userRes.rowCount || 0) > 0;

    try {
      await redis.del(`shard:tg:${tgId}`);
    } catch {
      // Redis недоступен — не блокируем подтверждение удаления
    }

    logger.info('user_data_erased', {
      shard,
      alertsDeleted,
      usageDeleted,
      clicksAnonymized,
      userDeleted,
    });
  } else {
    if (typeof clearMemoryAlerts === 'function') {
      alertsDeleted = clearMemoryAlerts(tgId) || 0;
    }
    userDeleted = memoryLanguages.delete(tgId) || memoryConsents.delete(tgId);
    memoryLanguages.delete(tgId);
    memoryConsents.delete(tgId);
  }

  return {
    deleted: true,
    alertsDeleted,
    usageDeleted,
    clicksAnonymized,
    userDeleted,
  };
}

/**
 * Автоматическая очистка данных с истёкшим сроком хранения (ч. 7 ст. 5 152-ФЗ):
 * - удаляет истёкшие/неактивные подписки (> 7 дней после даты вылета);
 * - удаляет дневную статистику лимитов старше 30 дней;
 * - обнуляет устаревшие username в таблице users (минимизация ПД).
 */
export async function purgeExpiredPersonalData() {
  const activeShards = getActiveShards();
  if (activeShards.length === 0) return [];

  const reports = [];
  for (const { shard, pool: shardPool } of activeShards) {
    try {
      const [expiredAlertsRes, expiredUsageRes, scrubUsernameRes] = await Promise.all([
        shardPool.query(
          `DELETE FROM price_alerts
           WHERE departure_date < CURRENT_DATE - INTERVAL '7 days'
              OR (is_active = FALSE AND created_at < NOW() - INTERVAL '7 days')`
        ),
        shardPool.query(
          `DELETE FROM user_daily_usage
           WHERE usage_date < CURRENT_DATE - INTERVAL '30 days'`
        ),
        shardPool.query(
          `UPDATE users SET username = NULL WHERE username IS NOT NULL`
        ),
      ]);

      const report = {
        shard,
        expiredAlertsDeleted: expiredAlertsRes.rowCount || 0,
        expiredUsageDeleted: expiredUsageRes.rowCount || 0,
        usernamesScrubbed: scrubUsernameRes.rowCount || 0,
      };
      reports.push(report);

      if (
        report.expiredAlertsDeleted > 0 ||
        report.expiredUsageDeleted > 0 ||
        report.usernamesScrubbed > 0
      ) {
        logger.info('retention_cleanup_completed', report);
      }
    } catch (err) {
      logger.warn('retention_cleanup_failed', { shard, error: err.message });
    }
  }

  return reports;
}
