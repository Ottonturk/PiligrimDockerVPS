import { Router } from 'express';
import { searchLocations } from '../services/locationsService.js';

const router = Router();

/**
 * GET /api/v1/locations?q=моск&limit=8
 * Автокомплит городов и аэропортов без расхода квот Amadeus.
 */
router.get('/', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 8));

    const items = await searchLocations(q, limit);
    return res.json({
      query: q,
      total: items.length,
      items,
    });
  } catch (err) {
    console.error('Locations autocomplete error:', err);
    return res.status(500).json({ error: 'Ошибка загрузки справочника направлений.' });
  }
});

export default router;
