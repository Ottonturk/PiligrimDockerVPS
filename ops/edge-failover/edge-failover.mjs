#!/usr/bin/env node
/**
 * Лёгкий автономный ops-скрипт мониторинга московского Edge VPS (194.58.90.227)
 * и автоматического переключения DNS piligrim.io на Origin VPS (38.180.136.10) через API reg.ru.
 *
 * Особенности:
 * - 0 внешних npm-зависимостей (только встроенный fetch Node.js 22);
 * - вынесен полностью за пределы кода приложения (запускается через systemd timer на 38.180.136.10);
 * - пишет структурированные JSON-логи (NDJSON) — готово к сбору в Kibana / Filebeat / Vector / Loki;
 * - защита от флаппинга (FAIL_THRESHOLD=3, RECOVER_THRESHOLD=5) и безопасный режим ALERT_ONLY=true.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function logJson(level, event, fields = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    component: 'edge-failover',
    event,
    ...fields,
  });
  if (level === 'error') {
    console.error(line);
  } else {
    console.log(line);
  }
}

export function createInitialState() {
  return {
    activeTarget: 'edge', // 'edge' (194.58.90.227) | 'origin' (38.180.136.10)
    failStreak: 0,
    okStreak: 0,
    lastCheckAt: null,
    lastSwitchAt: null,
    lastError: null,
  };
}

/**
 * Чистый конечный автомат failover (без побочных эффектов — удобно тестировать).
 * Возвращает { nextState, action: 'none' | 'failover_to_origin' | 'failback_to_edge' | 'recovered_alert_only' }.
 */
export function evaluateFailoverTick(
  prevState,
  { ok, error = null },
  { failThreshold = 3, recoverThreshold = 5, autoFailback = true, nowIso = new Date().toISOString() } = {}
) {
  const base = { ...createInitialState(), ...(prevState || {}) };
  const next = {
    ...base,
    lastCheckAt: nowIso,
    lastError: ok ? null : error || 'healthcheck_failed',
  };

  if (!ok) {
    next.failStreak = (base.failStreak || 0) + 1;
    next.okStreak = 0;

    if (base.activeTarget === 'edge' && next.failStreak >= failThreshold) {
      next.activeTarget = 'origin';
      next.lastSwitchAt = nowIso;
      return { nextState: next, action: 'failover_to_origin' };
    }
    return { nextState: next, action: 'none' };
  }

  // Проверка успешна
  next.failStreak = 0;
  next.okStreak = (base.okStreak || 0) + 1;

  if (base.activeTarget === 'origin' && next.okStreak >= recoverThreshold) {
    if (autoFailback) {
      next.activeTarget = 'edge';
      next.lastSwitchAt = nowIso;
      return { nextState: next, action: 'failback_to_edge' };
    }
    if (next.okStreak === recoverThreshold) {
      return { nextState: next, action: 'recovered_alert_only' };
    }
  }

  return { nextState: next, action: 'none' };
}

async function checkEdgeHealth(url, timeoutMs = 4500) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': 'piligrim-edge-failover/1.0' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = (await res.text()).trim();
    if (!res.ok) {
      return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    }
    if (!text.toLowerCase().startsWith('ok')) {
      return { ok: false, status: res.status, error: `Unexpected body: ${text.slice(0, 60)}` };
    }
    return { ok: true, status: res.status, body: text };
  } catch (err) {
    return { ok: false, status: 0, error: err?.message || 'network_error' };
  }
}

