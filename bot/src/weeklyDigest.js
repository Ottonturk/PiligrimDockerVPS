import { InlineKeyboard } from 'grammy';
import { formatBotRub, formatBotShortDate } from './i18n.js';

/**
 * Еженедельный автопостинг «Самые лучшие цены недели» в Telegram-канал:
 * - Не более 5 постов за раз (по умолчанию 4 — по 1 на каждую категорию направлений), 1 раз в неделю;
 * - Под каждым постом кнопки «🔔 Следить за ценой» (deep-link в подписки бота), «🔎 Смотреть билеты» и «📤 Поделиться».
 */

export const WEEKLY_DIGEST_CATEGORIES = [
  {
    key: 'deals',
    title: '🔥 Самые лучшие цены недели',
    subtitle: 'Выгодные направления этой недели без переплат и скрытых комиссий:',
    routes: [
      { slug: 'mow-gyd', origin: 'MOW', destination: 'GYD', label: 'Москва → Баку' },
      { slug: 'mow-msq', origin: 'MOW', destination: 'MSQ', label: 'Москва → Минск' },
      { slug: 'mow-auh', origin: 'MOW', destination: 'AUH', label: 'Москва → Абу-Даби' },
      { slug: 'mow-hkt', origin: 'MOW', destination: 'HKT', label: 'Москва → Пхукет' },
    ],
  },
  {
    key: 'popular',
    title: '✈ Популярные направления недели',
    subtitle: 'Лучшие тарифы из Москвы и регионов РФ (СПб, Екатеринбург, Новосибирск):',
    routes: [
      { slug: 'mow-ist', origin: 'MOW', destination: 'IST', label: 'Москва → Стамбул' },
      { slug: 'led-dxb', origin: 'LED', destination: 'DXB', label: 'Санкт-Петербург → Дубай' },
      { slug: 'svx-ist', origin: 'SVX', destination: 'IST', label: 'Екатеринбург → Стамбул' },
      { slug: 'ovb-dxb', origin: 'OVB', destination: 'DXB', label: 'Новосибирск → Дубай' },
    ],
  },
  {
    key: 'exotic',
    title: '🌴 Экзотические направления недели',
    subtitle: 'Океан, острова и дальние маршруты из Москвы и регионов:',
    routes: [
      { slug: 'mow-mle', origin: 'MOW', destination: 'MLE', label: 'Москва → Мале (Мальдивы)' },
      { slug: 'mow-sez', origin: 'MOW', destination: 'SEZ', label: 'Москва → Маэ (Сейшелы)' },
      { slug: 'led-mle', origin: 'LED', destination: 'MLE', label: 'Санкт-Петербург → Мальдивы' },
      { slug: 'ovb-mle', origin: 'OVB', destination: 'MLE', label: 'Новосибирск → Мальдивы' },
    ],
  },
  {
    key: 'asia',
    title: '⛩ Восточная и Юго-Восточная Азия недели',
    subtitle: 'Япония, Таиланд, Китай и Бали — вылеты из Москвы, СПб и Дальнего Востока:',
    routes: [
      { slug: 'mow-tyo', origin: 'MOW', destination: 'TYO', label: 'Москва → Токио' },
      { slug: 'vvo-tyo', origin: 'VVO', destination: 'TYO', label: 'Владивосток → Токио' },
      { slug: 'led-bkk', origin: 'LED', destination: 'BKK', label: 'Санкт-Петербург → Бангкок' },
      { slug: 'mow-dps', origin: 'MOW', destination: 'DPS', label: 'Москва → Бали' },
    ],
  },
];

export function getNextCalendarMonth(refDate = new Date()) {
  const target = new Date(Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth() + 1, 1));
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getIsoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function suggestAlertTargetRub(priceRub) {
  const num = Number(priceRub) || 0;
  if (!Number.isFinite(num) || num <= 0) return 15000;
  return Math.max(2000, Math.round((num * 0.9) / 500) * 500);
}

export function buildTelegramShareUrl(targetUrl, shareText) {
  const params = new URLSearchParams({
    url: String(targetUrl || 'https://piligrim.io'),
    text: String(shareText || 'Смотри выгодные авиабилеты на Piligrim Flights'),
  });
  return `https://t.me/share/url?${params.toString()}`;
}

export function buildAlertStartLink({ botUsername, origin, destination, departureDate, targetPriceRub }) {
  const cleanBot = String(botUsername || 'PilgrimTravel_bot').replace(/^@/, '');
  const payload = `alert_${origin}_${destination}_${departureDate}_${Math.round(targetPriceRub)}`;
  return `https://t.me/${cleanBot}?start=${payload}`;
}

