/**
 * Чистые утилиты для подписок на снижение цен (Mini App + Web deep-link в Telegram-бота).
 */

export function normalizeBotUsername(raw) {
  const cleaned = String(raw || '').trim().replace(/^@/, '');
  return /^[A-Za-z0-9_]{3,64}$/.test(cleaned) ? cleaned : 'PilgrimTravel_bot';
}

export function suggestTargetPriceRub(bestPriceRub) {
  const numeric = Number(bestPriceRub);
  if (!Number.isFinite(numeric) || numeric < 1000) {
    return 15000;
  }
  const discounted = Math.round((numeric * 0.9) / 100) * 100;
  return Math.max(1000, Math.min(2_000_000, discounted));
}

export function buildAlertBotDeepLink({
  botUsername,
  origin,
  destination,
  departureDate,
  targetPriceRub,
}) {
  const bot = normalizeBotUsername(botUsername);
  const o = String(origin || '').trim().toUpperCase();
  const d = String(destination || '').trim().toUpperCase();
  const dep = String(departureDate || '').trim();
  const price = Math.max(500, Math.min(2_000_000, Math.round(Number(targetPriceRub) || 15000)));

  if (!/^[A-Z]{3}$/.test(o) || !/^[A-Z]{3}$/.test(d) || o === d || !/^\d{4}-\d{2}-\d{2}$/.test(dep)) {
    return `https://t.me/${bot}?start=alerts`;
  }

  return `https://t.me/${bot}?start=alert_${o}_${d}_${dep}_${price}`;
}

export function buildAlertsCabinetBotLink(botUsername) {
  const bot = normalizeBotUsername(botUsername);
  return `https://t.me/${bot}?start=alerts`;
}
