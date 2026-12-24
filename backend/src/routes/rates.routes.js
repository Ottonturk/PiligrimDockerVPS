import express from 'express';
import { getLiveFxRates } from '../services/currencyService.js';

const router = express.Router();
const DISPLAY_CURRENCIES = ['RUB', 'USD', 'EUR', 'GBP'];

router.get('/', async (_req, res) => {
  try {
    const liveRates = await getLiveFxRates();
    const ratesToRub = { RUB: 1 };

    for (const code of DISPLAY_CURRENCIES) {
      const rate = Number(liveRates[code]);
      if (Number.isFinite(rate) && rate > 0) {
        ratesToRub[code] = rate;
      }
    }

    res.setHeader('Cache-Control', 'public, max-age=1800');
    return res.json({
      base: 'RUB',
      supported: DISPLAY_CURRENCIES,
      ratesToRub,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('FX rates endpoint error:', err?.message || err);
    return res.status(500).json({ error: 'Не удалось получить курсы валют.' });
  }
});

export default router;
