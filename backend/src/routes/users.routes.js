import express from 'express';
import {
  CURRENT_CONSENT_VERSION,
  deleteUserPersonalData,
  getUserConsentStatus,
  getUserLanguage,
  normalizeUserLanguage,
  recordUserConsent,
  setUserLanguage,
} from '../services/userPrefsService.js';
import { clearMemoryAlertsForUser } from '../services/alertsService.js';
import {
  getHeaderTelegramUserId,
  isAuthorizedInternalCall,
  resolveAuthorizedTelegramUser,
} from '../utils/requestAuth.js';
import { getRequestResidencyHint } from '../db/dbRouter.js';

const router = express.Router();

router.get('/language', async (req, res) => {
  if (!isAuthorizedInternalCall(req)) {
    return res.status(403).json({ error: 'Доступ разрешён только внутреннему сервису бота.' });
  }
  const tgId = getHeaderTelegramUserId(req);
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
  if (!isAuthorizedInternalCall(req)) {
    return res.status(403).json({ error: 'Доступ разрешён только внутреннему сервису бота.' });
  }
  const tgId = getHeaderTelegramUserId(req);
  if (!tgId) {
    return res.status(400).json({ error: 'Некорректный X-Telegram-User-Id.' });
  }
  const lang = normalizeUserLanguage(req.body?.language);
  if (!lang) {
    return res.status(400).json({ error: 'Поддерживаются только языки ru и en.' });
  }
  try {
    const saved = await setUserLanguage(tgId, lang, getRequestResidencyHint(req));
    return res.json({ telegramId: tgId, language: saved });
  } catch (err) {
    if (err.status === 503) {
      return res.status(503).json({ error: err.message, code: err.code });
    }
    console.error('Set user language error:', err.message);
    return res.status(500).json({ error: 'Не удалось сохранить язык пользователя.' });
  }
});

/**
 * GET /api/v1/users/consent — Проверка наличия согласия субъекта ПД (ст. 9 152-ФЗ)
 */
router.get('/consent', async (req, res) => {
  const auth = resolveAuthorizedTelegramUser(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  try {
    const reqHint = getRequestResidencyHint(req);
    const status = await getUserConsentStatus(auth.telegramId, {
      ...reqHint,
      language: auth.language || reqHint.language,
    });
    return res.json({ telegramId: auth.telegramId, ...status });
  } catch (err) {
    console.error('Get user consent error:', err.message);
    return res.status(500).json({ error: 'Не удалось проверить статус согласия.' });
  }
});

/**
 * POST /api/v1/users/consent — Фиксация явного согласия субъекта ПД (ст. 9 152-ФЗ)
 */
router.post('/consent', async (req, res) => {
  const auth = resolveAuthorizedTelegramUser(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const version = String(req.body?.version || CURRENT_CONSENT_VERSION).trim();
  const lang = normalizeUserLanguage(req.body?.language || auth.language);

  try {
    const reqHint = getRequestResidencyHint(req);
    const saved = await recordUserConsent(auth.telegramId, {
      version,
      language: lang,
      hints: { ...reqHint, language: lang || reqHint.language },
    });
    return res.json({ ok: true, telegramId: auth.telegramId, ...saved });
  } catch (err) {
    if (err.status === 503) {
      return res.status(503).json({ error: err.message, code: err.code });
    }
    console.error('Record user consent error:', err.message);
    return res.status(500).json({ error: 'Не удалось зафиксировать согласие.' });
  }
});

/**
 * DELETE /api/v1/users/me — Полное удаление персональных данных пользователя (ст. 14, 21 152-ФЗ)
 */
router.delete('/me', async (req, res) => {
  const auth = resolveAuthorizedTelegramUser(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  try {
    const reqHint = getRequestResidencyHint(req);
    const report = await deleteUserPersonalData(auth.telegramId, {
      hints: { ...reqHint, language: auth.language || reqHint.language },
      clearMemoryAlerts: clearMemoryAlertsForUser,
    });
    return res.json(report);
  } catch (err) {
    if (err.status === 503) {
      return res.status(503).json({ error: err.message, code: err.code });
    }
    console.error('Delete user data error:', err.message);
    return res.status(500).json({ error: 'Не удалось удалить персональные данные.' });
  }
});

export default router;
