import { Bot, InlineKeyboard, session } from 'grammy';
import {
  handleAlertCommand,
  handleAlertsCommand,
  handleCallback,
  handleChatIdCommand,
  handleDeleteMeCommand,
  handleDigestCommand,
  handleLangCommand,
  handleStart,
  handleStats,
  handleTextSearch,
} from './handlers.js';
import { checkDueAlerts, fetchRouteCalendar } from './backendClient.js';
import { getPublicSiteUrl } from './keyboards.js';
import {
  generateWeeklyDigestPosts,
  getConfiguredDigestTargets,
  getIsoWeekKey,
  isDigestEnabled,
  publishDigestToTargets,
  shouldSendWeeklyDigestNow,
} from './weeklyDigest.js';
import {
  formatBotRub,
  formatBotShortDate,
  getBotStrings,
  normalizeBotLang,
} from './i18n.js';
import { logBot } from './logger.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
const botHandle = `@${(process.env.BOT_USERNAME || 'PilgrimTravel_bot').replace(/^@/, '')}`;
const alertIntervalMinutes = Math.max(5, Number(process.env.ALERT_CHECK_INTERVAL_MINUTES) || 30);

async function runAlertsTick(bot) {
  try {
    const report = await checkDueAlerts(25);
    const triggered = Array.isArray(report?.triggered) ? report.triggered : [];

    for (const item of triggered) {
      const lang = normalizeBotLang(item.language);
      const t = getBotStrings(lang);
      const stopsText = item.maxStops === 0 ? t.stopsDirectLower : t.stopsCount(item.maxStops);
      const priceText = formatBotRub(item.bestPriceRub, lang);
      const targetText = formatBotRub(item.targetPriceRub, lang);
      const kb = new InlineKeyboard()
        .url(t.buttons.goToTicket, item.redirectUrl)
        .row()
        .text(t.buttons.alertsCabinet, 'alerts:cabinet');

      await bot.api
        .sendMessage(
          item.telegramId,
          t.alertNotification({
            origin: item.origin,
            dest: item.destination,
            dateLabel: formatBotShortDate(item.departureDate, lang),
            airline: item.airline,
            flightNumber: item.flightNumber,
            stopsText,
            priceText,
            targetText,
          }),
          {
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            reply_markup: kb,
          }
        )
        .then(() => {
          logBot('info', 'bot_alert_sent', {
            lang,
            origin: item.origin,
            destination: item.destination,
            bestPriceRub: item.bestPriceRub,
          });
        })
        .catch((err) => logBot('warn', 'bot_alert_notify_failed', { error: err.message }));
    }
  } catch (err) {
    logBot('warn', 'bot_alerts_tick_skipped', { error: err.message });
  }
}

