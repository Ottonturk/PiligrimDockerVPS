/**
 * Лёгкий NDJSON-логгер для Telegram-бота (Loki / Grafana / Kibana).
 * Без ПД (не пишет username/текст сообщений) и без токенов.
 */

export function logBot(level, event, fields = {}) {
  if (process.env.NODE_ENV === 'test' && level === 'info') return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: 'bot',
    event,
    ...fields,
  });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
