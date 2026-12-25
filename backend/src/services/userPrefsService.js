import { pool } from '../db/pool.js';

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
    const { rows } = await pool.query(
      'SELECT language FROM users WHERE telegram_id = $1 LIMIT 1',
      [tgId]
    );
    return normalizeUserLanguage(rows[0]?.language);
  }

  return memoryLanguages.get(tgId) || null;
}

export async function setUserLanguage(telegramId, language, username = null) {
  const tgId = Number(telegramId);
  const normalized = normalizeUserLanguage(language);
  if (!Number.isFinite(tgId) || tgId <= 0 || !normalized) {
    return null;
  }

  if (pool) {
    await pool.query(
      `INSERT INTO users (telegram_id, username, language)
       VALUES ($1, $2, $3)
       ON CONFLICT (telegram_id) DO UPDATE
       SET language = EXCLUDED.language,
           username = COALESCE(EXCLUDED.username, users.username)`,
      [tgId, username ? String(username).slice(0, 255) : null, normalized]
    );
    return normalized;
  }

  memoryLanguages.set(tgId, normalized);
  return normalized;
}
