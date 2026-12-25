/**
 * Локализация Telegram-бота (@PilgrimTravel_bot): RU + британский английский (en-GB).
 * Поддерживает автоопределение по ctx.from.language_code, переключение через /lang и кнопку 🌐 RU / EN,
 * а также локализованные ссылки на Mini App (/ и /en).
 */

export function normalizeBotLang(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'en' || clean.startsWith('en-') || clean.startsWith('en_')) {
    return 'en';
  }
  return 'ru';
}

export function detectTelegramLang(fromUser) {
  const code = String(fromUser?.language_code || '').trim().toLowerCase();
  if (code.startsWith('en')) return 'en';
  return 'ru';
}

export function localizeMiniAppUrl(siteUrl = '', path = '/', lang = 'ru') {
  const base = String(siteUrl || '').trim().replace(/\/$/, '');
  if (!base) return '';
  const cleanPath = String(path || '/').startsWith('/') ? String(path || '/') : `/${path}`;
  if (normalizeBotLang(lang) === 'en') {
    if (cleanPath === '/') return `${base}/en`;
    if (cleanPath.startsWith('/en')) return `${base}${cleanPath}`;
    return `${base}/en${cleanPath}`;
  }
  return cleanPath === '/' ? base : `${base}${cleanPath}`;
}

export function formatBotShortDate(isoDate = '', lang = 'ru') {
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const isEn = normalizeBotLang(lang) === 'en';
  const months = isEn
    ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    : ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  return `${parseInt(match[3], 10)} ${months[parseInt(match[2], 10) - 1] || match[2]}`;
}

export function formatBotMinutes(totalMinutes, lang = 'ru') {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const isEn = normalizeBotLang(lang) === 'en';
  if (isEn) {
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }
  if (h === 0) return `${m}м`;
  if (m === 0) return `${h}ч`;
  return `${h}ч ${m}м`;
}

export function formatBotRub(val, lang = 'ru') {
  const isEn = normalizeBotLang(lang) === 'en';
  const num = Math.round(Number(val) || 0).toLocaleString(isEn ? 'en-GB' : 'ru-RU');
  return `${num} ₽`;
}

export function formatBotOfferPrice(offer, lang = 'ru') {
  const isEn = normalizeBotLang(lang) === 'en';
  const num = Math.round(Number(offer?.priceOriginal) || 0).toLocaleString(isEn ? 'en-GB' : 'ru-RU');
  const cur = String(offer?.currency || 'RUB').toUpperCase();
  if (cur === 'RUB') return `${num} ₽`;
  if (cur === 'EUR') return isEn ? `€${num}` : `${num} €`;
  if (cur === 'USD') return isEn ? `$${num}` : `${num} $`;
  if (cur === 'GBP') return isEn ? `£${num}` : `${num} £`;
  return `${num} ${cur}`;
}

