import { InlineKeyboard } from 'grammy';
import { formatShortRuDate } from './queryParser.js';

const SORT_OPTIONS = [
  { key: 'smart_score', label: '🔥 Умный' },
  { key: 'price_asc', label: '💰 Дешевле' },
  { key: 'duration_asc', label: '⚡ Быстрее' },
];

export function getPublicSiteUrl() {
  const raw = (process.env.DOMAIN_NAME || process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/$/, '');
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  return `http://${raw}`;
}

export function buildHomeKeyboard(siteUrl = getPublicSiteUrl()) {
  const kb = new InlineKeyboard();

  // Telegram разрешает webApp-кнопки только для HTTPS; при HTTP показываем обычную ссылку на витрину
  if (siteUrl.startsWith('https://')) {
    kb.webApp('✈ Открыть поиск авиабилетов (Mini App)', siteUrl).row();
  } else if (siteUrl.startsWith('http://')) {
    kb.url('🌐 Открыть веб-поиск авиабилетов', siteUrl).row();
  }

  kb.text('🔔 Личный кабинет подписок', 'alerts:cabinet').row();

  kb.text('🇷🇺 Москва → Стамбул', 'quick:MOW:IST')
    .text('🌊 Москва → Сочи', 'quick:MOW:AER')
    .row();

  kb.text('🏙 Москва → Дубай', 'quick:MOW:DXB')
    .text('🌉 СПб → Стамбул', 'quick:LED:IST');

  return kb;
}

export function buildSearchKeyboard({
  page,
  totalPages,
  sortBy,
  directOnly,
  withBaggage,
  paymentRegion,
  siteUrl = getPublicSiteUrl(),
  origin = '',
  destination = '',
  departureDate = '',
}) {
  const kb = new InlineKeyboard();

  // 1-й ряд: сортировка
  SORT_OPTIONS.forEach((opt) => {
    const active = sortBy === opt.key ? `✅ ${opt.label}` : opt.label;
    kb.text(active, `sort:${opt.key}`);
  });
  kb.row();

  // 2-й ряд: фильтры
  kb.text(directOnly ? '✅ Прямые' : '✈ Прямые', 'toggle:direct')
    .text(withBaggage ? '✅ С багажом' : '🧳 Багаж', 'toggle:baggage')
    .text(paymentRegion === 'RU' ? '✅ Карты РФ' : '💳 Все карты', 'toggle:region')
    .row();

  // 3-й ряд: подписка на снижение цены + Личный кабинет подписок
  kb.text('🔔 Следить за ценой', 'alert:create_current')
    .text('📋 Личный кабинет подписок', 'alerts:cabinet')
    .row();

  // 4-й ряд: пагинация
  if (totalPages > 1) {
    if (page > 1) kb.text('⬅️ Назад', `page:${page - 1}`);
    kb.text(`📄 ${page} / ${totalPages}`, 'noop');
    if (page < totalPages) kb.text('Вперёд ➡️', `page:${page + 1}`);
    kb.row();
  }

  // 5-й ряд: открыть полную выдачу в Mini App / Web + Главная
  if (siteUrl && origin && destination && departureDate) {
    const searchUrl = `${siteUrl}/search?origin=${origin}&destination=${destination}&departureDate=${departureDate}&adults=1`;
    if (siteUrl.startsWith('https://')) {
      kb.webApp('🌐 Открыть в Mini App', searchUrl);
    } else if (siteUrl.startsWith('http://')) {
      kb.url('🌐 Открыть на сайте', searchUrl);
    }
  }
  kb.text('🏠 Главная', 'go:home');

  return kb;
}

export function buildAlertsCabinetKeyboard(alerts = []) {
  const kb = new InlineKeyboard();

  alerts.slice(0, 8).forEach((alert) => {
    const shortDate = formatShortRuDate(alert.departureDate);
    kb.text(`🔎 ${alert.origin}→${alert.destination} (${shortDate})`, `alert:search:${alert.id}`)
      .text('🗑 Удалить', `alert:del:${alert.id}`)
      .row();
  });

  kb.text('➕ Новая подписка', 'alert:new_help')
    .text('🔄 Обновить', 'alerts:cabinet')
    .row();

  kb.text('🏠 Главное меню', 'go:home');
  return kb;
}
