import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMinutesRu,
  formatShortRuDate,
  parseAlertCommandText,
  parseAlertDeepLinkPayload,
  parseDateToken,
  parseFlightSearchText,
} from '../src/queryParser.js';
import {
  buildAlertsCabinetKeyboard,
  buildConsentKeyboard,
  buildDeleteConfirmKeyboard,
  buildHomeKeyboard,
  buildLanguageKeyboard,
  buildSearchKeyboard,
} from '../src/keyboards.js';
import {
  detectTelegramLang,
  formatBotMinutes,
  formatBotOfferPrice,
  formatBotShortDate,
  getBotStrings,
  localizeMiniAppUrl,
  normalizeBotLang,
} from '../src/i18n.js';
import {
  WEEKLY_DIGEST_CATEGORIES,
  buildTelegramShareUrl,
  generateWeeklyDigestPosts,
  getConfiguredDigestTargets,
  getIsoWeekKey,
  isDigestEnabled,
  parseDigestTargets,
  publishDigestToTargets,
  shouldSendWeeklyDigestNow,
} from '../src/weeklyDigest.js';

test('parseDateToken parses YYYY-MM-DD, DD.MM.YYYY, and DD.MM cleanly', () => {
  const ref = new Date('2026-06-01T00:00:00Z');
  assert.equal(parseDateToken('2026-07-15', ref), '2026-07-15');
  assert.equal(parseDateToken('15.07.2026', ref), '2026-07-15');
  assert.equal(parseDateToken('15.07', ref), '2026-07-15');
  // Дата в прошлом в текущем году переносится на следующий год
  assert.equal(parseDateToken('10.05', ref), '2027-05-10');
  assert.equal(parseDateToken('2026-02-31', ref), null);
});

test('parseFlightSearchText supports IATA codes, Russian cities, and optional return date', () => {
  const ref = new Date('2026-06-01T00:00:00Z');

  const iataOneWay = parseFlightSearchText('MOW IST 2026-07-15', ref);
  assert.deepEqual(iataOneWay, {
    originToken: 'MOW',
    destinationToken: 'IST',
    departureDate: '2026-07-15',
    returnDate: null,
  });

  const ruRoundTrip = parseFlightSearchText('Москва — Стамбул 15.07 22.07', ref);
  assert.deepEqual(ruRoundTrip, {
    originToken: 'Москва',
    destinationToken: 'Стамбул',
    departureDate: '2026-07-15',
    returnDate: '2026-07-22',
  });

  assert.equal(parseFlightSearchText('Москва', ref), null);
  assert.deepEqual(parseFlightSearchText('MOW IST 2027-13-13', ref), {
    error: 'invalid_date',
    badToken: '2027-13-13',
  });
});

test('parseAlertCommandText parses route, date, and target RUB price', () => {
  const ref = new Date('2026-06-01T00:00:00Z');
  const parsed = parseAlertCommandText('/alert MOW IST 2026-07-15 15000', ref);
  assert.deepEqual(parsed, {
    originToken: 'MOW',
    destinationToken: 'IST',
    departureDate: '2026-07-15',
    targetPriceRub: 15000,
  });

  const ruParsed = parseAlertCommandText('/alert Москва Сочи 20.07 12000₽', ref);
  assert.deepEqual(ruParsed, {
    originToken: 'Москва',
    destinationToken: 'Сочи',
    departureDate: '2026-07-20',
    targetPriceRub: 12000,
  });

  assert.equal(parseAlertCommandText('/alert MOW IST', ref), null);
  assert.deepEqual(parseAlertCommandText('/alert MOW IST 2027-13-13 15000', ref), {
    error: 'invalid_date',
    badToken: '2027-13-13',
  });
  assert.deepEqual(parseAlertCommandText('/alert Москва Сочи 32.01 12000', ref), {
    error: 'invalid_date',
    badToken: '32.01',
  });
});