if (!token || token === 'your_token_here') {
  console.log('TELEGRAM_BOT_TOKEN is not set. Piligrim bot running in standby mode.');
  setInterval(() => {}, 60_000);
} else {
  const bot = new Bot(token);

  bot.use(
    session({
      initial: () => ({
        lang: null,
        origin: '',
        destination: '',
        departureDate: '',
        returnDate: null,
        page: 1,
        sortBy: 'smart_score',
        directOnly: false,
        withBaggage: false,
        paymentRegion: '',
        lastBestPriceRub: null,
        awaitingAlertPrice: false,
        consented: false,
        pendingAlert: null,
        cachedAlerts: [],
      }),
    })
  );

  bot.command('start', handleStart);
  bot.command('lang', handleLangCommand);
  bot.command('alerts', handleAlertsCommand);
  bot.command('alert', handleAlertCommand);
  bot.command('delete_me', handleDeleteMeCommand);
  bot.command('stats', handleStats);
  bot.command('chat_id', handleChatIdCommand);
  bot.command('digest_preview', (ctx) => handleDigestCommand(ctx, { publish: false }));
  bot.command('digest_publish', (ctx) => handleDigestCommand(ctx, { publish: true }));
  bot.on('channel_post:text', async (ctx) => {
    const text = String(ctx.channelPost?.text || '').trim();
    if (/^\/chat_id(?:@\w+)?$/i.test(text)) {
      await handleChatIdCommand(ctx);
    }
  });
  bot.on('callback_query:data', handleCallback);
  bot.on('message:text', handleTextSearch);

  bot.catch((err) => {
    logBot('error', 'bot_unhandled_error', { error: err?.error?.message || err?.message || String(err) });
  });

  // Регистрируем меню команд Telegram отдельно для EN (default) и RU
  bot.api
    .setMyCommands([
      { command: 'start', description: 'Main menu & flight search' },
      { command: 'alerts', description: 'My price drop alerts' },
      { command: 'alert', description: 'Create alert: /alert MOW IST 2026-07-15 15000' },
      { command: 'lang', description: 'Switch language (RU / EN)' },
      { command: 'delete_me', description: 'Erase my personal data' },
      { command: 'stats', description: 'Service statistics (admin)' },
    ])
    .catch((err) => console.warn('setMyCommands (default/en) warning:', err.message));

  bot.api
    .setMyCommands(
      [
        { command: 'start', description: 'Главное меню и поиск авиабилетов' },
        { command: 'alerts', description: 'Личный кабинет подписок на цены' },
        { command: 'alert', description: 'Создать подписку: /alert MOW IST 2026-07-15 15000' },
        { command: 'lang', description: 'Переключить язык (RU / EN)' },
        { command: 'delete_me', description: 'Удалить мои персональные данные (152-ФЗ)' },
        { command: 'stats', description: 'Статистика сервиса (для админа)' },
      ],
      { language_code: 'ru' }
    )
    .catch((err) => console.warn('setMyCommands (ru) warning:', err.message));

  // Запускаем фоновую проверку подписок на снижение цены
  setInterval(() => {
    runAlertsTick(bot);
  }, alertIntervalMinutes * 60_000);

  // Еженедельный автопостинг «Самые лучшие цены недели» в один или несколько Telegram-каналов и групп
  // (поддерживает DIGEST_ENABLED=true|false и DIGEST_TARGETS / DIGEST_CHANNEL_ID через запятую)
  const digestEnabled = isDigestEnabled(process.env);
  const digestTargets = getConfiguredDigestTargets(process.env);
  const digestDayOfWeek = Number(process.env.DIGEST_DAY_OF_WEEK ?? 1); // 1 = Понедельник
  const digestHourUtc = Number(process.env.DIGEST_HOUR_UTC ?? 8); // 08:00 UTC = 11:00 МСК
  const digestMaxPosts = Math.min(5, Math.max(1, Number(process.env.DIGEST_MAX_POSTS) || 4));
  let lastDigestWeek = '';

  async function runWeeklyDigestTick() {
    if (!digestEnabled || digestTargets.length === 0) return;
    const now = new Date();
    if (
      !shouldSendWeeklyDigestNow({
        now,
        targetDayOfWeek: digestDayOfWeek,
        targetHourUtc: digestHourUtc,
        lastSentWeek: lastDigestWeek,
      })
    ) {
      return;
    }

    const currentWeek = getIsoWeekKey(now);
    try {
      const posts = await generateWeeklyDigestPosts({
        fetchCalendar: fetchRouteCalendar,
        siteUrl: getPublicSiteUrl() || 'https://piligrim.io',
        botUsername: botHandle.replace(/^@/, ''),
        maxPosts: digestMaxPosts,
        refDate: now,
      });
      if (posts.length === 0) return;

      const report = await publishDigestToTargets({
        api: bot.api,
        targets: digestTargets,
        posts,
        delayMs: 2000,
      });

      if (report.succeeded.length > 0) {
        lastDigestWeek = currentWeek;
      }

      logBot(report.failed.length > 0 ? 'warn' : 'info', 'bot_weekly_digest_published', {
        week: currentWeek,
        postsCount: posts.length,
        targetsSucceeded: report.succeeded.length,
        targetsFailed: report.failed.length,
        failedTargets: report.failed.map((f) => `${f.target}: ${f.error}`),
      });
    } catch (err) {
      logBot('warn', 'bot_weekly_digest_failed', { error: err.message });
    }
  }

  if (digestEnabled && digestTargets.length > 0) {
    setInterval(() => {
      runWeeklyDigestTick();
    }, 15 * 60_000);
    console.log(
      `Weekly Telegram digest scheduled for ${digestTargets.map((t) => t.label).join(', ')} ` +
        `(UTC day=${digestDayOfWeek}, hour=${digestHourUtc}, maxPosts=${digestMaxPosts}).`
    );
  } else if (!digestEnabled) {
    console.log('Weekly Telegram digest paused (DIGEST_ENABLED=false).');
  }

  console.log(`Starting ${botHandle} (RU/EN-GB, alert check every ${alertIntervalMinutes}m)...`);
  bot.start();
}
