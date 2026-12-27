import crypto from 'node:crypto';
import { Router } from 'express';
import {
  checkDueAlerts,
  createOrUpdateAlert,
  deleteUserAlert,
  listUserAlerts,
} from '../services/alertsService.js';
import { verifyTelegramInitData } from '../utils/telegramAuth.js';
import { getRequestResidencyHint } from '../db/dbRouter.js';

const router = Router();
const IATA_REGEX = /^[A-Z]{3}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(dateStr) {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function safeTokenEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getHeaderTelegramUserId(req) {
  const raw = String(req.header('X-Telegram-User-Id') || '').trim();
  return /^\d+$/.test(raw) ? Number(raw) : null;
}

function isAuthorizedInternalCall(req) {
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
 * Авторизация для операций с подписками (/api/v1/alerts):
 * 1) Запросы от нашего Telegram-бота (сервер-сервер): X-Internal-Token + X-Telegram-User-Id.
 * 2) Запросы из Telegram Mini App (клиент): криптографическая проверка X-Telegram-Init-Data (HMAC-SHA256).
 * Анонимные запросы с произвольным X-Telegram-User-Id отклоняются с 401 Unauthorized.
 */
function resolveAuthorizedTelegramUser(req) {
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

/**
 * GET /api/v1/alerts — Список активных подписок пользователя (Личный кабинет подписок)
 */
router.get('/', async (req, res) => {
  const auth = resolveAuthorizedTelegramUser(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  try {
    const hints = { ...getRequestResidencyHint(req), language: auth.language || getRequestResidencyHint(req).language };
    const items = await listUserAlerts(auth.telegramId, hints);
    return res.json({ total: items.length, items });
  } catch (err) {
    if (err.status === 503) {
      return res.status(503).json({ error: err.message, code: err.code });
    }
    console.error('List alerts error:', err);
    return res.status(500).json({ error: 'Не удалось загрузить список подписок.' });
  }
});

/**
 * POST /api/v1/alerts — Создание или обновление подписки на снижение цены
 */
router.post('/', async (req, res) => {
  const auth = resolveAuthorizedTelegramUser(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const origin = String(req.body?.origin || '').trim().toUpperCase();
  const destination = String(req.body?.destination || '').trim().toUpperCase();
  const departureDate = String(req.body?.departureDate || '').trim();
  const targetPriceRub = Number(req.body?.targetPriceRub);

  if (!IATA_REGEX.test(origin) || !IATA_REGEX.test(destination) || origin === destination) {
    return res.status(400).json({ error: 'Укажите корректные разные IATA-коды origin и destination.' });
  }
  if (!isValidIsoDate(departureDate)) {
    return res.status(400).json({ error: 'Укажите дату вылета departureDate в формате YYYY-MM-DD.' });
  }
  if (!Number.isFinite(targetPriceRub) || targetPriceRub < 500 || targetPriceRub > 2_000_000) {
    return res.status(400).json({ error: 'Укажите целевую цену в рублях (от 500 до 2 000 000 ₽).' });
  }

  try {
    const reqHint = getRequestResidencyHint(req);
    const { alert, updated } = await createOrUpdateAlert({
      telegramId: auth.telegramId,
      origin,
      destination,
      departureDate,
      targetPriceRub,
      hints: { ...reqHint, language: auth.language || reqHint.language },
    });
    return res.status(updated ? 200 : 201).json({ updated, alert });
  } catch (err) {
    if (err.status === 400 || err.status === 503) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    console.error('Create alert error:', err);
    return res.status(500).json({ error: 'Не удалось сохранить подписку.' });
  }
});

/**
 * DELETE /api/v1/alerts/:id — Удаление подписки пользователя
 */
router.delete('/:id', async (req, res) => {
  const auth = resolveAuthorizedTelegramUser(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const alertId = Number(req.params.id);
  if (!Number.isInteger(alertId) || alertId <= 0) {
    return res.status(400).json({ error: 'Некорректный ID подписки.' });
  }

  try {
    const deleted = await deleteUserAlert(auth.telegramId, alertId);
    if (!deleted) {
      return res.status(404).json({ error: 'Подписка не найдена.' });
    }
    return res.json({ deleted: true, id: alertId });
  } catch (err) {
    if (err.status === 503) {
      return res.status(503).json({ error: err.message, code: err.code });
    }
    console.error('Delete alert error:', err);
    return res.status(500).json({ error: 'Не удалось удалить подписку.' });
  }
});

/**
 * POST /api/v1/alerts/check — Внутренний вызов планировщика бота для проверки подписок
 */
router.post('/check', async (req, res) => {
  if (!isAuthorizedInternalCall(req)) {
    return res.status(403).json({ error: 'Доступ запрещён.' });
  }

  try {
    const limit = Math.min(50, Math.max(1, Number(req.body?.limit) || 25));
    const report = await checkDueAlerts({ limit });
    return res.json(report);
  } catch (err) {
    console.error('Check alerts error:', err);
    return res.status(500).json({ error: 'Ошибка проверки подписок.' });
  }
});

export default router;
