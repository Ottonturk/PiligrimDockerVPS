import { isShardingEnabled, pool, ruPool } from './pool.js';
import { redis } from './redis.js';

/**
 * Региональный роутер БД по резидентству (152-ФЗ ч. 5 ст. 18):
 * - Каждый пользователь (telegram_id) принадлежит СТРОГО ОДНОМУ домашнему шарду:
 *   • 'RU'     -> Московская PostgreSQL (DATABASE_URL_RU, строго в РФ)
 *   • 'GLOBAL' -> Международная PostgreSQL (DATABASE_URL, США)
 * - Отсутствие дублирования гарантирует нулевую рассинхронизацию между БД.
 * - Если DATABASE_URL_RU не задана, роутер прозрачно работает в single-DB режиме на pool.
 */

export const SHARD_RU = 'RU';
export const SHARD_GLOBAL = 'GLOBAL';
const SHARD_CACHE_TTL_SEC = 7 * 86400; // 7 дней

export function normalizeShard(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  if (clean === SHARD_RU) return SHARD_RU;
  if (clean === SHARD_GLOBAL) return SHARD_GLOBAL;
  return null;
}

/**
 * Определяет домашний шард для НОВОГО пользователя (первичный сбор данных).
 * Приоритет:
 * 1) Явно переданный residency ('RU' | 'GLOBAL')
 * 2) Язык интерфейса/Telegram ('en' -> GLOBAL, 'ru' -> RU)
 * 3) Регион оплаты ('GLOBAL' без русского языка -> GLOBAL)
 * 4) Заголовок Edge-узла ('GLOBAL' -> GLOBAL, иначе 'RU')
 */
export function resolveInitialShard({
  explicitResidency = null,
  language = null,
  paymentRegion = null,
  edgeRegion = null,
} = {}) {
  const explicit = normalizeShard(explicitResidency);
  if (explicit) return explicit;

  const cleanLang = String(language || '').trim().toLowerCase();
  if (cleanLang === 'en' || cleanLang.startsWith('en-') || cleanLang.startsWith('en_')) {
    return SHARD_GLOBAL;
  }
  if (cleanLang === 'ru' || cleanLang.startsWith('ru-') || cleanLang.startsWith('ru_')) {
    return SHARD_RU;
  }

  if (String(paymentRegion || '').trim().toUpperCase() === 'GLOBAL') {
    return SHARD_GLOBAL;
  }

  if (normalizeShard(edgeRegion) === SHARD_GLOBAL) {
    return SHARD_GLOBAL;
  }

  return SHARD_RU;
}

/**
 * Извлекает подсказки резидентства из HTTP-заголовков входящего запроса.
 */
export function getRequestResidencyHint(req) {
  const explicitHeader = normalizeShard(req?.header?.('X-User-Residency'));
  const acceptLang = String(req?.header?.('Accept-Language') || '').trim().toLowerCase();
  let language = null;
  if (acceptLang.startsWith('ru')) language = 'ru';
  else if (acceptLang.startsWith('en')) language = 'en';

  const edgeNode = String(req?.header?.('X-Edge-Node') || '').trim().toLowerCase();
  const edgeRegion = edgeNode.startsWith('msk') || edgeNode.startsWith('ru') ? SHARD_RU : null;

  return {
    explicitResidency: explicitHeader,
    language,
    edgeRegion,
  };
}

export function getPoolForShard(shard) {
  if (!isShardingEnabled()) {
    return pool;
  }
  return normalizeShard(shard) === SHARD_RU ? ruPool : pool;
}

export function getActiveShards() {
  if (!pool && !ruPool) return [];
  if (!isShardingEnabled()) {
    return [{ shard: SHARD_GLOBAL, pool }];
  }
  return [
    { shard: SHARD_RU, pool: ruPool },
    { shard: SHARD_GLOBAL, pool },
  ];
}

export async function setCachedUserShard(telegramId, shard) {
  const tgId = Number(telegramId);
  const cleanShard = normalizeShard(shard);
  if (!Number.isFinite(tgId) || tgId <= 0 || !cleanShard) return;
  try {
    await redis.setEx(`shard:tg:${tgId}`, SHARD_CACHE_TTL_SEC, cleanShard);
  } catch {
    // Redis недоступен — не блокируем работу БД
  }
}

async function userExistsInPool(targetPool, tgId) {
  if (!targetPool) return false;
  try {
    const res = await targetPool.query(
      `SELECT 1 FROM users WHERE telegram_id = $1
       UNION ALL
       SELECT 1 FROM price_alerts WHERE telegram_id = $1
       LIMIT 1`,
      [tgId]
    );
    return res.rows.length > 0;
  } catch {
    return false;
  }
}

/**
 * Находит существующий домашний шард пользователя или назначает его при первом обращении.
 * Гарантирует, что существующий пользователь никогда не будет продублирован во втором шарде.
 */
export async function resolveUserShard(telegramId, hints = {}) {
  if (!isShardingEnabled()) {
    return { shard: SHARD_GLOBAL, pool };
  }

  const tgId = Number(telegramId);
  if (!Number.isFinite(tgId) || tgId <= 0) {
    const fallbackShard = resolveInitialShard(hints);
    return { shard: fallbackShard, pool: getPoolForShard(fallbackShard) };
  }

  // 1. Быстрый кэш привязки в Redis
  try {
    const cached = normalizeShard(await redis.get(`shard:tg:${tgId}`));
    if (cached) {
      return { shard: cached, pool: getPoolForShard(cached) };
    }
  } catch {
    // продолжаем к проверке БД
  }

  // 2. Проверяем наличие пользователя в RU-шарде, затем в GLOBAL-шарде
  if (await userExistsInPool(ruPool, tgId)) {
    await setCachedUserShard(tgId, SHARD_RU);
    return { shard: SHARD_RU, pool: ruPool };
  }
  if (await userExistsInPool(pool, tgId)) {
    await setCachedUserShard(tgId, SHARD_GLOBAL);
    return { shard: SHARD_GLOBAL, pool };
  }

  // 3. Новый пользователь — первичный сбор идёт в домашний шард по резидентству
  const initialShard = resolveInitialShard(hints);
  await setCachedUserShard(tgId, initialShard);
  return { shard: initialShard, pool: getPoolForShard(initialShard) };
}