async function callRegRuApi(endpoint, { username, password, inputData }) {
  const body = new URLSearchParams({
    username,
    password,
    input_format: 'json',
    output_format: 'json',
    input_data: JSON.stringify(inputData),
  });

  const res = await fetch(`https://api.reg.ru/api/regru2/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.result === 'error') {
    const msg = data?.error_text || data?.error_code || `reg.ru HTTP ${res.status}`;
    throw new Error(`reg.ru ${endpoint} failed: ${msg}`);
  }
  return data;
}

async function switchRegRuARecords({
  domain,
  subdomains,
  fromIp,
  toIp,
  username,
  password,
  dryRun = false,
}) {
  if (dryRun) {
    logJson('info', 'dns_switch_dry_run', { domain, subdomains, fromIp, toIp });
    return;
  }
  if (!username || !password) {
    throw new Error('REGRU_USERNAME / REGRU_PASSWORD are required for DNS switching');
  }

  for (const sub of subdomains) {
    // 1. Сначала добавляем новую A-запись, чтобы в DNS не было окна без IP
    await callRegRuApi('zone/add_alias', {
      username,
      password,
      inputData: {
        domains: [{ dname: domain }],
        subdomain: sub,
        ipaddr: toIp,
      },
    });

    // 2. Удаляем старую A-запись
    await callRegRuApi('zone/remove_record', {
      username,
      password,
      inputData: {
        domains: [{ dname: domain }],
        subdomain: sub,
        record_type: 'A',
        content: fromIp,
      },
    }).catch((err) => {
      // Если старой записи уже не было — логируем и продолжаем
      logJson('warn', 'dns_remove_old_warning', { domain, subdomain: sub, fromIp, error: err.message });
    });
  }

  logJson('info', 'dns_switched', { domain, subdomains, fromIp, toIp });
}

async function sendTelegramAlert({ botToken, chatIds, text, dryRun = false }) {
  if (dryRun) {
    logJson('info', 'telegram_alert_dry_run', { chatCount: chatIds.length, text });
    return;
  }
  if (!botToken || chatIds.length === 0) return;

  for (const chatId of chatIds) {
    try {
      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(8000),
      });
    } catch (err) {
      logJson('warn', 'telegram_alert_failed', { chatId, error: err?.message });
    }
  }
}

async function loadState(stateFile) {
  try {
    const raw = await fs.readFile(stateFile, 'utf8');
    return { ...createInitialState(), ...JSON.parse(raw) };
  } catch {
    return createInitialState();
  }
}

async function saveState(stateFile, state) {
  await fs.mkdir(path.dirname(stateFile), { recursive: true });
  await fs.writeFile(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

export async function runCli(argv = process.argv.slice(2), env = process.env) {
  const dryRun = argv.includes('--dry-run');
  const domain = (env.FAILOVER_DOMAIN || 'piligrim.io').trim();
  const subdomains = (env.FAILOVER_SUBDOMAINS || '@,www')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const edgeIp = (env.EDGE_IP || '194.58.90.227').trim();
  const originIp = (env.ORIGIN_IP || '38.180.136.10').trim();
  const healthUrl = (env.EDGE_HEALTH_URL || 'https://edge.piligrim.io/_edge/health').trim();
  const failThreshold = Math.max(1, Number(env.FAIL_THRESHOLD) || 3);
  const recoverThreshold = Math.max(1, Number(env.RECOVER_THRESHOLD) || 5);
  const alertOnly = String(env.ALERT_ONLY ?? 'true').trim().toLowerCase() !== 'false';
  const autoFailback = String(env.AUTO_FAILBACK ?? 'true').trim().toLowerCase() !== 'false';
  const stateFile = (env.STATE_FILE || '/var/lib/piligrim-failover/state.json').trim();

  const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatIds = (env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const prevState = await loadState(stateFile);
  const check = await checkEdgeHealth(healthUrl);
  const { nextState, action } = evaluateFailoverTick(prevState, check, {
    failThreshold,
    recoverThreshold,
    autoFailback,
  });

  logJson(check.ok ? 'info' : 'warn', 'healthcheck', {
    healthUrl,
    ok: check.ok,
    status: check.status,
    error: check.error || null,
    activeTarget: nextState.activeTarget,
    failStreak: nextState.failStreak,
    okStreak: nextState.okStreak,
    action,
    alertOnly,
    dryRun,
  });

  if (action === 'failover_to_origin') {
    let dnsNote = 'Режим ALERT_ONLY=true (DNS не менялся автоматически).';
    if (!alertOnly) {
      try {
        await switchRegRuARecords({
          domain,
          subdomains,
          fromIp: edgeIp,
          toIp: originIp,
          username: env.REGRU_USERNAME,
          password: env.REGRU_PASSWORD,
          dryRun,
        });
        dnsNote = `DNS <b>${domain}</b> (${subdomains.join(', ')}) автоматически переключён на <code>${originIp}</code>.`;
      } catch (err) {
        logJson('error', 'failover_dns_error', { error: err.message });
        dnsNote = `⚠️ Ошибка API reg.ru: ${err.message}. Переключите A-записи вручную на <code>${originIp}</code>.`;
        // Оставляем activeTarget='edge', чтобы скрипт повторил попытку через минуту
        nextState.activeTarget = 'edge';
      }
    }

    await sendTelegramAlert({
      botToken,
      chatIds,
      dryRun,
      text:
        `🚨 <b>Piligrim Edge Москва (${edgeIp}) недоступен (${nextState.failStreak} проверок подряд)</b>\n` +
        `Причина: <code>${check.error}</code>\n` +
        `${dnsNote}`,
    });
  } else if (action === 'failback_to_edge') {
    let dnsNote = 'Режим ALERT_ONLY=true (DNS не менялся автоматически).';
    if (!alertOnly) {
      try {
        await switchRegRuARecords({
          domain,
          subdomains,
          fromIp: originIp,
          toIp: edgeIp,
          username: env.REGRU_USERNAME,
          password: env.REGRU_PASSWORD,
          dryRun,
        });
        dnsNote = `DNS <b>${domain}</b> (${subdomains.join(', ')}) автоматически возвращён на Москву <code>${edgeIp}</code>.`;
      } catch (err) {
        logJson('error', 'failback_dns_error', { error: err.message });
        dnsNote = `⚠️ Ошибка возврата через API reg.ru: ${err.message}. Верните A-записи на <code>${edgeIp}</code> вручную.`;
        nextState.activeTarget = 'origin';
      }
    }

    await sendTelegramAlert({
      botToken,
      chatIds,
      dryRun,
      text:
        `✅ <b>Piligrim Edge Москва (${edgeIp}) восстановился (${nextState.okStreak} успешных проверок подряд)</b>\n` +
        `${dnsNote}`,
    });
  } else if (action === 'recovered_alert_only') {
    await sendTelegramAlert({
      botToken,
      chatIds,
      dryRun,
      text:
        `✅ <b>Piligrim Edge Москва (${edgeIp}) снова отвечает (${nextState.okStreak} проверок подряд)</b>\n` +
        `AUTO_FAILBACK=false — можно вернуть DNS на <code>${edgeIp}</code> вручную.`,
    });
  }

  if (!dryRun) {
    await saveState(stateFile, nextState);
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  runCli().catch((err) => {
    logJson('error', 'fatal', { error: err?.message || String(err) });
    process.exit(1);
  });
}
