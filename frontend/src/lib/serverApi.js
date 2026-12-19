const INTERNAL_BACKEND_URL = (process.env.INTERNAL_BACKEND_URL || 'http://backend:3000').replace(/\/$/, '');

function getInternalSsrHeaders() {
  const headers = { 'X-Internal-Service': 'frontend' };
  const token = (process.env.INTERNAL_API_SECRET || process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (token) {
    headers['X-Internal-Token'] = token;
  }
  return headers;
}

/**
 * Серверный запрос календаря низких цен для SSR-страниц направлений (/flights/[slug]).
 * Кэшируется Next.js на 1 час (revalidate: 3600) + кэш Redis на 6 часов в бэкенде.
 */
export async function fetchRouteCalendarSSR({ origin, destination, month, direct = false }) {
  try {
    const query = new URLSearchParams({
      origin,
      destination,
      month,
      direct: direct ? 'true' : 'false',
    });

    const res = await fetch(`${INTERNAL_BACKEND_URL}/api/v1/calendar?${query.toString()}`, {
      headers: getInternalSsrHeaders(),
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
