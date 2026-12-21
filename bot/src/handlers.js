import {
  createAlert,
  deleteAlert,
  getAdminStats,
  getHealth,
  listAlerts,
  resolveLocationIata,
  searchFlights,
} from './backendClient.js';
import {
  buildAlertsCabinetKeyboard,
  buildHomeKeyboard,
  buildSearchKeyboard,
} from './keyboards.js';
import {
  formatMinutesRu,
  formatShortRuDate,
  getDefaultDateIso,
  parseAlertCommandText,
  parseAlertDeepLinkPayload,
  parseFlightSearchText,
} from './queryParser.js';

const BOT_HANDLE = `@${(process.env.BOT_USERNAME || 'PilgrimTravel_bot').replace(/^@/, '')}`;

const SORT_LABELS = {
  smart_score: '🔥 Оптимальные',
  price_asc: '💰 Сначала дешевле',
  duration_asc: '⚡ Сначала быстрее',
};

const SOURCE_LABELS = {
  aviasales: 'Aviasales (РФ)',
  amadeus: 'Amadeus GDS',
  yandex: 'Яндекс Путешествия',
};

function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isMessageNotModifiedError(err) {
  const msg = `${err?.description || ''} ${err?.message || ''}`.toLowerCase();
  return msg.includes('message is not modified');
}

async function safeEditMessageText(ctx, text, options) {
  try {
    await ctx.editMessageText(text, options);
  } catch (err) {
    if (!isMessageNotModifiedError(err)) {
      throw err;
    }
  }
}

function formatRub(val) {
  return `${Math.round(Number(val) || 0).toLocaleString('ru-RU')} ₽`;
}

function formatOfferPrice(offer) {
  const num = Math.round(Number(offer.priceOriginal) || 0).toLocaleString('ru-RU');
  const cur = String(offer.currency || 'RUB').toUpperCase();
  if (cur === 'RUB') return `${num} ₽`;
  if (cur === 'EUR') return `${num} €`;
  if (cur === 'USD') return `${num} $`;
  return `${num} ${cur}`;
}

function formatTimeFromIso(iso = '') {
  const match = String(iso).match(/T(\d{2}:\d{2})/);
  return match ? match[1] : '—';
}

function getHomeText(statusLine = '') {
  return (
    `✈ <b>${escapeHtml(BOT_HANDLE)} — поиск и сравнение авиабилетов</b>\n\n` +
    `Мы сравниваем тарифы авиакомпаний и партнёрских касс без наценок и комиссий.\n\n` +
    `🔎 <b>Как найти билеты:</b> напишите маршрут и дату в чат:\n` +
    `• <code>Москва Стамбул 15.07</code>\n` +
    `• <code>MOW AER 2026-07-20</code>\n` +
    `• <code>Москва Дубай</code> (поиск на +14 дней)\n\n` +
    `🔔 <b>Следить за ценой:</b> нажмите «Личный кабинет подписок» или отправьте\n` +
    `<code>/alert MOW IST 2026-07-15 15000</code>` +
    statusLine
  );
}

