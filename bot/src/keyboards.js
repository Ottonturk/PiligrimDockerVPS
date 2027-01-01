import { InlineKeyboard } from 'grammy';
import {
  formatBotShortDate,
  getBotStrings,
  localizeMiniAppUrl,
  normalizeBotLang,
} from './i18n.js';

export function getPublicSiteUrl() {
  const raw = (process.env.DOMAIN_NAME || process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/$/, '');
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  return `http://${raw}`;
}

export function buildHomeKeyboard(siteUrl = getPublicSiteUrl(), lang = 'ru') {
  const loc = normalizeBotLang(lang);
  const t = getBotStrings(loc);
  const kb = new InlineKeyboard();
  const localizedHomeUrl = localizeMiniAppUrl(siteUrl, '/', loc);

  // Telegram разрешает webApp-кнопки только для HTTPS; при HTTP показываем обычную ссылку на витрину
  if (localizedHomeUrl.startsWith('https://')) {
    kb.webApp(t.buttons.openMiniApp, localizedHomeUrl).row();
  } else if (localizedHomeUrl.startsWith('http://')) {
    kb.url(t.buttons.openWeb, localizedHomeUrl).row();
  }

  kb.text(t.buttons.alertsCabinet, 'alerts:cabinet').row();

  kb.text(t.buttons.quickMowIst, 'quick:MOW:IST')
    .text(t.buttons.quickMowAer, 'quick:MOW:AER')
    .row();

  kb.text(t.buttons.quickMowDxb, 'quick:MOW:DXB')
    .text(t.buttons.quickLedIst, 'quick:LED:IST')
    .row();

  kb.text(t.buttons.langSwitch, 'lang:toggle');

  return kb;
}

export function buildLanguageKeyboard(currentLang = 'ru') {
  const loc = normalizeBotLang(currentLang);
  const t = getBotStrings(loc);
  return new InlineKeyboard()
    .text(loc === 'ru' ? '✅ 🇷🇺 Русский' : '🇷🇺 Русский', 'lang:set:ru')
    .text(loc === 'en' ? '✅ 🇬🇧 English (UK)' : '🇬🇧 English (UK)', 'lang:set:en')
    .row()
    .text(t.buttons.mainMenu, 'go:home');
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
  lang = 'ru',
}) {
  const loc = normalizeBotLang(lang);
  const t = getBotStrings(loc);
  const kb = new InlineKeyboard();

  // 1-й ряд: сортировка
  t.sortOptions.forEach((opt) => {
    const active = sortBy === opt.key ? `✅ ${opt.label}` : opt.label;
    kb.text(active, `sort:${opt.key}`);
  });
  kb.row();

  // 2-й ряд: фильтры
  kb.text(directOnly ? t.buttons.directActive : t.buttons.direct, 'toggle:direct')
    .text(withBaggage ? t.buttons.baggageActive : t.buttons.baggage, 'toggle:baggage')
    .text(paymentRegion === 'RU' ? t.buttons.cardsRuActive : t.buttons.cardsAll, 'toggle:region')
    .row();

  // 3-й ряд: подписка на снижение цены + Личный кабинет подписок
  kb.text(t.buttons.trackPrice, 'alert:create_current')
    .text(t.buttons.alertsCabinetShort, 'alerts:cabinet')
    .row();

  // 4-й ряд: пагинация
  if (totalPages > 1) {
    if (page > 1) kb.text(t.buttons.prev, `page:${page - 1}`);
    kb.text(`📄 ${page} / ${totalPages}`, 'noop');
    if (page < totalPages) kb.text(t.buttons.next, `page:${page + 1}`);
    kb.row();
  }

  // 5-й ряд: открыть полную выдачу в Mini App / Web (на языке пользователя) + Поделиться (с UTM) + Главная
  if (siteUrl && origin && destination && departureDate) {
    const searchPath = `/search?origin=${origin}&destination=${destination}&departureDate=${departureDate}&adults=1`;
    const searchUrl = localizeMiniAppUrl(siteUrl, searchPath, loc);
    const utmShareTarget = `${searchUrl}&utm_source=telegram&utm_medium=bot_share&utm_campaign=search_share&utm_content=${origin.toLowerCase()}-${destination.toLowerCase()}`;
    const shareText =
      loc === 'en'
        ? `Flights ${origin} → ${destination} (${formatBotShortDate(departureDate, loc)}) on Piligrim Flights`
        : `Авиабилеты ${origin} → ${destination} (${formatBotShortDate(departureDate, loc)}) на Piligrim Flights`;
    const shareUrl = `https://t.me/share/url?${new URLSearchParams({ url: utmShareTarget, text: shareText }).toString()}`;
    if (searchUrl.startsWith('https://')) {
      kb.webApp(t.buttons.openSearchMiniApp, searchUrl);
    } else if (searchUrl.startsWith('http://')) {
      kb.url(t.buttons.openSearchWeb, searchUrl);
    }
    kb.url(t.buttons.shareRoute, shareUrl).row();
  }
  kb.text(t.buttons.home, 'go:home');

  return kb;
}

export function buildAlertsCabinetKeyboard(alerts = [], lang = 'ru') {
  const loc = normalizeBotLang(lang);
  const t = getBotStrings(loc);
  const kb = new InlineKeyboard();

  alerts.slice(0, 8).forEach((alert) => {
    const shortDate = formatBotShortDate(alert.departureDate, loc);
    kb.text(`🔎 ${alert.origin}→${alert.destination} (${shortDate})`, `alert:search:${alert.id}`)
      .text(t.buttons.delete, `alert:del:${alert.id}`)
      .row();
  });

  kb.text(t.buttons.newAlert, 'alert:new_help')
    .text(t.buttons.refresh, 'alerts:cabinet')
    .row();

  kb.text(t.buttons.deleteMyData, 'privacy:delete_ask').row();
  kb.text(t.buttons.mainMenu, 'go:home');
  return kb;
}

export function buildConsentKeyboard(lang = 'ru') {
  const loc = normalizeBotLang(lang);
  const t = getBotStrings(loc);
  return new InlineKeyboard()
    .text(t.buttons.acceptConsent, 'consent:accept')
    .row()
    .text(t.buttons.declineConsent, 'consent:decline');
}

export function buildDeleteConfirmKeyboard(lang = 'ru') {
  const loc = normalizeBotLang(lang);
  const t = getBotStrings(loc);
  return new InlineKeyboard()
    .text(t.buttons.confirmDeleteData, 'privacy:delete_confirm')
    .row()
    .text(t.buttons.cancelDelete, 'go:home');
}