export function pickCheapestCalendarDay(calendarData) {
  const days = Array.isArray(calendarData?.days) ? calendarData.days : [];
  let best = null;
  for (const day of days) {
    const price = Number(day?.price);
    if (Number.isFinite(price) && price > 0 && (!best || price < best.price)) {
      best = {
        date: String(day.date || '').slice(0, 10),
        price: Math.round(price),
        transfers: Number(day.transfers) || 0,
        airline: day.airlineName || day.airline || '',
      };
    }
  }
  return best;
}

/**
 * Форматирует один пост дайджеста для категории (текст + инлайн-кнопки «Следить за ценой», «Смотреть билеты», «Поделиться»).
 */
export function buildDigestCategoryPost(
  category,
  deals = [],
  { siteUrl = 'https://piligrim.io', botUsername = 'PilgrimTravel_bot' } = {}
) {
  const base = String(siteUrl || 'https://piligrim.io').replace(/\/$/, '');
  const validDeals = (deals || []).filter((d) => d && d.cheapest && d.cheapest.price > 0);
  if (validDeals.length === 0) return null;

  const sorted = [...validDeals].sort((a, b) => a.cheapest.price - b.cheapest.price);
  const featured = sorted[0];

  const lines = [
    `<b>${category.title}</b>`,
    category.subtitle,
    '',
  ];

  for (const item of sorted) {
    const routeUrl = `${base}/flights/${item.slug}`;
    const stopsBadge = item.cheapest.transfers === 0 ? 'прямой' : `пересадок: ${item.cheapest.transfers}`;
    lines.push(
      `• <a href="${routeUrl}"><b>${item.label}</b></a> — от <b>${formatBotRub(item.cheapest.price, 'ru')}</b> ` +
        `(${formatBotShortDate(item.cheapest.date, 'ru')}, ${stopsBadge})`
    );
  }

  lines.push(
    '',
    `<i>Цены актуальны на момент публикации · Без наценок и комиссий на piligrim.io</i>`
  );

  const featuredUrl = `${base}/flights/${featured.slug}`;
  const targetRub = suggestAlertTargetRub(featured.cheapest.price);
  const trackUrl = buildAlertStartLink({
    botUsername,
    origin: featured.origin,
    destination: featured.destination,
    departureDate: featured.cheapest.date,
    targetPriceRub: targetRub,
  });
  const shareText = `${category.title}: ${featured.label} от ${formatBotRub(featured.cheapest.price, 'ru')}!`;
  const shareUrl = buildTelegramShareUrl(featuredUrl, shareText);

  const keyboard = new InlineKeyboard()
    .url(`🔔 Следить за ценой (${featured.origin}→${featured.destination})`, trackUrl)
    .row()
    .url('🔎 Смотреть календарь', featuredUrl)
    .url('📤 Поделиться', shareUrl);

  return {
    categoryKey: category.key,
    text: lines.join('\n'),
    keyboard,
    featured,
  };
}

/**
 * Собирает до maxPosts (не более 5) постов еженедельного дайджеста по реальным ценам из backend.
 */
export async function generateWeeklyDigestPosts({
  fetchCalendar,
  siteUrl = 'https://piligrim.io',
  botUsername = 'PilgrimTravel_bot',
  maxPosts = 4,
  refDate = new Date(),
}) {
  const safeMax = Math.min(5, Math.max(1, Number(maxPosts) || 4));
  const month = getNextCalendarMonth(refDate);
  const posts = [];

  for (const category of WEEKLY_DIGEST_CATEGORIES) {
    if (posts.length >= safeMax) break;
    const deals = await Promise.all(
      category.routes.map(async (route) => {
        try {
          const cal = await fetchCalendar(route.origin, route.destination, month);
          const cheapest = pickCheapestCalendarDay(cal);
          return cheapest ? { ...route, cheapest } : null;
        } catch {
          return null;
        }
      })
    );
    const post = buildDigestCategoryPost(category, deals, { siteUrl, botUsername });
    if (post) posts.push(post);
  }

  return posts;
}

export function shouldSendWeeklyDigestNow({
  now = new Date(),
  targetDayOfWeek = 1,
  targetHourUtc = 8,
  lastSentWeek = '',
} = {}) {
  const currentWeek = getIsoWeekKey(now);
  if (lastSentWeek === currentWeek) return false;
  if (now.getUTCDay() !== Number(targetDayOfWeek)) return false;
  return now.getUTCHours() >= Number(targetHourUtc);
}
