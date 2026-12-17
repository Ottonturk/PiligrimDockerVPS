import express from 'express';
import { config } from './config/env.js';
import { checkDb, initDb, pool } from './db/pool.js';
import { connectRedis, redis } from './db/redis.js';
import { getEnabledProviderKeys } from './services/searchAggregator.js';
import searchRoutes from './routes/search.routes.js';
import calendarRoutes from './routes/calendar.routes.js';
import locationsRoutes from './routes/locations.routes.js';
import goRoutes from './routes/go.routes.js';

const app = express();
const PORT = config.port;

app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

// Поисковики не должны индексировать JSON API
app.use('/api', (_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

app.get('/api/health', async (_req, res) => {
  let dbOk = false;
  let redisOk = false;
  try {
    dbOk = await checkDb();
  } catch {}
  try {
    redisOk = redis.isOpen && (await redis.ping()) === 'PONG';
  } catch {}

  res.json({
    status: 'ok',
    service: 'piligrim-flights-backend',
    providers: getEnabledProviderKeys(),
    db: dbOk,
    redis: redisOk,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/v1/stats', async (req, res) => {
  const userId = req.header('X-Telegram-User-Id');
  if (!userId || !config.adminIds.includes(String(userId).trim())) {
    return res.status(403).json({ error: 'Доступ запрещен' });
  }

  if (!pool) {
    return res.json({ totalUsers: 0, clicksByMarketplace: [] });
  }

  const usersRes = await pool.query('SELECT COUNT(*)::int AS count FROM users');
  const clicksRes = await pool.query(
    'SELECT marketplace, COUNT(*)::int AS clicks FROM partner_clicks GROUP BY marketplace'
  );
  res.json({
    totalUsers: usersRes.rows[0].count,
    clicksByMarketplace: clicksRes.rows,
  });
});

app.use('/api/v1/search', searchRoutes);
app.use('/api/v1/calendar', calendarRoutes);
app.use('/api/v1/locations', locationsRoutes);
app.use('/go', goRoutes);

await initDb();
await connectRedis();
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Piligrim Flights backend listening on port ${PORT}`);
});
