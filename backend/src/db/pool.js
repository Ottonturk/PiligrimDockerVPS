import pg from 'pg';
const { Pool } = pg;

const dbUrl = (process.env.DATABASE_URL || '').trim();
const dbUrlRu = (process.env.DATABASE_URL_RU || '').trim();

export const pool = dbUrl
  ? new Pool({
      connectionString: dbUrl,
      connectionTimeoutMillis: 4000,
      query_timeout: 8000,
      idleTimeoutMillis: 30000,
    })
  : null;

export const ruPool =
  dbUrlRu && dbUrlRu !== dbUrl
    ? new Pool({
        connectionString: dbUrlRu,
        connectionTimeoutMillis: 2500,
        query_timeout: 4000,
        idleTimeoutMillis: 30000,
      })
    : null;

const RU_CIRCUIT_COOLDOWN_MS = 30_000;
let ruCircuitOpenUntil = 0;

export function isRuPoolAvailable(nowMs = Date.now()) {
  return Boolean(ruPool) && nowMs >= ruCircuitOpenUntil;
}

export function markRuPoolFailure(err, nowMs = Date.now()) {
  if (!ruPool) return;
  const wasAvailable = nowMs >= ruCircuitOpenUntil;
  ruCircuitOpenUntil = nowMs + RU_CIRCUIT_COOLDOWN_MS;
  if (wasAvailable) {
    console.warn(
      JSON.stringify({
        ts: new Date(nowMs).toISOString(),
        level: 'warn',
        component: 'db-ru-shard',
        event: 'circuit_open',
        cooldownMs: RU_CIRCUIT_COOLDOWN_MS,
        error: err?.message || 'RU shard unreachable',
      })
    );
  }
}

export function markRuPoolSuccess() {
  ruCircuitOpenUntil = 0;
}

export function resetRuCircuitForTest() {
  ruCircuitOpenUntil = 0;
}

export function isShardingEnabled() {
  return Boolean(pool && ruPool);
}

/**
 * Строгий режим 152-ФЗ (по умолчанию включён при активном RU-шарде):
 * при временной недоступности московской БД (ruPool) ПД российских пользователей
 * НИКОГДА не записываются в американскую БД (pool) — возвращается вежливый HTTP 503,
 * а поиск билетов, календарь и редиректы /go/:token продолжают работать на 100%.
 */
export function isStrictRuLocalizationEnabled(env = process.env) {
  return String(env.STRICT_RU_LOCALIZATION ?? 'true').trim().toLowerCase() !== 'false';
}

export function createRuShardUnavailableError() {
  const err = new Error(
    'Сервис хранения подписок РФ временно на обслуживании, попробуйте через пару минут (поиск билетов работает в обычном режиме).'
  );
  err.status = 503;
  err.code = 'RU_SHARD_UNAVAILABLE';
  return err;
}

