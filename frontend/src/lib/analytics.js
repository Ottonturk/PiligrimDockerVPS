/**
 * Лёгкий клиентский хелпер для отправки целей и SPA-хитов в Яндекс Метрику.
 * Полностью безопасен при отсутствии счётчика (no-op, не бросает исключений).
 */

export function setActiveMetrikaId(counterId) {
  if (typeof window === 'undefined') return;
  const numeric = Number(counterId);
  if (Number.isFinite(numeric) && numeric > 0) {
    window.__PILIGRIM_YM_ID__ = numeric;
  }
}

export function trackGoal(goalName, params = {}) {
  if (typeof window === 'undefined' || !goalName) return;
  const counterId = Number(window.__PILIGRIM_YM_ID__);
  if (!Number.isFinite(counterId) || counterId <= 0) return;
  if (typeof window.ym !== 'function') return;

  try {
    window.ym(counterId, 'reachGoal', String(goalName), params);
  } catch {
    // Не блокируем пользовательские действия при ошибках аналитики
  }
}

export function trackPageHit(url) {
  if (typeof window === 'undefined' || !url) return;
  const counterId = Number(window.__PILIGRIM_YM_ID__);
  if (!Number.isFinite(counterId) || counterId <= 0) return;
  if (typeof window.ym !== 'function') return;

  try {
    window.ym(counterId, 'hit', url);
  } catch {
    // ignore
  }
}
