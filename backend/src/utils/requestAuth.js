import crypto from 'node:crypto';
import { verifyTelegramInitData } from './telegramAuth.js';

function safeTokenEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getHeaderTelegramUserId(req) {
  const raw = String(req.header('X-Telegram-User-Id') || '').trim();
  return /^\d+$/.test(raw) ? Number(raw) : null;
}

export function isAuthorizedInternalCall(req) {
  const expectedToken = (process.env.INTERNAL_API_SECRET || process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const providedToken = String(req.header('X-Internal-Token') || '').trim();

  if (expectedToken && providedToken && safeTokenEqual(expectedToken, providedToken)) {
    return true;
  }

  if (!expectedToken && process.env.NODE_ENV === 'test' && req.header('X-Internal-Service') === 'bot') {
    return true;
  }

  return false;
}

/**
 * Авторизация запросов пользователя (подписки / согласие / удаление данных):
 * 1) Сервер-сервер от Telegram-бота: X-Internal-Token + X-Telegram-User-Id.
 * 2) Клиент Telegram Mini App: криптографически подписанный X-Telegram-Init-Data (HMAC-SHA256).
 * Поддельные анонимные запросы с произвольным X-Telegram-User-Id отклоняются с 401.
 */
export function resolveAuthorizedTelegramUser(req) {
  if (isAuthorizedInternalCall(req)) {
    const telegramId = getHeaderTelegramUserId(req);
    if (!telegramId) {
      return { ok: false, status: 400, error: 'Требуется заголовок X-Telegram-User-Id.' };
    }
    return { ok: true, telegramId, authMode: 'internal' };
  }

  const initData = String(req.header('X-Telegram-Init-Data') || '').trim();
  if (initData) {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const verified = verifyTelegramInitData(initData, botToken);
    if (!verified.ok) {
      const msg =
        verified.reason === 'init_data_expired'
          ? 'Сессия Telegram Mini App устарела. Закройте и откройте приложение заново.'
          : 'Не удалось подтвердить подпись Telegram Mini App.';
      return { ok: false, status: 401, error: msg };
    }
    return {
      ok: true,
      telegramId: verified.telegramId,
      language: verified.user?.language_code || null,
      authMode: 'tma',
    };
  }

  return {
    ok: false,
    status: 401,
    error: 'Требуется авторизация Telegram Mini App (X-Telegram-Init-Data).',
  };
}
