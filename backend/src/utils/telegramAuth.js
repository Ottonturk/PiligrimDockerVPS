import crypto from 'node:crypto';

const DEFAULT_MAX_AGE_SEC = 86400; // 24 часа

/**
 * Создаёт валидную строку Telegram WebApp initData (удобно для unit/integration тестов).
 */
export function signTelegramInitData(userObj, botToken, authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDate));
  params.set('query_id', 'AAHdF6IQAAAAAN0XohDhrOrc');
  params.set('user', JSON.stringify(userObj));

  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(String(botToken)).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);

  return params.toString();
}

/**
 * Официальная криптографическая проверка подписи Telegram Mini App initData (HMAC-SHA256).
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyTelegramInitData(
  initDataRaw,
  botToken,
  { maxAgeSec = DEFAULT_MAX_AGE_SEC, nowSec = Math.floor(Date.now() / 1000) } = {}
) {
  const raw = String(initDataRaw || '').trim();
  const token = String(botToken || '').trim();

  if (!raw) {
    return { ok: false, reason: 'missing_init_data' };
  }
  if (!token || token === 'your_token_here') {
    return { ok: false, reason: 'bot_token_not_configured' };
  }

  let params;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return { ok: false, reason: 'malformed_init_data' };
  }

  const providedHash = String(params.get('hash') || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHash)) {
    return { ok: false, reason: 'invalid_hash_format' };
  }

  const pairs = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push([key, value]);
  }
  pairs.sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const expectedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const providedBuf = Buffer.from(providedHash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { ok: false, reason: 'invalid_signature' };
  }

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, reason: 'invalid_auth_date' };
  }
  if (nowSec - authDate > maxAgeSec) {
    return { ok: false, reason: 'init_data_expired' };
  }
  if (authDate - nowSec > 300) {
    return { ok: false, reason: 'auth_date_in_future' };
  }

  const userRaw = params.get('user');
  if (!userRaw) {
    return { ok: false, reason: 'missing_user' };
  }

  let user;
  try {
    user = JSON.parse(userRaw);
  } catch {
    return { ok: false, reason: 'invalid_user_json' };
  }

  const telegramId = Number(user?.id);
  if (!Number.isInteger(telegramId) || telegramId <= 0) {
    return { ok: false, reason: 'invalid_user_id' };
  }

  return {
    ok: true,
    telegramId,
    authDate,
    user: {
      id: telegramId,
      username: user.username || null,
      firstName: user.first_name || null,
      lastName: user.last_name || null,
    },
  };
}