test('keyboards expose Alerts Cabinet button and adapt WebApp vs URL button by protocol', () => {
  const httpsKb = buildHomeKeyboard('https://piligrim.example.com');
  const httpsButtons = httpsKb.inline_keyboard.flat();
  assert.ok(httpsButtons.some((b) => b.web_app?.url === 'https://piligrim.example.com'));
  assert.ok(httpsButtons.some((b) => b.callback_data === 'alerts:cabinet'));

  const httpKb = buildHomeKeyboard('http://38.180.136.10');
  const httpButtons = httpKb.inline_keyboard.flat();
  assert.ok(httpButtons.some((b) => b.url === 'http://38.180.136.10'));
  assert.ok(httpButtons.some((b) => b.callback_data === 'alerts:cabinet'));

  const cabinetKb = buildAlertsCabinetKeyboard([
    { id: 7, origin: 'MOW', destination: 'IST', departureDate: '2026-07-15' },
  ]);
  const cabinetButtons = cabinetKb.inline_keyboard.flat();
  assert.ok(cabinetButtons.some((b) => b.callback_data === 'alert:search:7'));
  assert.ok(cabinetButtons.some((b) => b.callback_data === 'alert:del:7'));
  assert.equal(formatShortRuDate('2026-07-15'), '15 июл');
  assert.equal(formatMinutesRu(205), '3ч 25м');
});

test('parseAlertDeepLinkPayload parses web-to-bot alert deep links safely', () => {
  assert.deepEqual(parseAlertDeepLinkPayload('alert_MOW_IST_2027-02-15_15000'), {
    origin: 'MOW',
    destination: 'IST',
    departureDate: '2027-02-15',
    targetPriceRub: 15000,
  });
  assert.deepEqual(parseAlertDeepLinkPayload('alert_mow_tyo_20270320_42500'), {
    origin: 'MOW',
    destination: 'TYO',
    departureDate: '2027-03-20',
    targetPriceRub: 42500,
  });
  assert.equal(parseAlertDeepLinkPayload('alert_MOW_MOW_2027-02-15_15000'), null);
  assert.equal(parseAlertDeepLinkPayload('alert_MOW_IST_2027-13-40_15000'), null);
  assert.equal(parseAlertDeepLinkPayload('alert_MOW_IST_2027-02-15_100'), null);
  assert.equal(parseAlertDeepLinkPayload('random_payload'), null);
});

test('bot i18n supports RU and British English, Mini App /en links, and localized keyboards', () => {
  assert.equal(normalizeBotLang('en-GB'), 'en');
  assert.equal(normalizeBotLang('ru'), 'ru');
  assert.equal(normalizeBotLang('de'), 'ru');

  assert.equal(detectTelegramLang({ language_code: 'en' }), 'en');
  assert.equal(detectTelegramLang({ language_code: 'en-GB' }), 'en');
  assert.equal(detectTelegramLang({ language_code: 'ru' }), 'ru');
  assert.equal(detectTelegramLang({}), 'ru');

  assert.equal(localizeMiniAppUrl('https://piligrim.io', '/', 'ru'), 'https://piligrim.io');
  assert.equal(localizeMiniAppUrl('https://piligrim.io', '/', 'en'), 'https://piligrim.io/en');
  assert.equal(
    localizeMiniAppUrl('https://piligrim.io', '/search?origin=MOW&destination=IST', 'en'),
    'https://piligrim.io/en/search?origin=MOW&destination=IST'
  );

  assert.equal(formatBotShortDate('2026-07-15', 'ru'), '15 июл');
  assert.equal(formatBotShortDate('2026-07-15', 'en'), '15 Jul');
  assert.equal(formatBotMinutes(205, 'ru'), '3ч 25м');
  assert.equal(formatBotMinutes(205, 'en'), '3h 25m');
  assert.equal(formatBotOfferPrice({ priceOriginal: 250, currency: 'GBP' }, 'en'), '£250');

  const enStrings = getBotStrings('en');
  assert.ok(enStrings.homeBody.includes('authorised'));

  const enHomeKb = buildHomeKeyboard('https://piligrim.io', 'en');
  const enHomeButtons = enHomeKb.inline_keyboard.flat();
  assert.ok(enHomeButtons.some((b) => b.web_app?.url === 'https://piligrim.io/en'));
  assert.ok(enHomeButtons.some((b) => b.callback_data === 'lang:toggle'));

  const enSearchKb = buildSearchKeyboard({
    page: 1,
    totalPages: 1,
    sortBy: 'smart_score',
    directOnly: false,
    withBaggage: false,
    paymentRegion: '',
    siteUrl: 'https://piligrim.io',
    origin: 'MOW',
    destination: 'TYO',
    departureDate: '2027-03-10',
    lang: 'en',
  });
  const enSearchButtons = enSearchKb.inline_keyboard.flat();
  assert.ok(
    enSearchButtons.some(
      (b) => b.web_app?.url === 'https://piligrim.io/en/search?origin=MOW&destination=TYO&departureDate=2027-03-10&adults=1'
    )
  );
  assert.ok(
    enSearchButtons.some((b) => typeof b.url === 'string' && b.url.startsWith('https://t.me/share/url?')),
    'Search keyboard should include a Telegram Share button'
  );

  const langKb = buildLanguageKeyboard('en');
  const langButtons = langKb.inline_keyboard.flat();
  assert.ok(langButtons.some((b) => b.callback_data === 'lang:set:ru'));
  assert.ok(langButtons.some((b) => b.callback_data === 'lang:set:en' && b.text.includes('✅')));

  // 152-FZ consent & /delete_me keyboards and strings
  const consentKbRu = buildConsentKeyboard('ru');
  const consentBtns = consentKbRu.inline_keyboard.flat();
  assert.ok(consentBtns.some((b) => b.callback_data === 'consent:accept'));
  assert.ok(consentBtns.some((b) => b.callback_data === 'consent:decline'));

  const deleteKbEn = buildDeleteConfirmKeyboard('en');
  const deleteBtns = deleteKbEn.inline_keyboard.flat();
  assert.ok(deleteBtns.some((b) => b.callback_data === 'privacy:delete_confirm'));
  assert.ok(deleteBtns.some((b) => b.callback_data === 'go:home'));

  const cabinetKb = buildAlertsCabinetKeyboard([], 'ru');
  assert.ok(cabinetKb.inline_keyboard.flat().some((b) => b.callback_data === 'privacy:delete_ask'));
  assert.equal(localizeMiniAppUrl('https://piligrim.io', '/consent', 'en'), 'https://piligrim.io/en/consent');
  assert.ok(getBotStrings('ru').consentPrompt('https://piligrim.io/privacy', 'https://piligrim.io/consent').includes('152-ФЗ'));
});

