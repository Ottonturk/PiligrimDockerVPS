import express from 'express';
import { config } from './config/env.js';
import { checkDbShards, initDb } from './db/pool.js';
import { getActiveShards } from './db/dbRouter.js';
import { connectRedis, redis } from './db/redis.js';
import { getEnabledProviderKeys } from './services/searchAggregator.js';
import { isTravelpayoutsMockMode } from './adapters/travelpayoutsAdapter.js';
import { getDirectoryStats, warmReferenceDirectories } from './services/locationsService.js';
import { purgeExpiredPersonalData } from './services/userPrefsService.js';
import searchRoutes from './routes/search.routes.js';
import calendarRoutes from './routes/calendar.routes.js';
import exploreRoutes from './routes/explore.routes.js';
import locationsRoutes from './routes/locations.routes.js';
import alertsRoutes from './routes/alerts.routes.js';
import ratesRoutes from './routes/rates.routes.js';
import usersRoutes from './routes/users.routes.js';
import goRoutes from './routes/go.routes.js';
import { httpAccessLogger, logger } from './utils/logger.js';

const app = express();
const PORT = config.port;

app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));
app.use(httpAccessLogger);

// Поисковики не должны индексировать JSON API
app.use('/api', (_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

app.get('/api/health', async (_req, res) => {
  let dbShards = { shardingEnabled: false, global: false, ru: null };
  let redisOk = false;
  try {
    dbShards = await checkDbShards();
  } catch {}
  try {
    redisOk = redis.isOpen && (await redis.ping()) === 'PONG';
  } catch {}

  const dbOk = dbShards.shardingEnabled
    ? Boolean(dbShards.global && dbShards.ru)
    : Boolean(dbShards.global);

  res.json({
    status: 'ok',
    service: 'piligrim-flights-backend',
    providers: getEnabledProviderKeys(),
    travelpayoutsMode: isTravelpayoutsMockMode() ? 'mock' : 'live',
    directory: getDirectoryStats(),
    db: dbOk,
    dbShards,
    redis: redisOk,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/v1/stats', async (req, res) => {
  const userId = req.header('X-Telegram-User-Id');
  if (!userId || !config.adminIds.includes(String(userId).trim())) {
    return res.status(403).json({ error: 'Доступ запрещен' });
  }

  const activeShards = getActiveShards();
  if (activeShards.length === 0) {
    return res.json({ totalUsers: 0, activeAlerts: 0, clicksByMarketplace: [], topRoutes: [], byShard: {} });
  }

  const shardReports = await Promise.all(
    activeShards.map(async ({ shard, pool: shardPool }) => {
      try {
        const [usersRes, clicksRes, alertsRes, routesRes] = await Promise.all([
          shardPool.query('SELECT COUNT(*)::int AS count FROM users'),
          shardPool.query('SELECT marketplace, COUNT(*)::int AS clicks FROM partner_clicks GROUP BY marketplace'),
          shardPool.query('SELECT COUNT(*)::int AS count FROM price_alerts WHERE is_active = TRUE'),
          shardPool.query(
            `SELECT origin, destination, COUNT(*)::int AS clicks
             FROM partner_clicks
             WHERE origin IS NOT NULL AND destination IS NOT NULL
             GROUP BY origin, destination
             ORDER BY clicks DESC
             LIMIT 10`
          ),
        ]);
        return {
          shard,
          ok: true,
          users: usersRes.rows[0].count,
          alerts: alertsRes.rows[0].count,
          clicks: clicksRes.rows,
          routes: routesRes.rows,
        };
      } catch (err) {
        console.warn(`Stats query failed on shard ${shard}:`, err.message);
        return { shard, ok: false, users: 0, alerts: 0, clicks: [], routes: [] };
      }
    })
  );

  let totalUsers = 0;
  let activeAlerts = 0;
  const clicksMap = new Map();
  const routesMap = new Map();
  const byShard = {};

  for (const rep of shardReports) {
    totalUsers += rep.users;
    activeAlerts += rep.alerts;
    byShard[rep.shard] = { ok: rep.ok, users: rep.users, activeAlerts: rep.alerts };

    for (const row of rep.clicks) {
      clicksMap.set(row.marketplace, (clicksMap.get(row.marketplace) || 0) + Number(row.clicks));
    }
    for (const row of rep.routes) {
      const key = `${row.origin}:${row.destination}`;
      const existing = routesMap.get(key) || { origin: row.origin, destination: row.destination, clicks: 0 };
      existing.clicks += Number(row.clicks);
      routesMap.set(key, existing);
    }
  }

  const clicksByMarketplace = Array.from(clicksMap.entries()).map(([marketplace, clicks]) => ({
    marketplace,
    clicks,
  }));
  const topRoutes = Array.from(routesMap.values())
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 5);

  res.json({
    totalUsers,
    activeAlerts,
    clicksByMarketplace,
    topRoutes,
    byShard,
  });
});

app.use('/api/v1/search', searchRoutes);
app.use('/api/v1/calendar', calendarRoutes);
app.use('/api/v1/explore', exploreRoutes);
app.use('/api/v1/locations', locationsRoutes);
app.use('/api/v1/alerts', alertsRoutes);
app.use('/api/v1/rates', ratesRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/go', goRoutes);

await initDb();
await connectRedis();
warmReferenceDirectories();

// Автоочистка данных с истёкшим сроком хранения (ч. 7 ст. 5 152-ФЗ): через 15с после старта и раз в 24ч
setTimeout(() => {
  purgeExpiredPersonalData().catch(() => {});
}, 15_000).unref();
setInterval(() => {
  purgeExpiredPersonalData().catch(() => {});
}, 24 * 3600_000).unref();

app.listen(PORT, '0.0.0.0', () => {
  logger.info('server_started', { port: PORT, providers: getEnabledProviderKeys() });
});