function formatFlightResults(data, sessionState) {
  const { query, page, totalPages, totalItems, items } = data;
  const sortLabel = SORT_LABELS[sessionState.sortBy] || SORT_LABELS.smart_score;
  const dateLabel = formatShortRuDate(query.departureDate);
  const filters = [];
  if (sessionState.directOnly) filters.push('прямые');
  if (sessionState.withBaggage) filters.push('с багажом');
  if (sessionState.paymentRegion === 'RU') filters.push('карты РФ');

  const filterLine = filters.length > 0 ? ` | Фильтры: ${filters.join(', ')}` : '';

  if (!items || items.length === 0) {
    return (
      `🔍 По маршруту <b>${escapeHtml(query.origin)} → ${escapeHtml(query.destination)}</b> (${dateLabel}) рейсы не найдены.\n` +
      `Попробуйте отключить часть фильтров или выбрать другую дату.`
    );
  }

  const lines = [
    `✈ <b>${escapeHtml(query.origin)} → ${escapeHtml(query.destination)}</b> · ${dateLabel}`,
    `📊 ${sortLabel}${filterLine} | Найдено: <b>${totalItems}</b>`,
    '',
  ];

  items.forEach((flight, idx) => {
    const num = (page - 1) * 4 + idx + 1;
    const leg = flight.itineraries?.[0];
    const firstSeg = leg?.segments?.[0];
    const lastSeg = leg?.segments?.[leg.segments.length - 1];
    const bestOffer = flight.offers?.[0];
    if (!firstSeg || !lastSeg || !bestOffer) return;

    const depTime = formatTimeFromIso(firstSeg.departureAt);
    const arrTime = formatTimeFromIso(lastSeg.arrivalAt);
    const stopsText = flight.maxStops === 0 ? 'Прямой' : `${flight.maxStops} перес.`;
    const durText = formatMinutesRu(flight.totalDurationMin);
    const bagText = bestOffer.baggageIncluded ? '🧳 с багажом' : 'без багажа';
    const cardText = bestOffer.paymentRegion === 'RU' ? '💳 Карты РФ' : '🌐 Global';
    const srcLabel = SOURCE_LABELS[bestOffer.source] || bestOffer.source;

    lines.push(
      `<b>${num}. ${escapeHtml(firstSeg.carrierName || firstSeg.carrierCode)}</b> (${escapeHtml(firstSeg.flightNumber)})\n` +
        `🕒 ${depTime} ${escapeHtml(firstSeg.origin)} → ${arrTime} ${escapeHtml(lastSeg.destination)} · ${durText} · <i>${stopsText}</i>\n` +
        `💵 <b>${formatOfferPrice(bestOffer)}</b> · ${bagText} · ${cardText}\n` +
        `👉 <a href="${bestOffer.redirectUrl}">Перейти к билету (${escapeHtml(srcLabel)})</a>\n`
    );
  });

  lines.push(
    `<i>Страница ${page} из ${totalPages} · Мы не продаём билеты напрямую и не берём комиссию.</i>`
  );
  return lines.join('\n');
}

function formatAlertsCabinetText(alerts = []) {
  if (alerts.length === 0) {
    return (
      `🔔 <b>Личный кабинет подписок</b>\n\n` +
      `У вас пока нет активных подписок на снижение цены.\n\n` +
      `Чтобы создать подписку:\n` +
      `1) Найдите любой маршрут и нажмите <b>«🔔 Следить за ценой»</b>, или\n` +
      `2) Отправьте команду:\n<code>/alert MOW IST 2026-07-15 15000</code>`
    );
  }

  const lines = [
    `🔔 <b>Личный кабинет подписок (${alerts.length})</b>`,
    `Бот автоматически проверяет цены и пришлёт уведомление, когда билет станет дешевле указанного порога.`,
    '',
  ];

  alerts.forEach((a, idx) => {
    const lastInfo = a.lastPriceRub ? ` · последняя: ${formatRub(a.lastPriceRub)}` : '';
    lines.push(
      `<b>${idx + 1}. ${escapeHtml(a.origin)} → ${escapeHtml(a.destination)}</b> (${formatShortRuDate(a.departureDate)})\n` +
        `🎯 Цель: до <b>${formatRub(a.targetPriceRub)}</b>${lastInfo}`
    );
  });

  return lines.join('\n');
}

async function runFlightSearch(ctx, { editMessage = false } = {}) {
  const { origin, destination, departureDate, returnDate, sortBy, directOnly, withBaggage, paymentRegion, page } =
    ctx.session;

  let waitMsg = null;
  if (!editMessage) {
    waitMsg = await ctx.reply(`🔎 Ищу билеты ${origin} → ${destination} (${formatShortRuDate(departureDate)})...`);
  }

  try {
    const data = await searchFlights(ctx.from.id, {
      origin,
      destination,
      departureDate,
      returnDate: returnDate || null,
      adults: 1,
      sortBy,
      directOnly,
      withBaggage,
      paymentRegion: paymentRegion || null,
      page,
      pageSize: 4,
    });

    if (waitMsg) {
      await ctx.api.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});
    }

    const bestFound = data.items?.[0]?.bestPriceRub || null;
    ctx.session.lastBestPriceRub = bestFound;

    const text = formatFlightResults(data, ctx.session);
    const keyboard = buildSearchKeyboard({
      page: data.page,
      totalPages: data.totalPages,
      sortBy,
      directOnly,
      withBaggage,
      paymentRegion,
      origin,
      destination,
      departureDate,
    });

    if (editMessage) {
      await safeEditMessageText(ctx, text, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: keyboard,
      });
    } else {
      await ctx.reply(text, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: keyboard,
      });
    }
  } catch (err) {
    if (waitMsg) {
      await ctx.api.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});
    }
    if (editMessage) {
      await ctx.answerCallbackQuery({ text: err.message, show_alert: true });
    } else {
      await ctx.reply(`⚠️ ${err.message}`);
    }
  }
}

