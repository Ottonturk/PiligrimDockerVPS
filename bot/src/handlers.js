import {
  acceptUserConsent,
  createAlert,
  deleteAlert,
  deleteMyData,
  fetchRouteCalendar,
  getAdminStats,
  getHealth,
  getUserConsent,
  getUserLanguage,
  listAlerts,
  resolveLocationIata,
  searchFlights,
  setUserLanguage,
} from './backendClient.js';
import {
  generateWeeklyDigestPosts,
  getConfiguredDigestTargets,
  isDigestEnabled,
  publishDigestToTargets,
} from './weeklyDigest.js';
import {
  buildAlertsCabinetKeyboard,
  buildConsentKeyboard,
  buildDeleteConfirmKeyboard,
  buildHomeKeyboard,
  buildLanguageKeyboard,
  buildSearchKeyboard,
  getPublicSiteUrl,
} from './keyboards.js';
import {
  getDefaultDateIso,
  parseAlertCommandText,
  parseAlertDeepLinkPayload,
  parseFlightSearchText,
} from './queryParser.js';
import {
  detectTelegramLang,
  formatBotMinutes,
  formatBotOfferPrice,
  formatBotRub,
  formatBotShortDate,
  getBotStrings,
  localizeMiniAppUrl,
  normalizeBotLang,
} from './i18n.js';

const BOT_HANDLE = `@${(process.env.BOT_USERNAME || 'PilgrimTravel_bot').replace(/^@/, '')}`;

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

function formatTimeFromIso(iso = '') {
  const match = String(iso).match(/T(\d{2}:\d{2})/);
  return match ? match[1] : '—';
}

async function resolveUserLang(ctx) {
  if (ctx.session?.lang) {
    return normalizeBotLang(ctx.session.lang);
  }

  const userId = ctx.from?.id;
  if (userId) {
    try {
      const stored = await getUserLanguage(userId);
      if (stored) {
        ctx.session.lang = normalizeBotLang(stored);
        return ctx.session.lang;
      }
    } catch {
      // используем автоопределение по Telegram language_code
    }
  }

  // Не записываем нового пользователя в БД до явного согласия (ст. 9 152-ФЗ)
  const detected = detectTelegramLang(ctx.from);
  ctx.session.lang = detected;
  return detected;
}

function getPrivacyUrls(lang = 'ru') {
  const base = getPublicSiteUrl() || 'https://piligrim.io';
  return {
    privacyUrl: localizeMiniAppUrl(base, '/privacy', lang),
    consentUrl: localizeMiniAppUrl(base, '/consent', lang),
  };
}

async function ensureUserConsent(ctx, lang, pendingAlert = null) {
  if (ctx.session?.consented) {
    return true;
  }

  const userId = ctx.from?.id;
  if (userId) {
    try {
      const status = await getUserConsent(userId);
      if (status?.consented) {
        ctx.session.consented = true;
        return true;
      }
    } catch {
      // если проверка не удалась — запрашиваем явное согласие
    }
  }

  ctx.session.pendingAlert = pendingAlert;
  const t = getBotStrings(lang);
  const { privacyUrl, consentUrl } = getPrivacyUrls(lang);
  await ctx.reply(t.consentPrompt(privacyUrl, consentUrl), {
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: buildConsentKeyboard(lang),
  });
  return false;
}

function getHomeText(lang = 'ru', statusLine = '') {
  const t = getBotStrings(lang);
  const { privacyUrl, consentUrl } = getPrivacyUrls(lang);
  return `${t.homeTitle(escapeHtml(BOT_HANDLE))}\n\n${t.homeBody}${t.homePrivacyFooter(privacyUrl, consentUrl)}${statusLine}`;
}

