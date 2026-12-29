import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  formatGrafanaWebhookToTelegramHtml,
  verifyBearerToken,
} from './grafana-tg-relay.mjs';

test('verifyBearerToken validates exact Bearer secret safely', () => {
  assert.equal(verifyBearerToken('Bearer super_secret_123', 'super_secret_123'), true);
  assert.equal(verifyBearerToken('bearer super_secret_123', 'super_secret_123'), true);
  assert.equal(verifyBearerToken('Bearer wrong_secret', 'super_secret_123'), false);
  assert.equal(verifyBearerToken('Basic super_secret_123', 'super_secret_123'), false);
  assert.equal(verifyBearerToken('', 'super_secret_123'), false);
  assert.equal(verifyBearerToken('Bearer abc', ''), false);
});

test('formatGrafanaWebhookToTelegramHtml formats firing and resolved alerts with safe HTML escaping', () => {
  const firingHtml = formatGrafanaWebhookToTelegramHtml({
    status: 'firing',
    title: '[FIRING:1] Edge 5xx Spike <prod>',
    commonLabels: { severity: 'critical', alertname: 'Edge 5xx Spike' },
    alerts: [
      {
        status: 'firing',
        labels: { alertname: 'Edge 5xx Spike', severity: 'critical' },
        annotations: { summary: 'More than 5 HTTP 5xx responses on edge-nginx in 5m' },
      },
    ],
    externalURL: 'https://logs.piligrim.io',
  });

  assert.ok(firingHtml.includes('🚨'));
  assert.ok(firingHtml.includes('FIRING'));
  assert.ok(firingHtml.includes('&lt;prod&gt;'));
  assert.ok(firingHtml.includes('More than 5 HTTP 5xx responses'));
  assert.ok(firingHtml.includes('https://logs.piligrim.io/alerting/list'));

  const resolvedHtml = formatGrafanaWebhookToTelegramHtml({
    status: 'resolved',
    title: '[RESOLVED] RU DB Shard Circuit Open',
    commonLabels: { severity: 'critical' },
    alerts: [
      {
        status: 'resolved',
        labels: { alertname: 'RU DB Shard Circuit Open', severity: 'critical' },
        annotations: { summary: 'RU PostgreSQL shard recovered' },
      },
    ],
  });

  assert.ok(resolvedHtml.includes('✅'));
  assert.ok(resolvedHtml.includes('RESOLVED'));
  assert.equal(escapeHtml('<b>a & b</b>'), '&lt;b&gt;a &amp; b&lt;/b&gt;');
});