async function openAlertsCabinet(ctx, { editMessage = false } = {}) {
  ctx.session.awaitingAlertPrice = false;
  try {
    const { items } = await listAlerts(ctx.from.id);
    ctx.session.cachedAlerts = items;
    const text = formatAlertsCabinetText(items);
    const keyboard = buildAlertsCabinetKeyboard(items);

    if (editMessage) {
      await safeEditMessageText(ctx, text, {
        parse_mode: 'HTML',
        reply_markup: keyboard,
      });
    } else {
      await ctx.reply(text, {
        parse_mode: 'HTML',
        reply_markup: keyboard,
      });
    }
  } catch (err) {
    if (editMessage) {
      await ctx.answerCallbackQuery({ text: err.message, show_alert: true });
    } else {
      await ctx.reply(`⚠️ ${err.message}`);
    }
  }
}

export async function handleStart(ctx) {
  ctx.session.awaitingAlertPrice = false;
  const startPayload = String(ctx.match || '').trim();

  if (startPayload === 'alerts') {
    return openAlertsCabinet(ctx, { editMessage: false });
  }

  if (startPayload.startsWith('alert_')) {
    const parsed = parseAlertDeepLinkPayload(startPayload);
    if (parsed) {
      try {
        const { alert, updated } = await createAlert(ctx.from.id, parsed);
        await ctx.reply(
          `✅ Подписка ${updated ? 'обновлена' : 'создана'} по ссылке с сайта!\n` +
            `✈ <b>${alert.origin} → ${alert.destination}</b> (${formatShortRuDate(alert.departureDate)})\n` +
            `🎯 Уведомим, когда цена опустится до <b>${formatRub(alert.targetPriceRub)}</b>.`,
          {
            parse_mode: 'HTML',
            reply_markup: buildAlertsCabinetKeyboard([alert]),
          }
        );
        return;
      } catch (err) {
        await ctx.reply(`⚠️ Не удалось создать подписку: ${err.message}`);
      }
    }
  }

  let statusLine = '';
  try {
    const health = await getHealth(ctx.from.id);
    const providers = Array.isArray(health.providers) ? health.providers.join(', ') : 'aviasales';
    statusLine = `\n\n<i>Статус: Backend ${health.status} | Провайдеры: ${providers} | БД: ${health.db ? 'OK' : '—'}</i>`;
  } catch {
    statusLine = '\n\n<i>⚠️ Сервер поиска временно недоступен</i>';
  }

  await ctx.reply(getHomeText(statusLine), {
    parse_mode: 'HTML',
    reply_markup: buildHomeKeyboard(),
  });
}

export async function handleAlertsCommand(ctx) {
  await openAlertsCabinet(ctx, { editMessage: false });
}

export async function handleAlertCommand(ctx) {
  const parsed = parseAlertCommandText(ctx.message?.text || '');
  if (!parsed || parsed.error === 'invalid_date') {
    const prefix =
      parsed?.error === 'invalid_date'
        ? `⚠️ Некорректная дата <code>${escapeHtml(parsed.badToken)}</code>.\n\n`
        : '';
    return ctx.reply(
      `${prefix}🔔 Укажите маршрут, дату и целевую цену в рублях:\n` +
        `<code>/alert MOW IST 2026-07-15 15000</code>\n` +
        `или\n` +
        `<code>/alert Москва Сочи 20.07 12000</code>`,
      { parse_mode: 'HTML' }
    );
  }

  const [originLoc, destLoc] = await Promise.all([
    resolveLocationIata(parsed.originToken),
    resolveLocationIata(parsed.destinationToken),
  ]);

  if (!originLoc || !destLoc) {
    return ctx.reply('⚠️ Не удалось распознать город вылета или прилёта. Попробуйте IATA-коды (например, MOW IST).');
  }

  try {
    const { alert, updated } = await createAlert(ctx.from.id, {
      origin: originLoc.code,
      destination: destLoc.code,
      departureDate: parsed.departureDate,
      targetPriceRub: parsed.targetPriceRub,
    });

    await ctx.reply(
      `✅ Подписка ${updated ? 'обновлена' : 'создана'}!\n` +
        `✈ <b>${alert.origin} → ${alert.destination}</b> (${formatShortRuDate(alert.departureDate)})\n` +
        `🎯 Уведомим, когда цена опустится до <b>${formatRub(alert.targetPriceRub)}</b>.`,
      {
        parse_mode: 'HTML',
        reply_markup: buildAlertsCabinetKeyboard([alert]),
      }
    );
  } catch (err) {
    await ctx.reply(`⚠️ ${err.message}`);
  }
}