test('weeklyDigest builds <= 5 category posts with Track Price and Share buttons and schedules weekly', async () => {
  assert.ok(WEEKLY_DIGEST_CATEGORIES.length <= 5);

  const mockFetchCalendar = async (origin, destination, month) => ({
    days: [
      { date: `${month}-12`, price: origin === 'MOW' ? 14500 : 19800, transfers: 0, airlineName: 'SU' },
      { date: `${month}-18`, price: 24000, transfers: 1, airlineName: 'TK' },
    ],
  });

  const posts = await generateWeeklyDigestPosts({
    fetchCalendar: mockFetchCalendar,
    siteUrl: 'https://piligrim.io',
    botUsername: '@PilgrimTravel_bot',
    maxPosts: 10, // должно жёстко ограничиться до <= 5
    refDate: new Date('2026-12-30T10:00:00Z'),
  });

  assert.ok(posts.length >= 1 && posts.length <= 5);
  assert.equal(posts.length, WEEKLY_DIGEST_CATEGORIES.length);

  for (const post of posts) {
    assert.ok(post.text.includes('piligrim.io'));
    const buttons = post.keyboard.inline_keyboard.flat();
    assert.ok(
      buttons.some((b) => b.text.includes('Следить за ценой') && b.url?.startsWith('https://t.me/PilgrimTravel_bot?start=alert_')),
      `Post ${post.categoryKey} must have Track Price deep-link button`
    );
    assert.ok(
      buttons.some((b) => b.text.includes('Поделиться') && b.url?.startsWith('https://t.me/share/url?') && b.url?.includes('utm_medium%3Ddigest_share')),
      `Post ${post.categoryKey} must have Share button with UTM tags`
    );
    assert.ok(
      buttons.some((b) => b.url?.startsWith('https://piligrim.io/flights/') && b.url?.includes('utm_source=telegram')),
      `Post ${post.categoryKey} must link to route calendar page with UTM tags`
    );
  }

  assert.ok(buildTelegramShareUrl('https://piligrim.io/flights/mow-ist', 'Дешёвые билеты').startsWith('https://t.me/share/url?'));

  // Расписание: понедельник (1), >= 08:00 UTC, один раз за ISO-неделю
  const monMorning = new Date('2027-01-04T08:05:00Z'); // Monday
  const weekKey = getIsoWeekKey(monMorning);
  assert.equal(
    shouldSendWeeklyDigestNow({ now: monMorning, targetDayOfWeek: 1, targetHourUtc: 8, lastSentWeek: '' }),
    true
  );
  assert.equal(
    shouldSendWeeklyDigestNow({ now: monMorning, targetDayOfWeek: 1, targetHourUtc: 8, lastSentWeek: weekKey }),
    false
  );
  assert.equal(
    shouldSendWeeklyDigestNow({
      now: new Date('2027-01-04T07:55:00Z'),
      targetDayOfWeek: 1,
      targetHourUtc: 8,
      lastSentWeek: '',
    }),
    false
  );
  assert.equal(
    shouldSendWeeklyDigestNow({
      now: new Date('2027-01-05T10:00:00Z'), // Tuesday
      targetDayOfWeek: 1,
      targetHourUtc: 8,
      lastSentWeek: '',
    }),
    false
  );
});