function formatFlightResults(data, sessionState, lang = 'ru') {
  const t = getBotStrings(lang);
  const { query, page, totalPages, totalItems, items } = data;
  const sortLabel = t.sortLabels[sessionState.sortBy] || t.sortLabels.smart_score;
  const dateLabel = formatBotShortDate(query.departureDate, lang);
  const filters = [];
  if (sessionState.directOnly) filters.push(t.filterDirect);
  if (sessionState.withBaggage) filters.push(t.filterBaggage);
  if (sessionState.paymentRegion === 'RU') filters.push(t.filterCardsRu);

  const filterLine = filters.length > 0 ? ` | ${t.filtersPrefix} ${filters.join(', ')}` : '';

  if (!items || items.length === 0) {
    return t.noFlights(escapeHtml(query.origin), escapeHtml(query.destination), dateLabel);
  }

  const lines = [
    `✈ <b>${escapeHtml(query.origin)} → ${escapeHtml(query.destination)}</b> · ${dateLabel}`,
    `📊 ${sortLabel}${filterLine} | ${t.foundLabel} <b>${totalItems}</b>`,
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
    const stopsText = flight.maxStops === 0 ? t.stopsDirect : t.stopsCount(flight.maxStops);
    const durText = formatBotMinutes(flight.totalDurationMin, lang);
    const bagText = bestOffer.baggageIncluded ? t.baggageYes : t.baggageNo;
    const cardText = bestOffer.paymentRegion === 'RU' ? t.cardsRu : t.cardsGlobal;
    const srcLabel = t.sourceLabels[bestOffer.source] || bestOffer.source;

    lines.push(
      `<b>${num}. ${escapeHtml(firstSeg.carrierName || firstSeg.carrierCode)}</b> (${escapeHtml(firstSeg.flightNumber)})\n` +
        `🕒 ${depTime} ${escapeHtml(firstSeg.origin)} → ${arrTime} ${escapeHtml(lastSeg.destination)} · ${durText} · <i>${stopsText}</i>\n` +
        `💵 <b>${formatBotOfferPrice(bestOffer, lang)}</b> · ${bagText} · ${cardText}\n` +
        `👉 <a href="${bestOffer.redirectUrl}">${t.goToTicketInline(escapeHtml(srcLabel))}</a>\n`
    );
  });

  lines.push(t.resultsFooter(page, totalPages));
  return lines.join('\n');
}

function formatAlertsCabinetText(alerts = [], lang = 'ru') {
  const t = getBotStrings(lang);
  if (alerts.length === 0) {
    return t.cabinetEmpty;
  }

  const lines = [t.cabinetHeader(alerts.length), ''];

  alerts.forEach((a, idx) => {
    const lastInfo = a.lastPriceRub ? t.cabinetLastPrice(formatBotRub(a.lastPriceRub, lang)) : '';
    lines.push(
      `<b>${idx + 1}. ${escapeHtml(a.origin)} → ${escapeHtml(a.destination)}</b> (${formatBotShortDate(a.departureDate, lang)})\n` +
        `${t.cabinetTarget(formatBotRub(a.targetPriceRub, lang))}${lastInfo}`
    );
  });

  return lines.join('\n');
}