export async function handleStats(ctx) {
  try {
    const stats = await getAdminStats(ctx.from.id);
    const clicksText =
      stats.clicksByMarketplace?.length > 0
        ? stats.clicksByMarketplace
            .map((c) => `• ${SOURCE_LABELS[c.marketplace] || c.marketplace}: <b>${c.clicks}</b>`)
            .join('\n')
        : '• Пока нет переходов';

    const routesText =
      stats.topRoutes?.length > 0
        ? '\n\n🔥 Топ маршрутов:\n' +
          stats.topRoutes.map((r) => `• ${r.origin} → ${r.destination}: <b>${r.clicks}</b>`).join('\n')
        : '';

    await ctx.reply(
      `📈 <b>Статистика ${escapeHtml(BOT_HANDLE)}</b>\n\n` +
        `👥 Пользователей: <b>${stats.totalUsers}</b>\n` +
        `🔔 Активных подписок: <b>${stats.activeAlerts ?? 0}</b>\n` +
        `🖱 Переходы по партнёрским ссылкам:\n${clicksText}${routesText}`,
      { parse_mode: 'HTML' }
    );
  } catch (err) {
    await ctx.reply(`⛔ ${err.message}`);
  }
}

export async function handleTextSearch(ctx) {
  const rawText = ctx.message?.text?.trim();
  if (!rawText || rawText.startsWith('/')) return;

  // Если пользователь вводит целевую цену после нажатия «🔔 Следить за ценой»
  if (ctx.session.awaitingAlertPrice && ctx.session.origin && ctx.session.destination && ctx.session.departureDate) {
    const digits = rawText.replace(/[^\d]/g, '');
    const targetPriceRub = Number(digits);
    if (!Number.isFinite(targetPriceRub) || targetPriceRub < 500) {
      return ctx.reply('Введите целевую цену числом в рублях (например, <code>15000</code>) или нажмите /start для отмены.', {
        parse_mode: 'HTML',
      });
    }

    ctx.session.awaitingAlertPrice = false;
    try {
      const { alert, updated } = await createAlert(ctx.from.id, {
        origin: ctx.session.origin,
        destination: ctx.session.destination,
        departureDate: ctx.session.departureDate,
        targetPriceRub,
      });

      await ctx.reply(
        `✅ Подписка ${updated ? 'обновлена' : 'сохранена'}!\n` +
          `✈ <b>${alert.origin} → ${alert.destination}</b> (${formatShortRuDate(alert.departureDate)})\n` +
          `🎯 Порог уведомления: <b>${formatRub(alert.targetPriceRub)}</b>`,
        { parse_mode: 'HTML' }
      );
      return openAlertsCabinet(ctx, { editMessage: false });
    } catch (err) {
      return ctx.reply(`⚠️ ${err.message}`);
    }
  }

  const parsed = parseFlightSearchText(rawText);
  if (!parsed || parsed.error === 'invalid_date') {
    const prefix =
      parsed?.error === 'invalid_date'
        ? `⚠️ Некорректная дата <code>${escapeHtml(parsed.badToken)}</code>.\n\n`
        : '';
    return ctx.reply(
      `${prefix}🔎 Напишите два города или IATA-кода (и опционально корректную дату), например:\n` +
        `• <code>Москва Стамбул 15.07</code>\n` +
        `• <code>MOW AER 2026-07-20</code>`,
      { parse_mode: 'HTML', reply_markup: buildHomeKeyboard() }
    );
  }

  const [originLoc, destLoc] = await Promise.all([
    resolveLocationIata(parsed.originToken),
    resolveLocationIata(parsed.destinationToken),
  ]);

  if (!originLoc || !destLoc) {
    return ctx.reply(
      '⚠️ Не удалось определить один из городов. Проверьте написание или используйте 3-буквенные коды (например, MOW IST).'
    );
  }

  ctx.session.origin = originLoc.code;
  ctx.session.destination = destLoc.code;
  ctx.session.departureDate = parsed.departureDate;
  ctx.session.returnDate = parsed.returnDate;
  ctx.session.page = 1;

  await runFlightSearch(ctx, { editMessage: false });
}

