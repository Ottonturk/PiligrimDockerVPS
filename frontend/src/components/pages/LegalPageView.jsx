import Link from 'next/link';
import { SITE_CONFIG } from '../../lib/formatters.js';
import { buildOgImageUrl, getRuntimeSeoConfig } from '../../lib/seo.js';
import { LOCALE_META, buildLocaleAlternates, localizePath } from '../../lib/i18n/config.js';
import AnalyticsConsentControls from '../AnalyticsConsentControls.jsx';

const LEGAL_META = {
  about: {
    path: '/about',
    ru: {
      title: 'О сервисе',
      description: `Как работает независимый метапоисковик авиабилетов ${SITE_CONFIG.brandName}, откуда берутся цены и почему мы не берём комиссию.`,
    },
    en: {
      title: 'About Us',
      description: `How the independent flight metasearch engine ${SITE_CONFIG.brandName} works, where fares come from, and why we charge no commission.`,
    },
  },
  contacts: {
    path: '/contacts',
    ru: {
      title: 'Контакты',
      description: `Контакты и обратная связь сервиса поиска авиабилетов ${SITE_CONFIG.brandName}.`,
    },
    en: {
      title: 'Contact',
      description: `Contact details and enquiries for the ${SITE_CONFIG.brandName} flight search platform.`,
    },
  },
  privacy: {
    path: '/privacy',
    ru: {
      title: 'Политика обработки персональных данных (152-ФЗ)',
      description: `Политика обработки и защиты персональных данных пользователей сервиса ${SITE_CONFIG.brandName} в соответствии с 152-ФЗ (Редакция № 2).`,
    },
    en: {
      title: 'Privacy Policy',
      description: `How ${SITE_CONFIG.brandName} handles technical data and protects user privacy across the website and Telegram Mini App.`,
    },
  },
  consent: {
    path: '/consent',
    ru: {
      title: 'Согласие на обработку персональных данных (152-ФЗ)',
      description: `Отдельное согласие субъекта персональных данных на обработку технических данных и Telegram ID в сервисе ${SITE_CONFIG.brandName} по ст. 9 152-ФЗ.`,
    },
    en: {
      title: 'Personal Data Processing Consent',
      description: `Standalone user consent for processing technical identifiers and fare drop notifications on ${SITE_CONFIG.brandName}.`,
    },
  },
  analytics: {
    path: '/analytics',
    ru: {
      title: 'Сбор аналитической информации и файлы cookie',
      description: `Информация о файлах cookie, локальном хранилище браузера и веб-аналитике Яндекс Метрики на сайте ${SITE_CONFIG.brandName} в соответствии с законодательством РФ (152-ФЗ).`,
    },
    en: {
      title: 'Analytics & Cookie Policy',
      description: `Details of browser storage, cookies, and optional Yandex Metrika analytics used on ${SITE_CONFIG.brandName}, plus controls to manage your consent.`,
    },
  },
  terms: {
    path: '/terms',
    ru: {
      title: 'Пользовательское соглашение',
      description: `Условия использования метапоисковика авиабилетов ${SITE_CONFIG.brandName} и правила ранжирования выдачи.`,
    },
    en: {
      title: 'Terms of Use',
      description: `Terms and conditions for using the ${SITE_CONFIG.brandName} flight comparison platform.`,
    },
  },
};

