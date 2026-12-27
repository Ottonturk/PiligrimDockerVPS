import { pool } from '../db/pool.js';
import { requireUserShard, resolveUserShard } from '../db/dbRouter.js';

const memoryLanguages = new Map();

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

export async function setUserLanguage(telegramId, language, username = null, hints = {}) {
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
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (telegram_id) DO UPDATE
       SET language = EXCLUDED.language,
           username = COALESCE(EXCLUDED.username, users.username)`,
      [tgId, username ? String(username).slice(0, 255) : null, normalized, shard]
    );
    return normalized;
  }

  memoryLanguages.set(tgId, normalized);
  return normalized;
}