export async function handleCallback(ctx) {
  const action = ctx.callbackQuery?.data;
  if (!action || action === 'noop') {
    return ctx.answerCallbackQuery();
  }

  if (action === 'go:home') {
    ctx.session.awaitingAlertPrice = false;
    await safeEditMessageText(ctx, getHomeText(), {
      parse_mode: 'HTML',
      reply_markup: buildHomeKeyboard(),
    });
    return ctx.answerCallbackQuery('Главное меню');
  }

  if (action === 'alerts:cabinet') {
    await openAlertsCabinet(ctx, { editMessage: true });
    return ctx.answerCallbackQuery('Список подписок актуален');
  }

  if (action === 'alert:new_help') {
    await ctx.answerCallbackQuery();
    return ctx.reply(
      `➕ <b>Создание новой подписки</b>\n\n` +
        `Отправьте команду в формате:\n` +
        `<code>/alert MOW IST 2026-07-15 15000</code>\n` +
        `или\n` +
        `<code>/alert Москва Сочи 20.07 12000</code>`,
      { parse_mode: 'HTML' }
    );
  }

  if (action === 'alert:create_current') {
    if (!ctx.session.origin || !ctx.session.destination || !ctx.session.departureDate) {
      return ctx.answerCallbackQuery({ text: 'Сначала выполните поиск маршрута.', show_alert: true });
    }
    ctx.session.awaitingAlertPrice = true;
    const suggested = ctx.session.lastBestPriceRub
      ? Math.max(1000, Math.round((ctx.session.lastBestPriceRub * 0.9) / 100) * 100)
      : 15000;
    await ctx.answerCallbackQuery();
    return ctx.reply(
      `🔔 Подписка на <b>${ctx.session.origin} → ${ctx.session.destination}</b> (${formatShortRuDate(ctx.session.departureDate)}).\n\n` +
        `Напишите желаемую максимальную цену в рублях (например, <code>${suggested}</code>):`,
      { parse_mode: 'HTML' }
    );
  }

  if (action.startsWith('alert:del:')) {
    const alertId = Number(action.split(':')[2]);
    try {
      await deleteAlert(ctx.from.id, alertId);
      await openAlertsCabinet(ctx, { editMessage: true });
      return ctx.answerCallbackQuery('Подписка удалена');
    } catch (err) {
      return ctx.answerCallbackQuery({ text: err.message, show_alert: true });
    }
  }

  if (action.startsWith('alert:search:')) {
    const alertId = Number(action.split(':')[2]);
    let alerts = ctx.session.cachedAlerts || [];
    let target = alerts.find((a) => a.id === alertId);
    if (!target) {
      const fresh = await listAlerts(ctx.from.id).catch(() => ({ items: [] }));
      alerts = fresh.items || [];
      target = alerts.find((a) => a.id === alertId);
    }
    if (!target) {
      return ctx.answerCallbackQuery({ text: 'Подписка не найдена.', show_alert: true });
    }

    ctx.session.origin = target.origin;
    ctx.session.destination = target.destination;
    ctx.session.departureDate = target.departureDate;
    ctx.session.returnDate = null;
    ctx.session.page = 1;
    await ctx.answerCallbackQuery();
    return runFlightSearch(ctx, { editMessage: false });
  }

  if (action.startsWith('quick:')) {
    const [, origin, destination] = action.split(':');
    ctx.session.origin = origin;
    ctx.session.destination = destination;
    ctx.session.departureDate = getDefaultDateIso(14);
    ctx.session.returnDate = null;
    ctx.session.page = 1;
    await ctx.answerCallbackQuery();
    return runFlightSearch(ctx, { editMessage: false });
  }

  if (!ctx.session.origin || !ctx.session.destination || !ctx.session.departureDate) {
    return ctx.answerCallbackQuery({
      text: 'Сессия устарела. Нажмите «Главная» или введите маршрут заново.',
      show_alert: true,
    });
  }

  if (action.startsWith('sort:')) {
    ctx.session.sortBy = action.split(':')[1];
    ctx.session.page = 1;
  } else if (action === 'toggle:direct') {
    ctx.session.directOnly = !ctx.session.directOnly;
    ctx.session.page = 1;
  } else if (action === 'toggle:baggage') {
    ctx.session.withBaggage = !ctx.session.withBaggage;
    ctx.session.page = 1;
  } else if (action === 'toggle:region') {
    ctx.session.paymentRegion = ctx.session.paymentRegion === 'RU' ? '' : 'RU';
    ctx.session.page = 1;
  } else if (action.startsWith('page:')) {
    ctx.session.page = Number(action.split(':')[1]) || 1;
  }

  await runFlightSearch(ctx, { editMessage: true });
  await ctx.answerCallbackQuery().catch(() => {});
}
