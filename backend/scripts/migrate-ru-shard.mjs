#!/usr/bin/env node
/**
 * Безопасная миграция данных российских пользователей из GLOBAL БД (США) в RU БД (Москва)
 * для соблюдения ч. 5 ст. 18 152-ФЗ без дублирования и рассинхронизации.
 *
 * Режимы запуска (внутри контейнера backend на US VPS или локально с доступом к обеим БД):
 *   1. Dry-run (по умолчанию, ничего не меняет):
 *        node scripts/migrate-ru-shard.mjs
 *   2. Копирование RU-пользователей и их подписок/кликов в DATABASE_URL_RU (идемпотентно):
 *        node scripts/migrate-ru-shard.mjs --apply
 *   3. Очистка перенесённых RU-записей из US DATABASE_URL (ТОЛЬКО после 24–48ч проверки!):
 *        node scripts/migrate-ru-shard.mjs --purge-source
 */

import pg from 'pg';
import { SCHEMA_SQL } from '../src/db/pool.js';

const { Pool } = pg;

const args = new Set(process.argv.slice(2));
const applyMode = args.has('--apply');
const purgeSourceMode = args.has('--purge-source');

const sourceUrl = (process.env.DATABASE_URL || '').trim();
const targetRuUrl = (process.env.DATABASE_URL_RU || '').trim();

if (!sourceUrl || !targetRuUrl) {
  console.error('Ошибка: требуются обе переменные DATABASE_URL (US/GLOBAL) и DATABASE_URL_RU (Moscow/RU).');
  process.exit(1);
}

if (sourceUrl === targetRuUrl) {
  console.error('Ошибка: DATABASE_URL и DATABASE_URL_RU указывают на одну и ту же базу.');
  process.exit(1);
}

const sourcePool = new Pool({ connectionString: sourceUrl });
const targetPool = new Pool({ connectionString: targetRuUrl });

function isRuUserRow(userRow) {
  const residency = String(userRow.data_residency || '').trim().toUpperCase();
  if (residency === 'GLOBAL') return false;
  if (residency === 'RU') return true;
  const lang = String(userRow.language || 'ru').trim().toLowerCase();
  if (lang === 'en') return false;
  return true;
}

