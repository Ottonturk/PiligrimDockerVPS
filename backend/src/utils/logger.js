/**
 * Лёгкий структурированный NDJSON-логгер для Loki / Grafana / Kibana.
 * 0 внешних зависимостей + автоматическая защита от случайной утечки секретов и ПД (152-ФЗ).
 */

const REDACTED_KEYS = new Set([
  'token',
  'password',
  'secret',
  'authorization',
  'initdata',
  'x-telegram-init-data',
  'x-internal-token',
  'username',
  'email',
  'phone',
  'passport',
  'card',
  'databaseurl',
]);

export function sanitizeLogFields(fields = {}) {
  const clean = {};
  for (const [key, val] of Object.entries(fields || {})) {
    if (val === undefined) continue;
    const lowerKey = String(key).toLowerCase();
    if (REDACTED_KEYS.has(lowerKey) || lowerKey.includes('token') || lowerKey.includes('secret')) {
      clean[key] = '[REDACTED]';
      continue;
    }
    clean[key] = val;
  }
  return clean;
}

export function emitLog(level, event, fields = {}) {
  if (process.env.NODE_ENV === 'test' && level === 'info') {
    return;
  }
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: 'backend',
    event,
    ...sanitizeLogFields(fields),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info: (event, fields) => emitLog('info', event, fields),
  warn: (event, fields) => emitLog('warn', event, fields),
  error: (event, fields) => emitLog('error', event, fields),
};

/**
 * Express middleware для структурированного логирования HTTP-запросов (/api/*, /go/*).
 * Не логирует /api/health 200 (чтобы не шуметь) и никогда не сохраняет чувствительные заголовки.
 */
export function httpAccessLogger(req, res, next) {
  const startMs = Date.now();
  res.on('finish', () => {
    const path = req.path || req.originalUrl?.split('?')[0] || '/';
    if (path === '/api/health' && res.statusCode < 400) {
      return;
    }
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    emitLog(level, 'http_request', {
      method: req.method,
      path,
      status: res.statusCode,
      durationMs: Date.now() - startMs,
      source: req.header('X-Internal-Service') === 'bot' ? 'bot' : req.header('X-Telegram-Init-Data') ? 'tma' : 'web',
    });
  });
  next();
}