export const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    telegram_id BIGINT PRIMARY KEY,
    username VARCHAR(255),
    region VARCHAR(10) DEFAULT 'RU',
    language VARCHAR(8) DEFAULT 'ru',
    data_residency VARCHAR(10) DEFAULT 'RU',
    consent_accepted_at TIMESTAMP WITH TIME ZONE,
    consent_version VARCHAR(32),
    default_sort VARCHAR(32) DEFAULT 'smart_score',
    only_official BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  );

  ALTER TABLE users ADD COLUMN IF NOT EXISTS region VARCHAR(10) DEFAULT 'RU';
  ALTER TABLE users ADD COLUMN IF NOT EXISTS language VARCHAR(8) DEFAULT 'ru';
  ALTER TABLE users ADD COLUMN IF NOT EXISTS data_residency VARCHAR(10) DEFAULT 'RU';
  ALTER TABLE users ADD COLUMN IF NOT EXISTS consent_accepted_at TIMESTAMP WITH TIME ZONE;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS consent_version VARCHAR(32);

  CREATE TABLE IF NOT EXISTS partner_clicks (
    id SERIAL PRIMARY KEY,
    telegram_id BIGINT,
    marketplace VARCHAR(32) NOT NULL,
    external_id VARCHAR(128) NOT NULL,
    product_title TEXT,
    price_rub NUMERIC(12, 2),
    price_original NUMERIC(12, 2),
    currency VARCHAR(8) DEFAULT 'RUB',
    origin VARCHAR(8),
    destination VARCHAR(8),
    departure_date DATE,
    user_source VARCHAR(16) DEFAULT 'web',
    sub_id VARCHAR(128),
    clicked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  );

  ALTER TABLE partner_clicks ADD COLUMN IF NOT EXISTS price_original NUMERIC(12, 2);
  ALTER TABLE partner_clicks ADD COLUMN IF NOT EXISTS currency VARCHAR(8) DEFAULT 'RUB';
  ALTER TABLE partner_clicks ADD COLUMN IF NOT EXISTS origin VARCHAR(8);
  ALTER TABLE partner_clicks ADD COLUMN IF NOT EXISTS destination VARCHAR(8);
  ALTER TABLE partner_clicks ADD COLUMN IF NOT EXISTS departure_date DATE;
  ALTER TABLE partner_clicks ADD COLUMN IF NOT EXISTS user_source VARCHAR(16) DEFAULT 'web';
  ALTER TABLE partner_clicks ADD COLUMN IF NOT EXISTS sub_id VARCHAR(128);

  CREATE TABLE IF NOT EXISTS user_daily_usage (
    telegram_id BIGINT NOT NULL,
    usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
    requests_count INT NOT NULL DEFAULT 1,
    PRIMARY KEY (telegram_id, usage_date)
  );

  CREATE TABLE IF NOT EXISTS price_alerts (
    id SERIAL PRIMARY KEY,
    telegram_id BIGINT NOT NULL,
    origin VARCHAR(8) NOT NULL,
    destination VARCHAR(8) NOT NULL,
    departure_date DATE NOT NULL,
    target_price_rub NUMERIC(12, 2) NOT NULL,
    last_price_rub NUMERIC(12, 2),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_checked_at TIMESTAMP WITH TIME ZONE,
    last_notified_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_partner_clicks_marketplace ON partner_clicks(marketplace);
  CREATE INDEX IF NOT EXISTS idx_partner_clicks_clicked_at ON partner_clicks(clicked_at);
  CREATE INDEX IF NOT EXISTS idx_partner_clicks_route ON partner_clicks(origin, destination);
  CREATE INDEX IF NOT EXISTS idx_price_alerts_user ON price_alerts(telegram_id, is_active);
  CREATE INDEX IF NOT EXISTS idx_price_alerts_active_date ON price_alerts(is_active, departure_date);
`;

export async function initDb() {
  if (!pool && !ruPool) {
    console.warn('DATABASE_URL is empty — running without PostgreSQL');
    return;
  }

  if (pool) {
    try {
      await pool.query(SCHEMA_SQL);
    } catch (err) {
      console.error('Global PostgreSQL shard init warning:', err.message);
    }
  }

  if (ruPool) {
    try {
      await ruPool.query(SCHEMA_SQL);
      console.log('Regional RU PostgreSQL shard initialized (DATABASE_URL_RU).');
    } catch (err) {
      console.error('RU PostgreSQL shard init warning:', err.message);
    }
  }
}

async function pingPool(targetPool, isRu = false) {
  if (!targetPool) return false;
  try {
    const res = await targetPool.query('SELECT 1 AS ok');
    const ok = res.rows[0]?.ok === 1;
    if (isRu && ok) markRuPoolSuccess();
    return ok;
  } catch (err) {
    if (isRu) markRuPoolFailure(err);
    return false;
  }
}

export async function checkDb() {
  return pingPool(pool, false);
}

export async function checkDbShards() {
  const [globalOk, ruOk] = await Promise.all([
    pingPool(pool, false),
    ruPool ? pingPool(ruPool, true) : Promise.resolve(null),
  ]);
  return {
    shardingEnabled: isShardingEnabled(),
    strictRuLocalization: isStrictRuLocalizationEnabled(),
    global: globalOk,
    ru: ruOk,
    ruCircuitOpen: Boolean(ruPool) && !isRuPoolAvailable(),
  };
}