async function runFlightSearch(ctx, { editMessage = false } = {}) {
  const lang = await resolveUserLang(ctx);
  const t = getBotStrings(lang);
  const { origin, destination, departureDate, returnDate, sortBy, directOnly, withBaggage, paymentRegion, page } =
    ctx.session;

  let waitMsg = null;
  if (!editMessage) {
    waitMsg = await ctx.reply(t.searching(origin, destination, formatBotShortDate(departureDate, lang)));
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

    const text = formatFlightResults(data, ctx.session, lang);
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
      lang,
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
  const lang = await resolveUserLang(ctx);
  ctx.session.awaitingAlertPrice = false;
  try {
    const { items } = await listAlerts(ctx.from.id);
    ctx.session.cachedAlerts = items;
    const text = formatAlertsCabinetText(items, lang);
    const keyboard = buildAlertsCabinetKeyboard(items, lang);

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
  const lang = await resolveUserLang(ctx);
  const t = getBotStrings(lang);
  ctx.session.awaitingAlertPrice = false;
  const startPayload = String(ctx.match || '').trim();

  if (startPayload === 'alerts') {
    return openAlertsCabinet(ctx, { editMessage: false });
  }

  if (startPayload.startsWith('alert_')) {
    const parsed = parseAlertDeepLinkPayload(startPayload);
    if (parsed) {
      const hasConsent = await ensureUserConsent(ctx, lang, { ...parsed, source: 'deeplink' });
      if (!hasConsent) return;
      try {
        const { alert, updated } = await createAlert(ctx.from.id, {
          ...parsed,
          consentAccepted: true,
        });
        await ctx.reply(
          t.alertSavedDeepLink(
            updated,
            alert.origin,
            alert.destination,
            formatBotShortDate(alert.departureDate, lang),
            formatBotRub(alert.targetPriceRub, lang)
          ),
          {
            parse_mode: 'HTML',
            reply_markup: buildAlertsCabinetKeyboard([alert], lang),
          }
        );
        return;
      } catch (err) {
        await ctx.reply(t.alertCreateFailed(err.message));
      }
    }
  }

  let statusLine = '';
  try {
    const health = await getHealth(ctx.from.id);
    const providers = Array.isArray(health.providers) ? health.providers.join(', ') : 'aviasales';
    statusLine = t.statusLine(health.status, providers, Boolean(health.db));
  } catch {
    statusLine = t.statusOffline;
  }

  await ctx.reply(getHomeText(lang, statusLine), {
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: buildHomeKeyboard(undefined, lang),
  });
}

export async function handleLangCommand(ctx) {
  const currentLang = await resolveUserLang(ctx);
  const arg = String(ctx.match || '').trim().toLowerCase();

  if (arg === 'ru' || arg === 'en' || arg === 'en-gb') {
    const nextLang = normalizeBotLang(arg);
    ctx.session.lang = nextLang;
    if (ctx.from?.id && ctx.session?.consented) {
      await setUserLanguage(ctx.from.id, nextLang).catch(() => {});
    }
    const tNext = getBotStrings(nextLang);
    return ctx.reply(`${tNext.langChanged}\n\n${getHomeText(nextLang)}`, {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: buildHomeKeyboard(undefined, nextLang),
    });
  }

  const t = getBotStrings(currentLang);
  return ctx.reply(t.langPrompt, {
    parse_mode: 'HTML',
    reply_markup: buildLanguageKeyboard(currentLang),
  });
}

export async function handleDeleteMeCommand(ctx) {
  const lang = await resolveUserLang(ctx);
  const t = getBotStrings(lang);
  ctx.session.awaitingAlertPrice = false;
  return ctx.reply(t.deleteMePrompt, {
    parse_mode: 'HTML',
    reply_markup: buildDeleteConfirmKeyboard(lang),
  });
}

export async function handleAlertsCommand(ctx) {
  await openAlertsCabinet(ctx, { editMessage: false });
}

export async function handleAlertCommand(ctx) {
  const lang = await resolveUserLang(ctx);
  const t = getBotStrings(lang);
  const parsed = parseAlertCommandText(ctx.message?.text || '');
  if (!parsed || parsed.error === 'invalid_date') {
    const prefix = parsed?.error === 'invalid_date' ? t.invalidDatePrefix(escapeHtml(parsed.badToken)) : '';
    return ctx.reply(`${prefix}${t.alertHelpPrompt}`, { parse_mode: 'HTML' });
  }

  const [originLoc, destLoc] = await Promise.all([
    resolveLocationIata(parsed.originToken),
    resolveLocationIata(parsed.destinationToken),
  ]);

  if (!originLoc || !destLoc) {
    return ctx.reply(t.unknownCityAlert);
  }

  const pendingPayload = {
    origin: originLoc.code,
    destination: destLoc.code,
    departureDate: parsed.departureDate,
    targetPriceRub: parsed.targetPriceRub,
    source: 'command',
  };
  const hasConsent = await ensureUserConsent(ctx, lang, pendingPayload);
  if (!hasConsent) return;

  try {
    const { alert, updated } = await createAlert(ctx.from.id, {
      ...pendingPayload,
      consentAccepted: true,
    });

    await ctx.reply(
      t.alertSaved(
        updated,
        alert.origin,
        alert.destination,
        formatBotShortDate(alert.departureDate, lang),
        formatBotRub(alert.targetPriceRub, lang)
      ),
      {
        parse_mode: 'HTML',
        reply_markup: buildAlertsCabinetKeyboard([alert], lang),
      }
    );
  } catch (err) {
    await ctx.reply(`⚠️ ${err.message}`);
  }
}

export async function handleStats(ctx) {
  const lang = await resolveUserLang(ctx);
  const t = getBotStrings(lang);
  try {
    const stats = await getAdminStats(ctx.from.id);
    const clicksText =
      stats.clicksByMarketplace?.length > 0
        ? stats.clicksByMarketplace
            .map((c) => `• ${t.sourceLabels[c.marketplace] || c.marketplace}: <b>${c.clicks}</b>`)
            .join('\n')
        : t.statsNoClicks;

    const routesText =
      stats.topRoutes?.length > 0
        ? `\n\n${t.statsTopRoutes}\n` +
          stats.topRoutes.map((r) => `• ${r.origin} → ${r.destination}: <b>${r.clicks}</b>`).join('\n')
        : '';

    await ctx.reply(
      `${t.statsTitle(escapeHtml(BOT_HANDLE))}\n\n` +
        `${t.statsUsers} <b>${stats.totalUsers}</b>\n` +
        `${t.statsAlerts} <b>${stats.activeAlerts ?? 0}</b>\n` +
        `${t.statsClicks}\n${clicksText}${routesText}`,
      { parse_mode: 'HTML' }
    );
  } catch (err) {
    await ctx.reply(`⛔ ${err.message}`);
  }
}

function isAdminUser(userId) {
  const admins = String(process.env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return admins.includes(String(userId || '').trim());
}

export async function handleChatIdCommand(ctx) {
  // В группах/личке проверяем, что команду вызвал администратор; в channel_post (пост канала) from отсутствует
  if (ctx.from && !isAdminUser(ctx.from.id)) {
    return ctx.reply('⛔ Команда доступна только администратору.');
  }

  // Если админ ответил /chat_id на пересланное из приватного канала сообщение в личке с ботом
  const replyMsg = ctx.message?.reply_to_message;
  const forwardedChat =
    (replyMsg?.forward_origin?.type === 'channel' ? replyMsg.forward_origin.chat : null) ||
    replyMsg?.forward_from_chat ||
    null;

  if (forwardedChat?.id) {
    const title = forwardedChat.title ? ` (${escapeHtml(forwardedChat.title)})` : '';
    const uname = forwardedChat.username ? `\nUsername: <code>@${escapeHtml(forwardedChat.username)}</code>` : '';
    return ctx.reply(
      `📌 <b>ID пересланного канала/группы</b>${title}:\n` +
        `<code>${forwardedChat.id}</code>${uname}\n\n` +
        `Добавьте это значение в <code>DIGEST_TARGETS</code> (через запятую) в <code>.env</code>.`,
      { parse_mode: 'HTML' }
    );
  }

  const chat = ctx.chat;
  if (!chat?.id) return;
  const threadId = ctx.message?.message_thread_id;
  const readyValue = threadId ? `${chat.id}:${threadId}` : String(chat.id);
  const title = chat.title ? ` (${escapeHtml(chat.title)})` : '';
  const uname = chat.username ? `\nUsername: <code>@${escapeHtml(chat.username)}</code>` : '';
  const threadLine = threadId ? `\nВетка (topic): <code>${threadId}</code>` : '';

  return ctx.reply(
    `📌 <b>ID текущего чата</b>${title}:\n` +
      `Тип: <code>${escapeHtml(chat.type)}</code>\n` +
      `Готово для <code>DIGEST_TARGETS</code>: <code>${readyValue}</code>${uname}${threadLine}\n\n` +
      `<i>Подсказка для приватного канала: перешлите любой пост канала боту в личку и ответьте на него командой /chat_id.</i>`,
    { parse_mode: 'HTML' }
  );
}

export async function handleDigestCommand(ctx, { publish = false } = {}) {
  if (!isAdminUser(ctx.from?.id)) {
    return ctx.reply('⛔ Команда доступна только администратору.');
  }

  const targets = getConfiguredDigestTargets(process.env);
  if (publish && !isDigestEnabled(process.env)) {
    return ctx.reply(
      '⏸ Публикация дайджеста остановлена флагом DIGEST_ENABLED=false в .env. Превью доступно командой /digest_preview.'
    );
  }
  if (publish && targets.length === 0) {
    return ctx.reply(
      '⚠️ Не заданы цели публикации в .env (DIGEST_TARGETS или DIGEST_CHANNEL_ID, например: @public_channel,-1001234567890,@public_group). Сначала укажите каналы/группы или используйте /digest_preview.'
    );
  }

  const maxPosts = Math.min(5, Math.max(1, Number(process.env.DIGEST_MAX_POSTS) || 4));
  const siteUrl = getPublicSiteUrl() || 'https://piligrim.io';
  const botUsername = (process.env.BOT_USERNAME || 'PilgrimTravel_bot').replace(/^@/, '');
  const targetsSummary = targets.map((t) => escapeHtml(t.label)).join(', ');

  await ctx.reply(
    publish
      ? `⏳ Собираю «Самые лучшие цены недели» (до ${maxPosts} постов) для публикации в ${targets.length} чат(а/ов): ${targetsSummary}...`
      : `⏳ Генерирую превью «Самые лучшие цены недели» (до ${maxPosts} постов)...`
  );

  const posts = await generateWeeklyDigestPosts({
    fetchCalendar: fetchRouteCalendar,
    siteUrl,
    botUsername,
    maxPosts,
  });

  if (posts.length === 0) {
    return ctx.reply('⚠️ Не удалось собрать цены из календаря — попробуйте чуть позже.');
  }

  if (!publish) {
    for (const post of posts) {
      await ctx.api.sendMessage(ctx.chat.id, post.text, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: post.keyboard,
      });
    }
    return;
  }

  const report = await publishDigestToTargets({
    api: ctx.api,
    targets,
    posts,
    delayMs: 1500,
  });

  const lines = [`📊 <b>Итоги публикации дайджеста (${posts.length} пост.)</b>:`];
  for (const ok of report.succeeded) {
    lines.push(`✅ <code>${escapeHtml(ok.target)}</code> — отправлено ${ok.sent}`);
  }
  for (const fail of report.failed) {
    lines.push(`❌ <code>${escapeHtml(fail.target)}</code> — ошибка (${escapeHtml(fail.error)})`);
  }
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleTextSearch(ctx) {
  // В группах/каналах не перехватываем обычную переписку участников
  if (ctx.chat?.type !== 'private') return;

  const rawText = ctx.message?.text?.trim();
  if (!rawText || rawText.startsWith('/')) return;

  const lang = await resolveUserLang(ctx);
  const t = getBotStrings(lang);

  // Если пользователь вводит целевую цену после нажатия «🔔 Следить за ценой»
  if (ctx.session.awaitingAlertPrice && ctx.session.origin && ctx.session.destination && ctx.session.departureDate) {
    const digits = rawText.replace(/[^\d]/g, '');
    const targetPriceRub = Number(digits);
    if (!Number.isFinite(targetPriceRub) || targetPriceRub < 500) {
      return ctx.reply(t.enterTargetPriceError, { parse_mode: 'HTML' });
    }

    ctx.session.awaitingAlertPrice = false;
    const pendingPayload = {
      origin: ctx.session.origin,
      destination: ctx.session.destination,
      departureDate: ctx.session.departureDate,
      targetPriceRub,
      source: 'interactive',
    };
    const hasConsent = await ensureUserConsent(ctx, lang, pendingPayload);
    if (!hasConsent) return;

    try {
      const { alert, updated } = await createAlert(ctx.from.id, {
        ...pendingPayload,
        consentAccepted: true,
      });

      await ctx.reply(
        t.alertSavedShort(
          updated,
          alert.origin,
          alert.destination,
          formatBotShortDate(alert.departureDate, lang),
          formatBotRub(alert.targetPriceRub, lang)
        ),
        { parse_mode: 'HTML' }
      );
      return openAlertsCabinet(ctx, { editMessage: false });
    } catch (err) {
      return ctx.reply(`⚠️ ${err.message}`);
    }
  }

  const parsed = parseFlightSearchText(rawText);
  if (!parsed || parsed.error === 'invalid_date') {
    const prefix = parsed?.error === 'invalid_date' ? t.invalidDatePrefix(escapeHtml(parsed.badToken)) : '';
    return ctx.reply(`${prefix}${t.searchHelpPrompt}`, {
      parse_mode: 'HTML',
      reply_markup: buildHomeKeyboard(undefined, lang),
    });
  }

  const [originLoc, destLoc] = await Promise.all([
    resolveLocationIata(parsed.originToken),
    resolveLocationIata(parsed.destinationToken),
  ]);

  if (!originLoc || !destLoc) {
    return ctx.reply(t.unknownCitySearch);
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

  const lang = await resolveUserLang(ctx);
  const t = getBotStrings(lang);

  if (action === 'consent:accept') {
    try {
      await acceptUserConsent(ctx.from.id, lang);
      ctx.session.consented = true;
      const pending = ctx.session.pendingAlert;
      ctx.session.pendingAlert = null;

      if (pending && pending.origin && pending.destination && pending.departureDate && pending.targetPriceRub) {
        const { alert, updated } = await createAlert(ctx.from.id, {
          origin: pending.origin,
          destination: pending.destination,
          departureDate: pending.departureDate,
          targetPriceRub: pending.targetPriceRub,
          consentAccepted: true,
        });
        const savedText =
          pending.source === 'deeplink'
            ? t.alertSavedDeepLink(
                updated,
                alert.origin,
                alert.destination,
                formatBotShortDate(alert.departureDate, lang),
                formatBotRub(alert.targetPriceRub, lang)
              )
            : t.alertSaved(
                updated,
                alert.origin,
                alert.destination,
                formatBotShortDate(alert.departureDate, lang),
                formatBotRub(alert.targetPriceRub, lang)
              );
        await safeEditMessageText(ctx, `${t.consentAccepted}\n\n${savedText}`, {
          parse_mode: 'HTML',
          reply_markup: buildAlertsCabinetKeyboard([alert], lang),
        });
      } else {
        await safeEditMessageText(ctx, `${t.consentAccepted}\n\n${getHomeText(lang)}`, {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: buildHomeKeyboard(undefined, lang),
        });
      }
      return ctx.answerCallbackQuery(t.cbConsentAccepted);
    } catch (err) {
      return ctx.answerCallbackQuery({ text: err.message, show_alert: true });
    }
  }

  if (action === 'consent:decline') {
    ctx.session.pendingAlert = null;
    await safeEditMessageText(ctx, t.consentDeclined, {
      parse_mode: 'HTML',
      reply_markup: buildHomeKeyboard(undefined, lang),
    });
    return ctx.answerCallbackQuery(t.cbConsentDeclined);
  }

  if (action === 'privacy:delete_ask') {
    await safeEditMessageText(ctx, t.deleteMePrompt, {
      parse_mode: 'HTML',
      reply_markup: buildDeleteConfirmKeyboard(lang),
    });
    return ctx.answerCallbackQuery();
  }

  if (action === 'privacy:delete_confirm') {
    try {
      const report = await deleteMyData(ctx.from.id);
      ctx.session.consented = false;
      ctx.session.pendingAlert = null;
      ctx.session.cachedAlerts = [];
      await safeEditMessageText(ctx, t.deleteMeDone(report?.alertsDeleted ?? 0), {
        parse_mode: 'HTML',
        reply_markup: buildHomeKeyboard(undefined, lang),
      });
      return ctx.answerCallbackQuery(t.cbDataDeleted);
    } catch (err) {
      return ctx.answerCallbackQuery({ text: err.message, show_alert: true });
    }
  }

  if (action === 'lang:toggle' || action.startsWith('lang:set:')) {
    const nextLang =
      action === 'lang:toggle'
        ? lang === 'en'
          ? 'ru'
          : 'en'
        : normalizeBotLang(action.split(':')[2]);

    ctx.session.lang = nextLang;
    if (ctx.from?.id && ctx.session?.consented) {
      await setUserLanguage(ctx.from.id, nextLang).catch(() => {});
    }
    const tNext = getBotStrings(nextLang);
    await safeEditMessageText(ctx, getHomeText(nextLang), {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: buildHomeKeyboard(undefined, nextLang),
    });
    return ctx.answerCallbackQuery(tNext.cbLangChanged);
  }

  if (action === 'go:home') {
    ctx.session.awaitingAlertPrice = false;
    await safeEditMessageText(ctx, getHomeText(lang), {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: buildHomeKeyboard(undefined, lang),
    });
    return ctx.answerCallbackQuery(t.cbHome);
  }

  if (action === 'alerts:cabinet') {
    await openAlertsCabinet(ctx, { editMessage: true });
    return ctx.answerCallbackQuery(t.cbCabinetUpdated);
  }

  if (action === 'alert:new_help') {
    await ctx.answerCallbackQuery();
    return ctx.reply(t.newAlertHelp, { parse_mode: 'HTML' });
  }

  if (action === 'alert:create_current') {
    if (!ctx.session.origin || !ctx.session.destination || !ctx.session.departureDate) {
      return ctx.answerCallbackQuery({ text: t.needSearchFirst, show_alert: true });
    }
    ctx.session.awaitingAlertPrice = true;
    const suggested = ctx.session.lastBestPriceRub
      ? Math.max(1000, Math.round((ctx.session.lastBestPriceRub * 0.9) / 100) * 100)
      : 15000;
    await ctx.answerCallbackQuery();
    return ctx.reply(
      t.createCurrentPrompt(
        ctx.session.origin,
        ctx.session.destination,
        formatBotShortDate(ctx.session.departureDate, lang),
        suggested
      ),
      { parse_mode: 'HTML' }
    );
  }

  if (action.startsWith('alert:del:')) {
    const alertId = Number(action.split(':')[2]);
    try {
      await deleteAlert(ctx.from.id, alertId);
      await openAlertsCabinet(ctx, { editMessage: true });
      return ctx.answerCallbackQuery(t.cbAlertDeleted);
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
      return ctx.answerCallbackQuery({ text: t.cbAlertNotFound, show_alert: true });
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
      text: t.cbSessionExpired,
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