export function buildLegalMetadata(pageKey, locale = 'ru') {
  const seo = getRuntimeSeoConfig();
  const entry = LEGAL_META[pageKey];
  const loc = locale === 'en' ? 'en' : 'ru';
  const copy = entry[loc];
  const meta = LOCALE_META[loc];
  const alternates = buildLocaleAlternates(entry.path, loc, seo.siteUrl);
  const ogImage = buildOgImageUrl({ siteUrl: seo.siteUrl, locale: loc, type: 'home' });

  return {
    title: copy.title,
    description: copy.description,
    alternates,
    openGraph: {
      title: copy.title,
      description: copy.description,
      url: alternates.canonical,
      locale: meta.ogLocale,
      type: 'website',
      images: [{ url: ogImage, width: 1200, height: 630, alt: copy.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: copy.title,
      description: copy.description,
      images: [ogImage],
    },
  };
}

export default function LegalPageView({ pageKey, locale = 'ru' }) {
  const isEn = locale === 'en';
  const seo = getRuntimeSeoConfig();

  if (pageKey === 'about') {
    return (
      <section className="section">
        <div className="container">
          <div className="card prose">
            {isEn ? (
              <>
                <h1>About {SITE_CONFIG.brandName}</h1>
                <p>
                  <strong>{SITE_CONFIG.brandName}</strong> is an independent flight metasearch
                  engine. We bring together fares from authorised travel agencies, aggregators, and
                  airlines so you can compare flights by price, total journey time, baggage
                  allowance, and accepted payment cards in one place.
                </p>

                <h2>Transparency &amp; Affiliate Disclosure</h2>
                <ul>
                  <li>
                    We <strong>do not sell airline tickets directly</strong> and never collect card
                    payments on our website.
                  </li>
                  <li>
                    We <strong>never add mark-ups or booking fees</strong> to ticket prices.
                  </li>
                  <li>
                    You are redirected to book only when you explicitly click a flight offer. You
                    complete your reservation and payment directly on the website of an authorised
                    partner (such as Aviasales, an online travel agency, or an airline).
                  </li>
                  <li>
                    When a booking is completed, the partner may pay us a referral commission — this
                    does not increase the fare you pay and enables us to operate the service free of
                    charge.
                  </li>
                </ul>

                <h2>Why calendar fares and live search results may differ</h2>
                <p>
                  The low-fare calendar on our destination pages is powered by cached fare data from
                  the past 48 hours so you can immediately spot cheaper days across the month. Live
                  search and the partner checkout page verify real-time seat availability, as
                  airlines frequently update fare buckets.
                </p>

                <p style={{ marginTop: '20px' }}>
                  <Link href={localizePath('/', 'en')} className="btn btn--primary">
                    Start searching for flights
                  </Link>
                </p>
              </>
            ) : (
              <>
                <h1>О сервисе {SITE_CONFIG.brandName}</h1>
                <p>
                  <strong>{SITE_CONFIG.brandName}</strong> — независимый метапоисковик авиабилетов.
                  Мы собираем и сравниваем предложения партнёрских авиакасс, метапоисковиков и
                  авиакомпаний, чтобы вы могли быстро выбрать удобный рейс по цене, времени в пути,
                  наличию багажа и доступному способу оплаты.
                </p>

                <h2>Прозрачность и партнёрская модель (Affiliate Disclosure)</h2>
                <ul>
                  <li>
                    Мы <strong>не продаём авиабилеты напрямую</strong> и не принимаем оплату на своём
                    сайте.
                  </li>
                  <li>
                    Мы <strong>не добавляем наценку или сервисную комиссию</strong> к стоимости
                    билета.
                  </li>
                  <li>
                    Переход к бронированию происходит только по вашему явному нажатию на кнопку
                    выбранного билета. Вы оформляете и оплачиваете заказ непосредственно на сайте
                    официального партнёра (например, Aviasales, онлайн-агентства или авиакомпании).
                  </li>
                  <li>
                    За состоявшееся бронирование партнёр может выплатить нам агентское
                    вознаграждение — это не увеличивает цену билета для пользователя и позволяет
                    развивать сервис бесплатно.
                  </li>
                </ul>

                <h2>Почему данные в календаре и при поиске могут отличаться</h2>
                <p>
                  Календарь низких цен на страницах направлений строится на кэшированной статистике
                  цен за последние 48 часов, чтобы вы могли мгновенно оценить динамику по дням
                  месяца. Живой поиск и финальная страница партнёра проверяют наличие мест в
                  реальном времени — авиакомпании регулярно обновляют квоты тарифов.
                </p>

                <p style={{ marginTop: '20px' }}>
                  <Link href="/" className="btn btn--primary">
                    Перейти к поиску авиабилетов
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (pageKey === 'contacts') {
    const operatorTitleRu = seo.operatorName
      ? `${seo.operatorName} (${seo.operatorStatus})`
      : `${seo.brandName} (${seo.operatorStatus})`;
    const operatorTitleEn = seo.operatorName
      ? `${seo.operatorName} (${seo.operatorStatusEn})`
      : `${seo.brandName} (${seo.operatorStatusEn})`;

    return (
      <section className="section">
        <div className="container">
          <div className="card prose">
            {isEn ? (
              <>
                <h1>Contact &amp; Enquiries</h1>
                <p>
                  If you spot an issue with flight search, notice an inaccuracy on a destination
                  guide, or wish to discuss a partnership or data protection request, please get in
                  touch.
                </p>

                <h2>Service Operator &amp; Data Controller</h2>
                <ul>
                  <li>
                    <strong>Operator:</strong> {operatorTitleEn}
                  </li>
                  {seo.operatorInn && (
                    <li>
                      <strong>Tax ID (INN):</strong> {seo.operatorInn}
                    </li>
                  )}
                  <li>
                    <strong>General &amp; Privacy Email:</strong>{' '}
                    <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a>
                  </li>
                  <li>
                    <strong>Response time:</strong> typically within 1–2 working days (for formal
                    personal data requests — within 10 working days as required by law).
                  </li>
                </ul>

                <h2>Legal &amp; Privacy Documents</h2>
                <ul>
                  <li>
                    <Link href={localizePath('/privacy', 'en')}>Privacy Policy</Link>
                  </li>
                  <li>
                    <Link href={localizePath('/consent', 'en')}>Personal Data Processing Consent</Link>
                  </li>
                  <li>
                    <Link href={localizePath('/analytics', 'en')}>Analytics &amp; Cookie Policy</Link>
                  </li>
                  <li>
                    <Link href={localizePath('/terms', 'en')}>Terms of Use</Link>
                  </li>
                </ul>

                <h2>Enquiries about existing bookings</h2>
                <p>
                  Please note that <strong>{SITE_CONFIG.brandName}</strong> does not issue tickets
                  or store booking records. For flight changes, refunds, additional baggage, or
                  schedule updates, please contact the customer support team of the airline or
                  travel agency where you completed your purchase (their details appear on your
                  e-ticket receipt).
                </p>
              </>
            ) : (
              <>
                <h1>Контакты и сведения о владельце сервиса</h1>
                <p>
                  Если вы заметили ошибку в работе поиска, неточность на странице направления, хотите
                  связаться по вопросам партнёрства или направить юридически значимое обращение /
                  запрос субъекта персональных данных (ст. 10 149-ФЗ, ст. 14 и 21 152-ФЗ) — напишите
                  нам.
                </p>

                <h2>Владелец сайта и оператор персональных данных</h2>
                <ul>
                  <li>
                    <strong>Оператор:</strong> {operatorTitleRu}
                  </li>
                  {seo.operatorInn && (
                    <li>
                      <strong>ИНН:</strong> {seo.operatorInn}
                    </li>
                  )}
                  <li>
                    <strong>Электронная почта для обращений и запросов по 152-ФЗ:</strong>{' '}
                    <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a>
                  </li>
                  <li>
                    <strong>Срок ответа:</strong> обычно 1–2 рабочих дня; по официальным запросам
                    субъектов ПД — не позднее 10 рабочих дней в соответствии со ст. 14 и ст. 20
                    152-ФЗ.
                  </li>
                </ul>

                <h2>Правовые документы сервиса</h2>
                <ul>
                  <li>
                    <Link href="/privacy">Политика обработки персональных данных (152-ФЗ)</Link>
                  </li>
                  <li>
                    <Link href="/consent">Согласие на обработку персональных данных (ст. 9 152-ФЗ)</Link>
                  </li>
                  <li>
                    <Link href="/analytics">Сбор аналитической информации и файлы cookie</Link>
                  </li>
                  <li>
                    <Link href="/terms">Пользовательское соглашение и правила ранжирования</Link>
                  </li>
                </ul>

                <h2>Вопросы по купленным билетам</h2>
                <p>
                  Пожалуйста, обратите внимание: <strong>{SITE_CONFIG.brandName}</strong> не
                  оформляет и не хранит бронирования. По вопросам обмена, возврата, добавления багажа
                  или переноса рейса обращайтесь напрямую в службу поддержки агентства или
                  авиакомпании, на сайте которых вы оплачивали билет (контакты указаны в вашей
                  маршрутной квитанции).
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (pageKey === 'analytics') {
    return (
      <section className="section">
        <div className="container">
          <div className="card prose">
            {isEn ? (
              <>
                <h1>Analytics &amp; Cookie Policy</h1>
                <p>
                  This page explains how <strong>{SITE_CONFIG.brandName}</strong> uses browser
                  storage and optional web analytics, and lets you change your consent preference at
                  any time.
                </p>

                <h2>Manage your preference</h2>
                <AnalyticsConsentControls locale="en" />

                <h2>1. Essential browser storage (always active)</h2>
                <p>
                  We use your browser’s <code>localStorage</code> solely to remember settings that
                  you explicitly choose — these stay on your device and are not shared with third
                  parties:
                </p>
                <ul>
                  <li>
                    <code>piligrim_recent_searches_v1</code> — up to 6 recent route searches so you
                    can rerun them in one click (can be cleared directly on the home page).
                  </li>
                  <li>
                    <code>piligrim_currency_v1</code> — your chosen display currency (RUB by
                    default, or USD / EUR / GBP).
                  </li>
                  <li>
                    <code>piligrim_analytics_consent_v1</code> — your analytics consent choice.
                  </li>
                </ul>

                <h2>2. Optional web analytics (Yandex Metrika)</h2>
                <p>
                  Only after you click <strong>“Accept analytics”</strong>, we load{' '}
                  <strong>Yandex Metrika</strong> (provided by YANDEX LLC, Russian Federation
                  {seo.yandexMetrikaId ? `, counter ID ${seo.yandexMetrikaId}` : ''}). It uses
                  analytical cookies (such as <code>_ym_uid</code>, <code>_ym_d</code>,{' '}
                  <code>_ym_isad</code>) to measure page performance, popular destinations, search
                  completions, and outbound partner link reliability.
                </p>
                <ul>
                  <li>
                    <strong>Session replay (Webvisor):</strong>{' '}
                    {seo.yandexMetrikaWebvisor ? 'enabled' : 'disabled by default for speed and privacy'}.
                  </li>
                  <li>
                    <strong>No advertising resale:</strong> we do not sell user profiles or pass
                    passport/payment data to analytics services.
                  </li>
                </ul>

                <h2>3. How to opt out</h2>
                <p>
                  You can switch to <strong>“Essential only”</strong> above at any time — this
                  immediately disables Yandex Metrika on our site. You can also install the official{' '}
                  <a
                    href="https://yandex.ru/support/metrica/general/opt-out.html"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Yandex Metrika opt-out browser add-on
                  </a>{' '}
                  or clear cookies in your browser settings. See also our{' '}
                  <Link href={localizePath('/privacy', 'en')}>Privacy Policy</Link>.
                </p>
              </>
            ) : (
              <>
                <h1>Сбор аналитической информации и файлы cookie</h1>
                <p>
                  Настоящее уведомление подготовлено в соответствии с требованиями Федерального
                  закона от 27.07.2006 № 152-ФЗ «О персональных данных» (ст. 6, ст. 9, ст. 18.1) и
                  разъясняет, какие файлы cookie, механизмы локального хранилища и средства
                  веб-аналитики используются на сайте <strong>{SITE_CONFIG.brandName}</strong>.
                </p>

                <h2>Управление вашим согласием</h2>
                <AnalyticsConsentControls locale="ru" />

                <h2>1. Необходимое техническое хранилище браузера</h2>
                <p>
                  Для корректной работы интерфейса без регистрации используются записи{' '}
                  <code>localStorage</code> в вашем браузере (хранятся локально на вашем устройстве
                  и не передаются сторонним рекламным сетям):
                </p>
                <ul>
                  <li>
                    <code>piligrim_recent_searches_v1</code> — последние 6 поисковых маршрутов для
                    быстрого повтора поиска (удаляются в один клик на главной странице).
                  </li>
                  <li>
                    <code>piligrim_currency_v1</code> — выбранная валюта отображения цен (по
                    умолчанию RUB; при выборе — USD / EUR / GBP).
                  </li>
                  <li>
                    <code>piligrim_analytics_consent_v1</code> — сохранённый выбор пользователя по
                    использованию аналитических cookie.
                  </li>
                </ul>

                <h2>2. Сервис веб-аналитики «Яндекс Метрика»</h2>
                <p>
                  Только при наличии вашего согласия (кнопка «Принять») на сайте подключается
                  метрическая программа <strong>Яндекс Метрика</strong> (оператор — ООО «ЯНДЕКС»,
                  119021, г. Москва, ул. Льва Толстого, д. 16; серверы расположены на территории
                  Российской Федерации
                  {seo.yandexMetrikaId ? `; идентификатор счётчика: ${seo.yandexMetrikaId}` : ''}).
                </p>
                <ul>
                  <li>
                    <strong>Состав технических данных:</strong> обезличенные идентификаторы файлов
                    cookie (<code>_ym_uid</code>, <code>_ym_d</code>, <code>_ym_isad</code> и др.),
                    IP-адрес, сведения о типе браузера и устройства, просмотренные страницы,
                    обезличенные события поиска и кликов по предложениям партнёров.
                  </li>
                  <li>
                    <strong>Цели сбора:</strong> контроль скорости загрузки страниц, диагностика
                    ошибок поиска, оценка востребованности направлений и сверка корректности
                    партнёрских переходов.
                  </li>
                  <li>
                    <strong>Вебвизор (запись экранов):</strong>{' '}
                    {seo.yandexMetrikaWebvisor
                      ? 'включён'
                      : 'отключён по умолчанию ради скорости работы и минимизации собираемых данных'}
                    .
                  </li>
                  <li>
                    <strong>Срок хранения:</strong> в соответствии с настройками и условиями
                    использования сервиса Яндекс Метрика (до 13 месяцев либо до удаления файлов
                    cookie пользователем).
                  </li>
                </ul>

                <h2>3. Как отказаться от сбора аналитики или отозвать согласие</h2>
                <ul>
                  <li>
                    Нажмите <strong>«Только необходимые»</strong> в блоке выше или через кнопку
                    «Настройки cookie» в нижней части любой страницы сайта — отправка данных в
                    Яндекс Метрику прекратится немедленно.
                  </li>
                  <li>
                    Вы также можете установить официальный{' '}
                    <a
                      href="https://yandex.ru/support/metrica/general/opt-out.html"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      блокировщик Яндекс Метрики для браузера
                    </a>{' '}
                    либо отключить файлы cookie в настройках вашего браузера.
                  </li>
                  <li>
                    По любым вопросам, связанным с обработкой данных и отзывом согласия, обращайтесь
                    на <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>
                    . Полные условия приведены в{' '}
                    <Link href="/privacy">Политике обработки персональных данных (152-ФЗ)</Link>.
                  </li>
                </ul>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (pageKey === 'consent') {
    const operatorTitleRu = seo.operatorName
      ? `${seo.operatorName} (${seo.operatorStatus}${seo.operatorInn ? `, ИНН ${seo.operatorInn}` : ''})`
      : `владельцу сервиса ${SITE_CONFIG.brandName} (${seo.operatorStatus}${seo.operatorInn ? `, ИНН ${seo.operatorInn}` : ''})`;
    const operatorTitleEn = seo.operatorName
      ? `${seo.operatorName} (${seo.operatorStatusEn}${seo.operatorInn ? `, INN ${seo.operatorInn}` : ''})`
      : `the operator of ${SITE_CONFIG.brandName} (${seo.operatorStatusEn})`;

    return (
      <section className="section">
        <div className="container">
          <div className="card prose">
            {isEn ? (
              <>
                <h1>Personal Data Processing Consent</h1>
                <p>
                  <em>Version 2026-12-v2 · Standalone consent document</em>
                </p>
                <p>
                  By ticking the consent checkbox in the Telegram Mini App, tapping “I consent” in{' '}
                  <strong>@{seo.botUsername}</strong>, or clicking “Accept analytics” in the cookie
                  banner on <strong>{SITE_CONFIG.brandName}</strong>, you freely and explicitly give
                  your informed consent to {operatorTitleEn} (contact:{' '}
                  <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a>) to process the
                  following technical data strictly for the purposes listed below:
                </p>

                <h2>1. Categories of data covered by this consent</h2>
                <ul>
                  <li>
                    <strong>For fare drop alerts (Telegram bot / Mini App):</strong> your numeric
                    technical <code>Telegram ID</code>, preferred interface language (RU/EN), and
                    your chosen tracked flight routes, dates, and target prices. We{' '}
                    <strong>do not</strong> store your Telegram username, phone number, full name,
                    passport, or bank card details.
                  </li>
                  <li>
                    <strong>For optional web analytics (only if accepted separately):</strong>{' '}
                    analytical cookies (<code>_ym_uid</code>, <code>_ym_d</code>, etc.) and
                    pseudonymised visit telemetry processed via Yandex Metrika — see{' '}
                    <Link href={localizePath('/analytics', 'en')}>Analytics &amp; Cookie Policy</Link>.
                  </li>
                </ul>

                <h2>2. Processing operations &amp; data localisation</h2>
                <p>
                  Processing is performed using automated means (collection, recording, storage,
                  updating, retrieval, use, depersonalisation, deletion, and destruction). Personal
                  data of users in the Russian Federation are stored exclusively in a dedicated
                  PostgreSQL database located in Moscow, Russian Federation.
                </p>

                <h2>3. Retention &amp; right to withdraw consent</h2>
                <p>
                  This consent remains valid until you withdraw it or until the processing purpose
                  is fulfilled (expired flight alerts are automatically purged 7 days after the
                  departure date). You may withdraw your consent and permanently erase all your
                  personal data at any time:
                </p>
                <ul>
                  <li>
                    Instantly via the <code>/delete_me</code> command in{' '}
                    <strong>@{seo.botUsername}</strong> or the “Erase my profile &amp; all data”
                    button in <Link href={localizePath('/alerts', 'en')}>My Price Alerts</Link>;
                  </li>
                  <li>
                    For analytics cookies — at any time on the{' '}
                    <Link href={localizePath('/analytics', 'en')}>Analytics &amp; Cookie Policy</Link>{' '}
                    page;
                  </li>
                  <li>
                    By emailing{' '}
                    <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a>.
                  </li>
                </ul>

                <p>
                  Full details of our data protection practices are published in our{' '}
                  <Link href={localizePath('/privacy', 'en')}>Privacy Policy</Link>.
                </p>
              </>
            ) : (
              <>
                <h1>Согласие на обработку персональных данных</h1>
                <p>
                  <em>Редакция 2026-12-v2 от 29.12.2026 · Отдельный документ в соответствии со ст. 9 152-ФЗ</em>
                </p>
                <p>
                  Проставляя отметку согласия в Telegram Mini App, нажимая кнопку «Принимаю согласие
                  (152-ФЗ)» в Telegram-боте <strong>@{seo.botUsername}</strong> либо кнопку «Принять»
                  в баннере файлов cookie на сайте <strong>{SITE_CONFIG.brandName}</strong>, я
                  свободно, своей волей и в своём интересе даю конкретное, предметное,
                  информированное, сознательное и однозначное согласие {operatorTitleRu} (электронная
                  почта: <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a>; далее —
                  «Оператор») на обработку моих данных на следующих условиях:
                </p>

                <h2>1. Перечень обрабатываемых данных</h2>
                <ul>
                  <li>
                    <strong>При использовании подписок на цены (Telegram-бот / Mini App):</strong>{' '}
                    числовой технический идентификатор <code>Telegram ID</code>, выбранный язык
                    интерфейса (RU/EN), параметры отслеживаемых маршрутов (город вылета, город
                    прилёта, дата вылета, целевая цена) и счётчик суточных запросов для защиты от
                    перегрузки. Имя пользователя Telegram (<code>username</code>), ФИО, номер
                    телефона, паспортные и платёжные данные <strong>не собираются и не хранятся</strong>.
                  </li>
                  <li>
                    <strong>При отдельном согласии на веб-аналитику на сайте:</strong> технические
                    файлы cookie (<code>_ym_uid</code>, <code>_ym_d</code> и др.), IP-адрес, сведения
                    о браузере и обезличенные события поиска, передаваемые в сервис «Яндекс Метрика»
                    (ООО «ЯНДЕКС», серверы в РФ) — подробнее на странице{' '}
                    <Link href="/analytics">Сбор аналитической информации и файлы cookie</Link>.
                  </li>
                </ul>

                <h2>2. Цели и способы обработки</h2>
                <ul>
                  <li>
                    <strong>Цели:</strong> сохранение и синхронизация подписок пользователя на
                    снижение цен на авиабилеты, отправка уведомлений в Telegram при снижении цены,
                    защита API от злоупотреблений и (при отдельном согласии на cookie) улучшение
                    качества работы сайта.
                  </li>
                  <li>
                    <strong>Действия с данными (автоматизированная обработка):</strong> сбор,
                    запись, систематизация, накопление, хранение, уточнение (обновление, изменение),
                    извлечение, использование, обезличивание, блокирование, удаление и уничтожение.
                  </li>
                  <li>
                    <strong>Локализация хранения (ч. 5 ст. 18 152-ФЗ):</strong> базы данных
                    российских пользователей физически размещены на территории Российской Федерации
                    (ЦОД г. Москва).
                  </li>
                </ul>

                <h2>3. Срок действия согласия и порядок его отзыва</h2>
                <p>
                  Согласие действует до момента достижения целей обработки либо до его отзыва
                  субъектом персональных данных (истёкшие подписки автоматически удаляются через 7
                  дней после даты вылета, суточные счётчики запросов — через 30 дней).
                </p>
                <p>Отозвать согласие и полностью уничтожить свои данные можно в любой момент:</p>
                <ul>
                  <li>
                    <strong>Мгновенно самостоятельно:</strong> командой <code>/delete_me</code> в
                    боте <strong>@{seo.botUsername}</strong> или кнопкой «Удалить профиль и все
                    данные» в разделе <Link href="/alerts">Мои подписки</Link> в Mini App;
                  </li>
                  <li>
                    <strong>По веб-аналитике:</strong> нажатием «Только необходимые» на странице{' '}
                    <Link href="/analytics">Сбор аналитики и cookie</Link>;
                  </li>
                  <li>
                    <strong>По электронной почте:</strong> направив обращение на{' '}
                    <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a> (данные будут
                    уничтожены в сроки, установленные ст. 21 152-ФЗ).
                  </li>
                </ul>

                <p>
                  Полный порядок обработки и защиты данных изложен в{' '}
                  <Link href="/privacy">Политике обработки персональных данных (152-ФЗ)</Link>.
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (pageKey === 'privacy') {
    const operatorTitleRu = seo.operatorName
      ? `${seo.operatorName} (${seo.operatorStatus}${seo.operatorInn ? `, ИНН ${seo.operatorInn}` : ''})`
      : `${SITE_CONFIG.brandName} (${seo.operatorStatus}${seo.operatorInn ? `, ИНН ${seo.operatorInn}` : ''})`;
    const operatorTitleEn = seo.operatorName
      ? `${seo.operatorName} (${seo.operatorStatusEn}${seo.operatorInn ? `, INN ${seo.operatorInn}` : ''})`
      : `${SITE_CONFIG.brandName} (${seo.operatorStatusEn})`;

    return (
      <section className="section">
        <div className="container">
          <div className="card prose">
            {isEn ? (
              <>
                <h1>Privacy Policy</h1>
                <p>
                  <em>Edition #2 · Updated 29 December 2026</em>
                </p>
                <p>
                  This Privacy Policy explains what technical data{' '}
                  <strong>{SITE_CONFIG.brandName}</strong> processes across our website, Telegram
                  bot (<strong>@{seo.botUsername}</strong>), and Telegram Mini App, how those data
                  are protected, and how you can exercise your privacy rights.
                </p>

                <h2>1. Data Controller</h2>
                <ul>
                  <li>
                    <strong>Operator:</strong> {operatorTitleEn}
                  </li>
                  <li>
                    <strong>Privacy enquiries:</strong>{' '}
                    <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a>
                  </li>
                </ul>

                <h2>2. Information we never collect</h2>
                <p>
                  Because we do not sell tickets directly and require no web registration, we{' '}
                  <strong>never collect or store</strong> your full name, Telegram username, phone
                  number, passport details, bank card numbers, or payment credentials. All booking
                  and payment information is entered strictly on the website of your chosen partner.
                </p>

                <h2>3. Summary of technical data we process</h2>
                <div className="legal-table-wrap">
                  <table className="legal-table">
                    <thead>
                      <tr>
                        <th>Purpose</th>
                        <th>Data processed</th>
                        <th>Legal basis</th>
                        <th>Retention &amp; deletion</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Flight search &amp; anti-abuse protection</td>
                        <td>Route query parameters, SHA-256 hash of IP address (Redis only)</td>
                        <td>Service delivery &amp; legitimate interest</td>
                        <td>Automatic expiry in 60s–24h</td>
                      </tr>
                      <tr>
                        <td>Price drop alerts (Telegram bot / Mini App)</td>
                        <td>Numeric Telegram ID, interface language, tracked route/date/target price</td>
                        <td>Explicit standalone consent (<Link href={localizePath('/consent', 'en')}>Consent</Link>)</td>
                        <td>Auto-deleted 7 days after departure date, or immediately via <code>/delete_me</code></td>
                      </tr>
                      <tr>
                        <td>Partner clickout reliability</td>
                        <td>Aggregated route, partner name, currency, timestamp</td>
                        <td>Service reliability</td>
                        <td>Depersonalised on user erasure</td>
                      </tr>
                      <tr>
                        <td>Optional web analytics (Yandex Metrika)</td>
                        <td>Analytical cookies, device/browser metrics, search/click events</td>
                        <td>Explicit opt-in consent via cookie banner</td>
                        <td>Up to 13 months or until opt-out on <Link href={localizePath('/analytics', 'en')}>Analytics</Link></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <h2>4. Data localisation &amp; security</h2>
                <p>
                  Personal data of Russian residents are stored strictly in a dedicated PostgreSQL
                  database in Moscow (Russian Federation), isolated from non-RU records and
                  accessed over an encrypted WireGuard VPN tunnel. All external connections use TLS,
                  structured logs automatically redact personal identifiers and secrets and rotate
                  after 14 days, and Mini App requests are verified using Telegram HMAC-SHA256
                  signatures.
                </p>

                <h2>5. Partner websites</h2>
                <p>
                  When you click “Proceed to booking”, you leave {SITE_CONFIG.brandName} and visit
                  an external partner website governed by its own privacy policy and cookie
                  preferences.
                </p>

                <h2>6. Your rights &amp; instant data erasure</h2>
                <ul>
                  <li>
                    <strong>Instant self-service erasure:</strong> send <code>/delete_me</code> in{' '}
                    <strong>@{seo.botUsername}</strong> or tap “Erase my profile &amp; all data” in{' '}
                    <Link href={localizePath('/alerts', 'en')}>My Price Alerts</Link>.
                  </li>
                  <li>
                    <strong>Analytics opt-out:</strong> switch to “Essential only” at any time on{' '}
                    <Link href={localizePath('/analytics', 'en')}>Analytics &amp; Cookie Policy</Link>.
                  </li>
                  <li>
                    <strong>Formal requests:</strong> email{' '}
                    <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a> (handled within 10
                    working days).
                  </li>
                </ul>
              </>
            ) : (
              <>
                <h1>Политика обработки персональных данных (152-ФЗ)</h1>
                <p>
                  <em>Редакция № 2 от 29.12.2026</em>
                </p>
                <p>
                  Настоящая Политика разработана в соответствии с требованиями Федерального закона
                  от 27.07.2006 № 152-ФЗ «О персональных данных» (в т.ч. ст. 5, 6, 9, 14, 18, 18.1,
                  19, 20, 21) и определяет порядок обработки и меры по обеспечению безопасности
                  данных пользователей веб-сайта <strong>{SITE_CONFIG.brandName}</strong>,
                  Telegram-бота <strong>@{seo.botUsername}</strong> и Telegram Mini App.
                </p>

                <h2>1. Сведения об операторе персональных данных</h2>
                <ul>
                  <li>
                    <strong>Оператор ПД:</strong> {operatorTitleRu}
                  </li>
                  <li>
                    <strong>Контактный e-mail для обращений субъектов ПД:</strong>{' '}
                    <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a>
                  </li>
                  <li>
                    <strong>Официальный сайт:</strong> {seo.siteUrl}
                  </li>
                </ul>

                <h2>2. Какие данные Оператор НЕ собирает</h2>
                <p>
                  Мы не продаём билеты напрямую и не требуем регистрации на сайте, поэтому{' '}
                  <strong>не собираем и не храним</strong> ваши ФИО, паспортные данные, номера
                  телефонов, адреса проживания, имена пользователей Telegram (<code>username</code>),
                  номера банковских карт, CVC-коды или платёжные реквизиты. Ввод персональных и
                  платёжных данных для покупки билета происходит исключительно на стороне выбранного
                  вами официального партнёра (авиакомпании или агентства).
                </p>

                <h2>3. Цели, категории, основания и сроки обработки данных (ст. 18.1 152-ФЗ)</h2>
                <div className="legal-table-wrap">
                  <table className="legal-table">
                    <thead>
                      <tr>
                        <th>Цель обработки</th>
                        <th>Категории субъектов и состав данных</th>
                        <th>Правовое основание</th>
                        <th>Срок хранения и порядок уничтожения</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Поиск авиабилетов и защита API от перегрузки</td>
                        <td>Посетители сайта: параметры маршрута/дат, обезличенный SHA-256 хэш IP-адреса в Redis</td>
                        <td>Исполнение запроса пользователя (п. 5 ч. 1 ст. 6 152-ФЗ)</td>
                        <td>Автоматическое удаление по истечении TTL (60 сек – 24 часа)</td>
                      </tr>
                      <tr>
                        <td>Подписки на снижение цен и уведомления в Telegram</td>
                        <td>Пользователи бота и Mini App: числовой <code>Telegram ID</code>, язык интерфейса (RU/EN), маршруты/даты/порог цены, суточный счётчик запросов</td>
                        <td>Отдельное явное согласие субъекта ПД (ст. 9 152-ФЗ; <Link href="/consent">текст согласия</Link>)</td>
                        <td>Автоудаление истёкших подписок через 7 дней после даты вылета, счётчиков — через 30 дней; либо мгновенно по <code>/delete_me</code></td>
                      </tr>
                      <tr>
                        <td>Контроль работоспособности партнёрских переходов</td>
                        <td>Обезличенные сведения о клике (маршрут, партнёр, валюта, время)</td>
                        <td>Обеспечение качества сервиса</td>
                        <td>При удалении профиля связь с <code>Telegram ID</code> безвозвратно обнуляется</td>
                      </tr>
                      <tr>
                        <td>Веб-аналитика посещаемости (Яндекс Метрика)</td>
                        <td>Посетители сайта (при отдельном согласии): cookie <code>_ym_*</code>, IP-адрес, тип браузера, события поиска</td>
                        <td>Явное согласие через cookie-баннер (ст. 9 152-ФЗ; <Link href="/analytics">подробнее</Link>)</td>
                        <td>До 13 месяцев либо немедленное отключение при отзыве согласия на <Link href="/analytics">/analytics</Link></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <h2>4. Локализация баз данных и меры защиты (ч. 5 ст. 18 и ст. 19 152-ФЗ)</h2>
                <ul>
                  <li>
                    <strong>Локализация БД в РФ:</strong> запись, хранение и актуализация данных
                    пользователей из Российской Федерации выполняются в выделенной базе данных
                    PostgreSQL, физически размещённой в дата-центре в <strong>г. Москва (РФ)</strong>.
                    При временной недоступности российского узла действует строгий режим
                    локализации — запись данных пользователей РФ в зарубежные базы технически
                    заблокирована.
                  </li>
                  <li>
                    <strong>Ограничение доступа и шифрование:</strong> весь внешний трафик защищён
                    TLS (HTTPS), доступ к российской БД закрыт из публичного интернета и работает
                    только по шифрованному туннелю WireGuard, запросы Mini App проверяются
                    криптографической подписью <code>HMAC-SHA256</code>.
                  </li>
                  <li>
                    <strong>Чистые технические логи:</strong> клиентские IP-адреса, токены и
                    персональные идентификаторы исключаются из журналов приложения; технические логи
                    хранятся в Москве и автоматически удаляются через 14 дней.
                  </li>
                  <li>
                    <strong>Переход к партнёрам и мессенджер Telegram:</strong> при клике «Перейти к
                    покупке» пользователь самостоятельно переходит на внешний ресурс партнёра;
                    доставка уведомлений в Telegram осуществляется по инициативе самого пользователя
                    в его учётную запись мессенджера Telegram.
                  </li>
                </ul>

                <h2>5. Права субъекта ПД, сроки ответа и уничтожения данных (ст. 14, 20, 21 152-ФЗ)</h2>
                <p>Вы вправе в любой момент:</p>
                <ul>
                  <li>
                    <strong>Самостоятельно мгновенно удалить все свои данные:</strong> отправьте
                    команду <code>/delete_me</code> в Telegram-боте <strong>@{seo.botUsername}</strong>{' '}
                    либо нажмите «Удалить профиль и все данные» в разделе{' '}
                    <Link href="/alerts">Мои подписки</Link> в Mini App (удаляются профиль, все
                    подписки и лимиты, обнуляется привязка в статистике переходов);
                  </li>
                  <li>
                    <strong>Отозвать согласие на веб-аналитику:</strong> переключите выбор на
                    «Только необходимые» на странице{' '}
                    <Link href="/analytics">Сбор аналитики и cookie</Link> или через кнопку
                    «Настройки cookie» в нижней части сайта;
                  </li>
                  <li>
                    <strong>Направить официальный запрос Оператору:</strong> на адрес{' '}
                    <a href={`mailto:${seo.privacyEmail}`}>{seo.privacyEmail}</a> — ответ и
                    предоставление сведений выполняются в срок не более <strong>10 рабочих дней</strong>{' '}
                    (ст. 14, 20 152-ФЗ), уточнение или уничтожение неправомерно обрабатываемых данных
                    — до <strong>7 рабочих дней</strong>, прекращение обработки при отзыве согласия —
                    в срок до <strong>30 дней</strong> (ст. 21 152-ФЗ).
                  </li>
                </ul>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <div className="container">
        <div className="card prose">
          {isEn ? (
            <>
              <h1>Terms of Use</h1>
              <p>
                By accessing or using <strong>{SITE_CONFIG.brandName}</strong>, you agree to the
                following terms:
              </p>

              <h2>1. Nature of the service</h2>
              <p>
                {SITE_CONFIG.brandName} provides an informational flight search and fare comparison
                platform powered by third-party aggregators and data providers. We are not an
                airline, tour operator, or online travel agency (OTA).
              </p>

              <h2>2. Fare accuracy &amp; tariff rules</h2>
              <p>
                Fares, schedules, baggage allowances, and refund conditions are displayed for
                information purposes and are updated by partners in real time. Final ticket prices,
                fare rules, and seat availability are confirmed on the seller’s website at the time
                of booking.
              </p>

              <h2>3. Ranking &amp; sorting transparency</h2>
              <p>
                When you choose “Best value” sorting, offers are ranked algorithmically based solely
                on objective trip parameters — fare, total journey duration, and number of stops —
                with no paid preferential placement. You can switch to “Cheapest first” or “Fastest
                first” at any time.
              </p>

              <h2>4. Responsibility for bookings</h2>
              <p>
                All matters concerning payment, e-ticket issuance, exchanges, refunds, and schedule
                changes are governed by the contract between you and the chosen partner (airline or
                travel agency).
              </p>

              <h2>5. Automated scraping restrictions</h2>
              <p>
                Using automated scripts, bots, or scrapers to harvest search results from this
                platform is prohibited. Request rate limits are enforced to maintain reliable
                service for all travellers.
              </p>
            </>
          ) : (
            <>
              <h1>Пользовательское соглашение</h1>
              <p>
                Используя сервис <strong>{SITE_CONFIG.brandName}</strong>, вы соглашаетесь со
                следующими условиями:
              </p>

              <h2>1. Характер услуг</h2>
              <p>
                Сервис предоставляет информационную платформу для поиска и сравнения цен на
                авиабилеты, получаемых от сторонних агрегаторов и поставщиков данных. Сервис не
                является авиаперевозчиком, туроператором или онлайн-трэвел-агентством (OTA).
              </p>

              <h2>2. Актуальность цен и условий тарифов</h2>
              <p>
                Цены, расписание, нормы багажа и условия возврата носят информационный характер и
                обновляются партнёрами в реальном времени. Окончательная стоимость, правила тарифа и
                наличие мест фиксируются на сайте продавца в момент оформления бронирования.
              </p>

              <h2>3. Правила ранжирования выдачи (ст. 10.2-2 149-ФЗ)</h2>
              <p>
                В результатах поиска применяется неперсонализированное алгоритмическое ранжирование
                рейсов: в режиме сортировки «Оптимальные» порядок карточек рассчитывается по
                объективным параметрам перелёта (стоимость билета, общая длительность в пути и
                количество пересадок) без скрытого платного продвижения отдельных предложений.
                Пользователь может в любой момент переключить сортировку на «Сначала дешёвые» или
                «Сначала быстрые».
              </p>

              <h2>4. Ответственность по бронированиям</h2>
              <p>
                Все вопросы, связанные с оплатой, выпиской маршрутной квитанции, обменом, возвратом
                билетов и изменениями расписания, регулируются договором между пользователем и
                выбранным партнёром (авиакомпанией или агентством).
              </p>

              <h2>5. Ограничение автоматического парсинга</h2>
              <p>
                Запрещается использовать автоматизированные скрипты и парсеры для массового сбора
                выдачи сервиса. Для защиты стабильности работы применяются ограничения частоты
                запросов.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