async function main() {
  try {
    // 1. Убеждаемся, что схема актуальна на обеих базах
    await sourcePool.query(SCHEMA_SQL);
    await targetPool.query(SCHEMA_SQL);

    // 2. Собираем всех пользователей из US БД + telegram_id, которые есть только в price_alerts
    const { rows: usersRows } = await sourcePool.query(
      `SELECT telegram_id, username, region, language, data_residency, default_sort, only_official, created_at
       FROM users`
    );
    const { rows: orphanAlertUsers } = await sourcePool.query(
      `SELECT DISTINCT telegram_id FROM price_alerts
       WHERE telegram_id NOT IN (SELECT telegram_id FROM users)`
    );

    const ruUsers = [];
    const globalUserIds = new Set();

    for (const row of usersRows) {
      if (isRuUserRow(row)) {
        ruUsers.push(row);
      } else {
        globalUserIds.add(Number(row.telegram_id));
      }
    }

    for (const orphan of orphanAlertUsers) {
      const tgId = Number(orphan.telegram_id);
      if (!globalUserIds.has(tgId)) {
        ruUsers.push({
          telegram_id: tgId,
          username: null,
          region: 'RU',
          language: 'ru',
          data_residency: 'RU',
          default_sort: 'smart_score',
          only_official: false,
          created_at: new Date(),
        });
      }
    }

    const ruIds = ruUsers.map((u) => Number(u.telegram_id));

    const alertsRes = ruIds.length
      ? await sourcePool.query(
          `SELECT id, telegram_id, origin, destination, departure_date, target_price_rub,
                  last_price_rub, is_active, last_checked_at, last_notified_at, created_at
           FROM price_alerts WHERE telegram_id = ANY($1::bigint[])`,
          [ruIds]
        )
      : { rows: [] };

    const usageRes = ruIds.length
      ? await sourcePool.query(
          `SELECT telegram_id, usage_date, requests_count
           FROM user_daily_usage WHERE telegram_id = ANY($1::bigint[])`,
          [ruIds]
        )
      : { rows: [] };

    const clicksRes = ruIds.length
      ? await sourcePool.query(
          `SELECT telegram_id, marketplace, external_id, product_title, price_rub, price_original,
                  currency, origin, destination, departure_date, user_source, sub_id, clicked_at
           FROM partner_clicks WHERE telegram_id = ANY($1::bigint[])`,
          [ruIds]
        )
      : { rows: [] };

    console.log('=== План миграции RU-шарда (152-ФЗ) ===');
    console.log(`Остаются в GLOBAL (США): ${globalUserIds.size} пользователей`);
    console.log(`Переносятся в RU (Москва):`);
    console.log(`  • users:            ${ruUsers.length}`);
    console.log(`  • price_alerts:     ${alertsRes.rows.length}`);
    console.log(`  • user_daily_usage: ${usageRes.rows.length}`);
    console.log(`  • partner_clicks:   ${clicksRes.rows.length}`);

    if (!applyMode && !purgeSourceMode) {
      console.log('\n[DRY-RUN] Изменения НЕ внесены. Для переноса запустите с флагом --apply.');
      return;
    }

    if (applyMode && ruIds.length > 0) {
      console.log('\nВыполняется идемпотентный перенос в RU PostgreSQL...');

      for (const u of ruUsers) {
        await targetPool.query(
          `INSERT INTO users (telegram_id, username, region, language, data_residency, default_sort, only_official, created_at)
           VALUES ($1, $2, $3, $4, 'RU', $5, $6, $7)
           ON CONFLICT (telegram_id) DO UPDATE
           SET username = COALESCE(EXCLUDED.username, users.username),
               language = COALESCE(EXCLUDED.language, users.language),
               data_residency = 'RU'`,
          [
            u.telegram_id,
            u.username,
            u.region || 'RU',
            u.language || 'ru',
            u.default_sort || 'smart_score',
            Boolean(u.only_official),
            u.created_at || new Date(),
          ]
        );
      }

      for (const a of alertsRes.rows) {
        const exists = await targetPool.query(
          `SELECT id FROM price_alerts
           WHERE telegram_id = $1 AND origin = $2 AND destination = $3
             AND departure_date = $4 AND is_active = $5
           LIMIT 1`,
          [a.telegram_id, a.origin, a.destination, a.departure_date, a.is_active]
        );
        if (exists.rows.length === 0) {
          await targetPool.query(
            `INSERT INTO price_alerts (
               telegram_id, origin, destination, departure_date, target_price_rub,
               last_price_rub, is_active, last_checked_at, last_notified_at, created_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              a.telegram_id,
              a.origin,
              a.destination,
              a.departure_date,
              a.target_price_rub,
              a.last_price_rub,
              a.is_active,
              a.last_checked_at,
              a.last_notified_at,
              a.created_at,
            ]
          );
        }
      }

      for (const u of usageRes.rows) {
        await targetPool.query(
          `INSERT INTO user_daily_usage (telegram_id, usage_date, requests_count)
           VALUES ($1, $2, $3)
           ON CONFLICT (telegram_id, usage_date) DO UPDATE
           SET requests_count = GREATEST(user_daily_usage.requests_count, EXCLUDED.requests_count)`,
          [u.telegram_id, u.usage_date, u.requests_count]
        );
      }

      for (const c of clicksRes.rows) {
        const exists = await targetPool.query(
          `SELECT id FROM partner_clicks
           WHERE telegram_id = $1 AND external_id = $2 AND clicked_at = $3
           LIMIT 1`,
          [c.telegram_id, c.external_id, c.clicked_at]
        );
        if (exists.rows.length === 0) {
          await targetPool.query(
            `INSERT INTO partner_clicks (
               telegram_id, marketplace, external_id, product_title, price_rub, price_original,
               currency, origin, destination, departure_date, user_source, sub_id, clicked_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
            [
              c.telegram_id,
              c.marketplace,
              c.external_id,
              c.product_title,
              c.price_rub,
              c.price_original,
              c.currency,
              c.origin,
              c.destination,
              c.departure_date,
              c.user_source,
              c.sub_id,
              c.clicked_at,
            ]
          );
        }
      }

      const [tUsers, tAlerts] = await Promise.all([
        targetPool.query('SELECT COUNT(*)::int AS cnt FROM users'),
        targetPool.query('SELECT COUNT(*)::int AS cnt FROM price_alerts WHERE is_active = TRUE'),
      ]);
      console.log(`✅ Перенос завершён! В RU PostgreSQL сейчас: users=${tUsers.rows[0].cnt}, active_alerts=${tAlerts.rows[0].cnt}`);
      console.log('Следующий шаг: перезапустите backend с DATABASE_URL_RU, проверьте /api/health (dbShards.ru = true),');
      console.log('а через 24–48 ч стабильной работы запустите --purge-source для удаления RU-записей из US БД.');
    }

    if (purgeSourceMode && ruIds.length > 0) {
      // Сверяем, что все RU-пользователи действительно присутствуют в targetPool перед удалением из US!
      const verify = await targetPool.query(
        'SELECT COUNT(*)::int AS cnt FROM users WHERE telegram_id = ANY($1::bigint[])',
        [ruIds]
      );
      if (verify.rows[0].cnt < ruIds.length) {
        console.error(
          `ОТМЕНА --purge-source: в RU БД найдено только ${verify.rows[0].cnt} из ${ruIds.length} пользователей! Сначала выполните --apply.`
        );
        process.exit(1);
      }

      console.log(`\nУдаляем ${ruIds.length} перенесённых RU-пользователей и их записи из US БД...`);
      await sourcePool.query('DELETE FROM price_alerts WHERE telegram_id = ANY($1::bigint[])', [ruIds]);
      await sourcePool.query('DELETE FROM user_daily_usage WHERE telegram_id = ANY($1::bigint[])', [ruIds]);
      await sourcePool.query('DELETE FROM partner_clicks WHERE telegram_id = ANY($1::bigint[])', [ruIds]);
      await sourcePool.query('DELETE FROM users WHERE telegram_id = ANY($1::bigint[])', [ruIds]);
      console.log('✅ Очистка US БД от перенесённых RU-записей завершена! 100% RU-данных хранятся строго в РФ.');
    }
  } finally {
    await sourcePool.end();
    await targetPool.end();
  }
}

main().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