export const BOT_STRINGS = {
  ru: {
    sortOptions: [
      { key: 'smart_score', label: '🔥 Умный' },
      { key: 'price_asc', label: '💰 Дешевле' },
      { key: 'duration_asc', label: '⚡ Быстрее' },
    ],
    sortLabels: {
      smart_score: '🔥 Оптимальные',
      price_asc: '💰 Сначала дешевле',
      duration_asc: '⚡ Сначала быстрее',
    },
    sourceLabels: {
      aviasales: 'Aviasales (РФ)',
      amadeus: 'Amadeus GDS',
      yandex: 'Яндекс Путешествия',
    },
    buttons: {
      openMiniApp: '✈ Открыть поиск авиабилетов (Mini App)',
      openWeb: '🌐 Открыть веб-поиск авиабилетов',
      alertsCabinet: '🔔 Личный кабинет подписок',
      alertsCabinetShort: '📋 Личный кабинет подписок',
      quickMowIst: '🇷🇺 Москва → Стамбул',
      quickMowAer: '🌊 Москва → Сочи',
      quickMowDxb: '🏙 Москва → Дубай',
      quickLedIst: '🌉 СПб → Стамбул',
      langSwitch: '🌐 Язык: RU → EN',
      directActive: '✅ Прямые',
      direct: '✈ Прямые',
      baggageActive: '✅ С багажом',
      baggage: '🧳 Багаж',
      cardsRuActive: '✅ Карты РФ',
      cardsAll: '💳 Все карты',
      trackPrice: '🔔 Следить за ценой',
      prev: '⬅️ Назад',
      next: 'Вперёд ➡️',
      openSearchMiniApp: '🌐 Открыть в Mini App',
      openSearchWeb: '🌐 Открыть на сайте',
      home: '🏠 Главная',
      mainMenu: '🏠 Главное меню',
      delete: '🗑 Удалить',
      newAlert: '➕ Новая подписка',
      refresh: '🔄 Обновить',
      goToTicket: '✈ Перейти к билету',
    },
    homeTitle: (handle) => `✈ <b>${handle} — поиск и сравнение авиабилетов</b>`,
    homeBody:
      `Мы сравниваем тарифы авиакомпаний и партнёрских касс без наценок и комиссий.\n\n` +
      `🔎 <b>Как найти билеты:</b> напишите маршрут и дату в чат:\n` +
      `• <code>Москва Стамбул 15.07</code>\n` +
      `• <code>MOW AER 2026-07-20</code>\n` +
      `• <code>Москва Дубай</code> (поиск на +14 дней)\n\n` +
      `🔔 <b>Следить за ценой:</b> нажмите «Личный кабинет подписок» или отправьте\n` +
      `<code>/alert MOW IST 2026-07-15 15000</code>`,
    statusLine: (status, providers, dbOk) =>
      `\n\n<i>Статус: Backend ${status} | Провайдеры: ${providers} | БД: ${dbOk ? 'OK' : '—'}</i>`,
    statusOffline: '\n\n<i>⚠️ Сервер поиска временно недоступен</i>',
    filterDirect: 'прямые',
    filterBaggage: 'с багажом',
    filterCardsRu: 'карты РФ',
    filtersPrefix: 'Фильтры:',
    foundLabel: 'Найдено:',
    noFlights: (origin, dest, dateLabel) =>
      `🔍 По маршруту <b>${origin} → ${dest}</b> (${dateLabel}) рейсы не найдены.\n` +
      `Попробуйте отключить часть фильтров или выбрать другую дату.`,
    stopsDirect: 'Прямой',
    stopsCount: (n) => `${n} перес.`,
    stopsDirectLower: 'прямой',
    baggageYes: '🧳 с багажом',
    baggageNo: 'без багажа',
    cardsRu: '💳 Карты РФ',
    cardsGlobal: '🌐 Global',
    goToTicketInline: (src) => `Перейти к билету (${src})`,
    resultsFooter: (page, totalPages) =>
      `<i>Страница ${page} из ${totalPages} · Мы не продаём билеты напрямую и не берём комиссию.</i>`,
    searching: (origin, dest, dateLabel) => `🔎 Ищу билеты ${origin} → ${dest} (${dateLabel})...`,
    cabinetEmpty:
      `🔔 <b>Личный кабинет подписок</b>\n\n` +
      `У вас пока нет активных подписок на снижение цены.\n\n` +
      `Чтобы создать подписку:\n` +
      `1) Найдите любой маршрут и нажмите <b>«🔔 Следить за ценой»</b>, или\n` +
      `2) Отправьте команду:\n<code>/alert MOW IST 2026-07-15 15000</code>`,
    cabinetHeader: (count) =>
      `🔔 <b>Личный кабинет подписок (${count})</b>\n` +
      `Бот автоматически проверяет цены и пришлёт уведомление, когда билет станет дешевле указанного порога.`,
    cabinetLastPrice: (price) => ` · последняя: ${price}`,
    cabinetTarget: (price) => `🎯 Цель: до <b>${price}</b>`,
    alertSavedDeepLink: (updated, origin, dest, dateLabel, price) =>
      `✅ Подписка ${updated ? 'обновлена' : 'создана'} по ссылке с сайта!\n` +
      `✈ <b>${origin} → ${dest}</b> (${dateLabel})\n` +
      `🎯 Уведомим, когда цена опустится до <b>${price}</b>.`,
    alertSaved: (updated, origin, dest, dateLabel, price) =>
      `✅ Подписка ${updated ? 'обновлена' : 'создана'}!\n` +
      `✈ <b>${origin} → ${dest}</b> (${dateLabel})\n` +
      `🎯 Уведомим, когда цена опустится до <b>${price}</b>.`,
    alertSavedShort: (updated, origin, dest, dateLabel, price) =>
      `✅ Подписка ${updated ? 'обновлена' : 'сохранена'}!\n` +
      `✈ <b>${origin} → ${dest}</b> (${dateLabel})\n` +
      `🎯 Порог уведомления: <b>${price}</b>`,
    alertCreateFailed: (msg) => `⚠️ Не удалось создать подписку: ${msg}`,
    invalidDatePrefix: (badToken) => `⚠️ Некорректная дата <code>${badToken}</code>.\n\n`,
    alertHelpPrompt:
      `🔔 Укажите маршрут, дату и целевую цену в рублях:\n` +
      `<code>/alert MOW IST 2026-07-15 15000</code>\n` +
      `или\n` +
      `<code>/alert Москва Сочи 20.07 12000</code>`,
    unknownCityAlert:
      '⚠️ Не удалось распознать город вылета или прилёта. Попробуйте IATA-коды (например, MOW IST).',
    unknownCitySearch:
      '⚠️ Не удалось определить один из городов. Проверьте написание или используйте 3-буквенные коды (например, MOW IST).',
    searchHelpPrompt:
      `🔎 Напишите два города или IATA-кода (и опционально корректную дату), например:\n` +
      `• <code>Москва Стамбул 15.07</code>\n` +
      `• <code>MOW AER 2026-07-20</code>`,
    enterTargetPriceError:
      'Введите целевую цену числом в рублях (например, <code>15000</code>) или нажмите /start для отмены.',
    newAlertHelp:
      `➕ <b>Создание новой подписки</b>\n\n` +
      `Отправьте команду в формате:\n` +
      `<code>/alert MOW IST 2026-07-15 15000</code>\n` +
      `или\n` +
      `<code>/alert Москва Сочи 20.07 12000</code>`,
    createCurrentPrompt: (origin, dest, dateLabel, suggested) =>
      `🔔 Подписка на <b>${origin} → ${dest}</b> (${dateLabel}).\n\n` +
      `Напишите желаемую максимальную цену в рублях (например, <code>${suggested}</code>):`,
    needSearchFirst: 'Сначала выполните поиск маршрута.',
    cbHome: 'Главное меню',
    cbCabinetUpdated: 'Список подписок актуален',
    cbAlertDeleted: 'Подписка удалена',
    cbAlertNotFound: 'Подписка не найдена.',
    cbSessionExpired: 'Сессия устарела. Нажмите «Главная» или введите маршрут заново.',
    langPrompt: '🌐 <b>Выберите язык интерфейса бота и Mini App:</b>',
    langChanged: '✅ Язык переключён на <b>Русский (RU)</b>.',
    cbLangChanged: 'Язык: Русский',
    alertNotification: ({ origin, dest, dateLabel, airline, flightNumber, stopsText, priceText, targetText }) =>
      `🔥 <b>Цена снизилась по вашей подписке!</b>\n\n` +
      `✈ <b>${origin} → ${dest}</b> (${dateLabel})\n` +
      `🛫 ${airline || 'Авиакомпания'} (${flightNumber || 'рейс'}) · ${stopsText}\n` +
      `💵 Найдено за <b>${priceText}</b> (ваша цель: до ${targetText})\n\n` +
      `<i>Переход ведёт на сайт партнёра без комиссии.</i>`,
    statsTitle: (handle) => `📈 <b>Статистика ${handle}</b>`,
    statsUsers: '👥 Пользователей:',
    statsAlerts: '🔔 Активных подписок:',
    statsClicks: '🖱 Переходы по партнёрским ссылкам:',
    statsNoClicks: '• Пока нет переходов',
    statsTopRoutes: '🔥 Топ маршрутов:',
  },

  // Грамотный британский английский (en-GB)
  en: {
    sortOptions: [
      { key: 'smart_score', label: '🔥 Best' },
      { key: 'price_asc', label: '💰 Cheapest' },
      { key: 'duration_asc', label: '⚡ Fastest' },
    ],
    sortLabels: {
      smart_score: '🔥 Best value',
      price_asc: '💰 Cheapest first',
      duration_asc: '⚡ Fastest first',
    },
    sourceLabels: {
      aviasales: 'Aviasales',
      amadeus: 'Amadeus GDS',
      yandex: 'Yandex Travel',
    },
    buttons: {
      openMiniApp: '✈ Open flight search (Mini App)',
      openWeb: '🌐 Open web flight search',
      alertsCabinet: '🔔 My price alerts',
      alertsCabinetShort: '📋 My price alerts',
      quickMowIst: '✈ Moscow → Istanbul',
      quickMowAer: '🌊 Moscow → Sochi',
      quickMowDxb: '🏙 Moscow → Dubai',
      quickLedIst: '🌉 St Petersburg → Istanbul',
      langSwitch: '🌐 Language: EN → RU',
      directActive: '✅ Direct',
      direct: '✈ Direct',
      baggageActive: '✅ Baggage',
      baggage: '🧳 Baggage',
      cardsRuActive: '✅ RU cards',
      cardsAll: '💳 All cards',
      trackPrice: '🔔 Track price',
      prev: '⬅️ Prev',
      next: 'Next ➡️',
      openSearchMiniApp: '🌐 Open in Mini App',
      openSearchWeb: '🌐 Open on website',
      home: '🏠 Home',
      mainMenu: '🏠 Main menu',
      delete: '🗑 Delete',
      newAlert: '➕ New alert',
      refresh: '🔄 Refresh',
      goToTicket: '✈ View ticket',
    },
    homeTitle: (handle) => `✈ <b>${handle} — flight search &amp; fare comparison</b>`,
    homeBody:
      `We compare fares from airlines and authorised travel agencies with no mark-ups or hidden fees.\n\n` +
      `🔎 <b>How to search:</b> send a route and date in chat:\n` +
      `• <code>Moscow Istanbul 15.07</code>\n` +
      `• <code>MOW TYO 2026-07-20</code>\n` +
      `• <code>Moscow Dubai</code> (searches +14 days ahead)\n\n` +
      `🔔 <b>Price drop alerts:</b> tap “My price alerts” or send\n` +
      `<code>/alert MOW IST 2026-07-15 15000</code>`,
    statusLine: (status, providers, dbOk) =>
      `\n\n<i>Status: Backend ${status} | Providers: ${providers} | DB: ${dbOk ? 'OK' : '—'}</i>`,
    statusOffline: '\n\n<i>⚠️ Search service is temporarily unavailable</i>',
    filterDirect: 'direct',
    filterBaggage: 'baggage included',
    filterCardsRu: 'RU cards',
    filtersPrefix: 'Filters:',
    foundLabel: 'Found:',
    noFlights: (origin, dest, dateLabel) =>
      `🔍 No flights found for <b>${origin} → ${dest}</b> (${dateLabel}).\n` +
      `Try relaxing your filters or selecting another departure date.`,
    stopsDirect: 'Direct',
    stopsCount: (n) => (n === 1 ? '1 stop' : `${n} stops`),
    stopsDirectLower: 'direct',
    baggageYes: '🧳 baggage included',
    baggageNo: 'no checked baggage',
    cardsRu: '💳 RU cards',
    cardsGlobal: '🌐 International cards',
    goToTicketInline: (src) => `Proceed to booking (${src})`,
    resultsFooter: (page, totalPages) =>
      `<i>Page ${page} of ${totalPages} · We do not sell tickets directly and charge no commission.</i>`,
    searching: (origin, dest, dateLabel) => `🔎 Searching flights ${origin} → ${dest} (${dateLabel})...`,
    cabinetEmpty:
      `🔔 <b>My price alerts</b>\n\n` +
      `You do not have any active price drop alerts yet.\n\n` +
      `To create one:\n` +
      `1) Search for any route and tap <b>“🔔 Track price”</b>, or\n` +
      `2) Send a command:\n<code>/alert MOW IST 2026-07-15 15000</code>`,
    cabinetHeader: (count) =>
      `🔔 <b>My price alerts (${count})</b>\n` +
      `The bot monitors fares automatically and messages you when a ticket drops below your target.`,
    cabinetLastPrice: (price) => ` · last check: ${price}`,
    cabinetTarget: (price) => `🎯 Target: up to <b>${price}</b>`,
    alertSavedDeepLink: (updated, origin, dest, dateLabel, price) =>
      `✅ Price alert ${updated ? 'updated' : 'created'} from the website!\n` +
      `✈ <b>${origin} → ${dest}</b> (${dateLabel})\n` +
      `🎯 We will notify you once the fare drops to <b>${price}</b>.`,
    alertSaved: (updated, origin, dest, dateLabel, price) =>
      `✅ Price alert ${updated ? 'updated' : 'created'}!\n` +
      `✈ <b>${origin} → ${dest}</b> (${dateLabel})\n` +
      `🎯 We will notify you once the fare drops to <b>${price}</b>.`,
    alertSavedShort: (updated, origin, dest, dateLabel, price) =>
      `✅ Price alert ${updated ? 'updated' : 'saved'}!\n` +
      `✈ <b>${origin} → ${dest}</b> (${dateLabel})\n` +
      `🎯 Target price: <b>${price}</b>`,
    alertCreateFailed: (msg) => `⚠️ Could not create the alert: ${msg}`,
    invalidDatePrefix: (badToken) => `⚠️ Invalid date <code>${badToken}</code>.\n\n`,
    alertHelpPrompt:
      `🔔 Please specify a route, departure date, and target price in RUB:\n` +
      `<code>/alert MOW IST 2026-07-15 15000</code>\n` +
      `or\n` +
      `<code>/alert Moscow Istanbul 20.07 15000</code>`,
    unknownCityAlert:
      '⚠️ Could not recognise the departure or arrival city. Please try 3-letter IATA codes (e.g. MOW IST).',
    unknownCitySearch:
      '⚠️ Could not recognise one of the cities. Please check the spelling or use 3-letter IATA codes (e.g. MOW IST).',
    searchHelpPrompt:
      `🔎 Send two cities or IATA codes (plus an optional date), for example:\n` +
      `• <code>Moscow Istanbul 15.07</code>\n` +
      `• <code>MOW TYO 2026-07-20</code>`,
    enterTargetPriceError:
      'Please enter your target price as a number in RUB (e.g. <code>15000</code>), or tap /start to cancel.',
    newAlertHelp:
      `➕ <b>Create a new price alert</b>\n\n` +
      `Send a command in this format:\n` +
      `<code>/alert MOW IST 2026-07-15 15000</code>\n` +
      `or\n` +
      `<code>/alert Moscow Istanbul 20.07 15000</code>`,
    createCurrentPrompt: (origin, dest, dateLabel, suggested) =>
      `🔔 Price alert for <b>${origin} → ${dest}</b> (${dateLabel}).\n\n` +
      `Reply with your target maximum price in RUB (e.g. <code>${suggested}</code>):`,
    needSearchFirst: 'Please search for a route first.',
    cbHome: 'Main menu',
    cbCabinetUpdated: 'Price alerts are up to date',
    cbAlertDeleted: 'Price alert deleted',
    cbAlertNotFound: 'Price alert not found.',
    cbSessionExpired: 'Session expired. Tap “Home” or enter a route again.',
    langPrompt: '🌐 <b>Choose your preferred language for the bot and Mini App:</b>',
    langChanged: '✅ Language switched to <b>English (UK)</b>.',
    cbLangChanged: 'Language: English (UK)',
    alertNotification: ({ origin, dest, dateLabel, airline, flightNumber, stopsText, priceText, targetText }) =>
      `🔥 <b>Price drop on your tracked route!</b>\n\n` +
      `✈ <b>${origin} → ${dest}</b> (${dateLabel})\n` +
      `🛫 ${airline || 'Airline'} (${flightNumber || 'flight'}) · ${stopsText}\n` +
      `💵 Found for <b>${priceText}</b> (your target: up to ${targetText})\n\n` +
      `<i>The link opens our authorised partner website with no commission.</i>`,
    statsTitle: (handle) => `📈 <b>Statistics for ${handle}</b>`,
    statsUsers: '👥 Users:',
    statsAlerts: '🔔 Active price alerts:',
    statsClicks: '🖱 Partner outbound clicks:',
    statsNoClicks: '• No outbound clicks yet',
    statsTopRoutes: '🔥 Top routes:',
  },
};

export function getBotStrings(lang = 'ru') {
  return BOT_STRINGS[normalizeBotLang(lang)] || BOT_STRINGS.ru;
}
