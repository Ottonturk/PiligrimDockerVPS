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

/**
 * Параллельно подгружает минимальные актуальные цены для блока «Самые выгодные авиабилеты сегодня!»
 * с жёстким таймаутом 1.8s (чтобы SSR главной оставался быстрым даже при холодном кэше).
 */
export async function fetchBestDealsMinPricesSSR(routes = [], month) {
  if (!Array.isArray(routes) || routes.length === 0 || !month) return {};

  const entries = await Promise.all(
    routes.map(async (route) => {
      try {
        const query = new URLSearchParams({
          origin: route.origin,
          destination: route.destination,
          month,
          direct: 'false',
        });
        const res = await fetch(`${INTERNAL_BACKEND_URL}/api/v1/calendar?${query.toString()}`, {
          headers: getInternalSsrHeaders(),
          next: { revalidate: 1800 },
          signal: AbortSignal.timeout(1800),
        });
        if (!res.ok) return [route.slug, null];
        const data = await res.json();
        const days = Array.isArray(data?.days) ? data.days : [];
        let cheapest = null;
        for (const day of days) {
          const price = Number(day?.price);
          if (Number.isFinite(price) && price > 0 && (!cheapest || price < cheapest.price)) {
            cheapest = {
              price,
              currency: day.currency || 'RUB',
              date: day.date || null,
            };
          }
        }
        return [route.slug, cheapest];
      } catch {
        return [route.slug, null];
      }
    })
  );

  return Object.fromEntries(entries);
}

/**
 * Серверный запрос подборки «Куда улететь из моего города» для SSR-страниц /from/[city], /explore и главной.
 * Кэшируется Next.js на 30 минут + Redis 6 часов на бэкенде.
 */
export async function fetchExploreDealsSSR({ origin = 'MOW', month = '', direct = false, limit = 12 } = {}) {
  try {
    const query = new URLSearchParams({
      origin: String(origin || 'MOW').toUpperCase(),
      direct: direct ? 'true' : 'false',
      limit: String(limit),
    });
    if (month) query.set('month', month);

    const res = await fetch(`${INTERNAL_BACKEND_URL}/api/v1/explore?${query.toString()}`, {
      headers: getInternalSsrHeaders(),
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