test('parseDigestTargets & publishDigestToTargets handle public/private channels, groups, topics, and partial failures', async () => {
  const targets = parseDigestTargets(
    '@piligrim_public, -1001234567890; piligrim_group, -1009876543210:42, -55512345, @PILIGRIM_PUBLIC, bad!!token'
  );
  assert.deepEqual(targets, [
    { chatId: '@piligrim_public', threadId: null, label: '@piligrim_public' },
    { chatId: '-1001234567890', threadId: null, label: '-1001234567890' },
    { chatId: '@piligrim_group', threadId: null, label: '@piligrim_group' },
    { chatId: '-1009876543210', threadId: 42, label: '-1009876543210:42' },
    { chatId: '-55512345', threadId: null, label: '-55512345' },
  ]);

  // Объединение DIGEST_TARGETS и DIGEST_CHANNEL_ID без дубликатов
  const combined = getConfiguredDigestTargets({
    DIGEST_TARGETS: '@public_chan, -100111222333',
    DIGEST_CHANNEL_ID: '@public_chan, @public_group',
  });
  assert.deepEqual(
    combined.map((t) => t.label),
    ['@public_chan', '-100111222333', '@public_group']
  );

  // Частичный сбой: если в 1 чат нет прав, остальные всё равно получают посты, а topic получает message_thread_id
  const sentCalls = [];
  const mockApi = {
    async sendMessage(chatId, text, options) {
      if (chatId === '-1001234567890') {
        throw new Error('Forbidden: bot is not an administrator of the channel chat');
      }
      sentCalls.push({ chatId, text, options });
    },
  };

  const samplePosts = [
    { categoryKey: 'deals', text: 'Post 1', keyboard: { inline_keyboard: [] } },
    { categoryKey: 'popular', text: 'Post 2', keyboard: { inline_keyboard: [] } },
  ];

  const report = await publishDigestToTargets({
    api: mockApi,
    targets: [
      { chatId: '@piligrim_public', threadId: null, label: '@piligrim_public' },
      { chatId: '-1001234567890', threadId: null, label: '-1001234567890' },
      { chatId: '-1009876543210', threadId: 42, label: '-1009876543210:42' },
    ],
    posts: samplePosts,
    delayMs: 0,
  });

  assert.equal(report.succeeded.length, 2);
  assert.equal(report.failed.length, 1);
  assert.equal(report.failed[0].target, '-1001234567890');
  assert.equal(report.totalSent, 4);
  assert.equal(sentCalls.filter((c) => c.chatId === '@piligrim_public').length, 2);
  const topicCalls = sentCalls.filter((c) => c.chatId === '-1009876543210');
  assert.equal(topicCalls.length, 2);
  assert.equal(topicCalls[0].options.message_thread_id, 42);

  // DIGEST_ENABLED kill-switch
  assert.equal(isDigestEnabled({}), true);
  assert.equal(isDigestEnabled({ DIGEST_ENABLED: 'true' }), true);
  assert.equal(isDigestEnabled({ DIGEST_ENABLED: 'false' }), false);
  assert.equal(isDigestEnabled({ DIGEST_ENABLED: 'off' }), false);
  assert.equal(isDigestEnabled({ DIGEST_ENABLED: '0' }), false);
});
