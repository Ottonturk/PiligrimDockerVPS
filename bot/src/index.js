import { Bot, InlineKeyboard, session } from 'grammy';
import {
  handleAlertCommand,
  handleAlertsCommand,
  handleCallback,
  handleStart,
  handleStats,
  handleTextSearch,
} from './handlers.js';
import { checkDueAlerts } from './backendClient.js';
import { formatShortRuDate } from './queryParser.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
const botHandle = `@${(process.env.BOT_USERNAME || 'PilgrimTravel_bot').replace(/^@/, '')}`;
const alertIntervalMinutes = Math.max(5, Number(process.env.ALERT_CHECK_INTERVAL_MINUTES) || 30);

async function runAlertsTick(bot) {
  try {
    const report = await checkDueAlerts(25);
    const triggered = Array.isArray(report?.triggered) ? report.triggered : [];

    for (const item of triggered) {
      const stopsText = item.maxStops === 0 ? 'прямой' : `${item.maxStops} перес.`;
      const priceText = `${Math.round(item.bestPriceRub).toLocaleString('ru-RU')} ₽`;
      const targetText = `${Math.round(item.targetPriceRub).toLocaleString('ru-RU')} ₽`;
      const kb = new InlineKeyboard()
        .url('✈ Перейти к билету', item.redirectUrl)
        .row()
        .text('🔔 Личный кабинет подписок', 'alerts:cabinet');

      await bot.api
        .sendMessage(
          item.telegramId,
          `🔥 <b>Цена снизилась по вашей подписке!</b>\n\n` +
            `✈ <b>${item.origin} → ${item.destination}</b> (${formatShortRuDate(item.departureDate)})\n` +
            `🛫 ${item.airline || 'Авиакомпания'} (${item.flightNumber || 'рейс'}) · ${stopsText}\n` +
            `💵 Найдено за <b>${priceText}</b> (ваша цель: до ${targetText})\n\n` +
            `<i>Переход ведёт на сайт партнёра без комиссии.</i>`,
          {
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            reply_markup: kb,
          }
        )
        .catch((err) => console.warn(`Alert notify failed for ${item.telegramId}:`, err.message));
    }
  } catch (err) {
    console.warn('Background alerts tick skipped:', err.message);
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
        cachedAlerts: [],
      }),
    })
  );

  bot.command('start', handleStart);
  bot.command('alerts', handleAlertsCommand);
  bot.command('alert', handleAlertCommand);
  bot.command('stats', handleStats);
  bot.on('callback_query:data', handleCallback);
  bot.on('message:text', handleTextSearch);

  bot.catch((err) => {
    console.error('Bot error:', err.error || err);
  });

  bot.api
    .setMyCommands([
      { command: 'start', description: 'Главное меню и поиск авиабилетов' },
      { command: 'alerts', description: 'Личный кабинет подписок на цены' },
      { command: 'alert', description: 'Создать подписку: /alert MOW IST 2026-07-15 15000' },
      { command: 'stats', description: 'Статистика сервиса (для админа)' },
    ])
    .catch((err) => console.warn('setMyCommands warning:', err.message));

  // Запускаем фоновую проверку подписок на снижение цены
  setInterval(() => {
    runAlertsTick(bot);
  }, alertIntervalMinutes * 60_000);

  console.log(`Starting ${botHandle} (alert check every ${alertIntervalMinutes}m)...`);
  bot.start();
}
