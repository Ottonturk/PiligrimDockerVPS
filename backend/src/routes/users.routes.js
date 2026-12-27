import crypto from 'node:crypto';
import express from 'express';
import { config } from '../config/env.js';
import {
  getUserLanguage,
  normalizeUserLanguage,
  setUserLanguage,
} from '../services/userPrefsService.js';
import { getRequestResidencyHint } from '../db/dbRouter.js';

const router = express.Router();

function isAuthorizedInternalBot(req) {
  const service = String(req.header('X-Internal-Service') || '').trim().toLowerCase();
  if (service !== 'bot') return false;

  const expectedToken = (process.env.INTERNAL_API_SECRET || config.telegramBotToken || '').trim();
  if (!expectedToken || expectedToken === 'your_token_here') return false;

  const provided = String(req.header('X-Internal-Token') || '').trim();
  if (!provided || provided.length !== expectedToken.length) return false;

  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expectedToken));
}

function getTelegramUserId(req) {
  const raw = String(req.header('X-Telegram-User-Id') || '').trim();
  return /^\d+$/.test(raw) ? Number(raw) : null;
}

router.get('/language', async (req, res) => {
  if (!isAuthorizedInternalBot(req)) {
    return res.status(403).json({ error: 'Доступ разрешён только внутреннему сервису бота.' });
  }
  const tgId = getTelegramUserId(req);
  if (!tgId) {
    return res.status(400).json({ error: 'Некорректный X-Telegram-User-Id.' });
  }
  try {
    const language = await getUserLanguage(tgId);
    return res.json({ telegramId: tgId, language });
  } catch (err) {
    console.error('Get user language error:', err.message);
    return res.status(500).json({ error: 'Не удалось получить язык пользователя.' });
  }
});

router.put('/language', async (req, res) => {
  if (!isAuthorizedInternalBot(req)) {
    return res.status(403).json({ error: 'Доступ разрешён только внутреннему сервису бота.' });
  }
  const tgId = getTelegramUserId(req);
  if (!tgId) {
    return res.status(400).json({ error: 'Некорректный X-Telegram-User-Id.' });
  }
  const lang = normalizeUserLanguage(req.body?.language);
  if (!lang) {
    return res.status(400).json({ error: 'Поддерживаются только языки ru и en.' });
  }
  try {
    const saved = await setUserLanguage(
      tgId,
      lang,
      req.body?.username || null,
      getRequestResidencyHint(req)
    );
    return res.json({ telegramId: tgId, language: saved });
  } catch (err) {
    if (err.status === 503) {
      return res.status(503).json({ error: err.message, code: err.code });
    }
    console.error('Set user language error:', err.message);
    return res.status(500).json({ error: 'Не удалось сохранить язык пользователя.' });
  }
});

export default router;
