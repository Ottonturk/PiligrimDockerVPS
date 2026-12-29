#!/usr/bin/env node
/**
 * Автономный ретранслятор алертов Grafana (Москва 194.58.90.227) → Telegram (через США 38.180.136.10).
 * 0 внешних зависимостей (Node.js 20+), слушает СТРОГО приватный WireGuard IP (10.10.0.2:9099),
 * проверяет заголовок Authorization: Bearer <ALERT_RELAY_SECRET> и отправляет уведомления админам.
 */

import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';

const MAX_BODY_BYTES = 256 * 1024;

export function escapeHtml(raw = '') {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function verifyBearerToken(authHeader, expectedSecret) {
  const secret = String(expectedSecret || '').trim();
  if (!secret) return false;
  const header = String(authHeader || '').trim();
  if (!header.toLowerCase().startsWith('bearer ')) return false;
  const provided = header.slice(7).trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function formatGrafanaWebhookToTelegramHtml(payload = {}, logsUrl = 'https://logs.piligrim.io') {
  const status = String(payload?.status || 'firing').toLowerCase();
  const isResolved = status === 'resolved';
  const severity = String(
    payload?.commonLabels?.severity ||
      payload?.alerts?.[0]?.labels?.severity ||
      'warning'
  ).toLowerCase();

  const statusEmoji = isResolved ? '✅' : severity === 'critical' ? '🚨' : '⚠️';
  const statusLabel = isResolved ? 'RESOLVED (Восстановлено)' : 'FIRING (Тревога)';
  const title =
    payload?.title ||
    payload?.commonLabels?.alertname ||
    payload?.alerts?.[0]?.labels?.alertname ||
    'Piligrim Alert';

  const lines = [
    `${statusEmoji} <b>Grafana: ${statusLabel}</b>`,
    `<b>${escapeHtml(title)}</b>`,
  ];

  const alerts = Array.isArray(payload?.alerts) ? payload.alerts : [];
  if (alerts.length > 0) {
    lines.push('');
    for (const alert of alerts.slice(0, 6)) {
      const name = alert?.labels?.alertname || 'Alert';
      const sev = alert?.labels?.severity ? ` [${alert.labels.severity}]` : '';
      const summary = alert?.annotations?.summary || alert?.annotations?.description || '';
      const valueStr = alert?.valueString ? ` (${alert.valueString})` : '';
      const itemStatus = String(alert?.status || status).toLowerCase() === 'resolved' ? '✅' : '🔴';
      lines.push(`${itemStatus} <b>${escapeHtml(name)}</b>${escapeHtml(sev)}`);
      if (summary) {
        lines.push(`   ${escapeHtml(summary)}`);
      } else if (valueStr) {
        lines.push(`   Значение:${escapeHtml(valueStr)}`);
      }
    }
    if (alerts.length > 6) {
      lines.push(`<i>…и ещё ${alerts.length - 6} событий</i>`);
    }
  } else if (payload?.message) {
    lines.push('', escapeHtml(payload.message));
  }

  const baseUrl = String(payload?.externalURL || logsUrl || 'https://logs.piligrim.io').replace(/\/$/, '');
  lines.push('', `🔎 <a href="${escapeHtml(baseUrl)}/alerting/list">Открыть Grafana Alerting</a>`);

  const text = lines.join('\n');
  return text.length > 3900 ? `${text.slice(0, 3890)}…` : text;
}

function logJson(level, event, fields = {}) {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      level,
      service: 'grafana-tg-relay',
      event,
      ...fields,
    })
  );
}

async function sendTelegramMessage(botToken, chatId, htmlText) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: htmlText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Telegram HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

export function startRelayServer(env = process.env) {
  const host = String(env.BIND_HOST || '10.10.0.2').trim();
  const port = Number(env.BIND_PORT || 9099);
  const secret = String(env.ALERT_RELAY_SECRET || '').trim();
  const botToken = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const adminIds = String(env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^-?\d+$/.test(id));
  const logsUrl = String(env.LOGS_URL || 'https://logs.piligrim.io').trim();

  if (!secret || !botToken || adminIds.length === 0) {
    console.error('Missing required env vars: ALERT_RELAY_SECRET, TELEGRAM_BOT_TOKEN, ADMIN_TELEGRAM_IDS');
    process.exit(1);
  }

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, service: 'grafana-tg-relay', recipients: adminIds.length }));
    }

    if (req.method !== 'POST' || urlPath !== '/grafana-alert') {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Not found' }));
    }

    if (!verifyBearerToken(req.headers.authorization, secret)) {
      logJson('warn', 'unauthorized_webhook');
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Unauthorized' }));
    }

    try {
      const payload = await readJsonBody(req);
      const htmlText = formatGrafanaWebhookToTelegramHtml(payload, logsUrl);
      const results = await Promise.allSettled(
        adminIds.map((chatId) => sendTelegramMessage(botToken, chatId, htmlText))
      );

      const sent = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length > 0) {
        logJson('error', 'telegram_delivery_partial_failure', {
          sent,
          failedCount: failed.length,
          error: failed[0].reason?.message || 'unknown',
        });
      } else {
        logJson('info', 'alert_forwarded', {
          status: payload?.status || 'unknown',
          alertsCount: Array.isArray(payload?.alerts) ? payload.alerts.length : 0,
          sent,
        });
      }

      if (sent === 0) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, error: 'Failed to deliver to Telegram' }));
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, sent }));
    } catch (err) {
      logJson('error', 'webhook_error', { error: err.message });
      res.writeHead(err.status || 500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: err.message }));
    }
  });

  server.listen(port, host, () => {
    logJson('info', 'relay_started', { host, port, recipients: adminIds.length });
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startRelayServer();
}
