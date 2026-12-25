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
      description: `Политика обработки и защиты персональных данных пользователей сервиса ${SITE_CONFIG.brandName} в соответствии с 152-ФЗ.`,
    },
    en: {
      title: 'Privacy Policy',
      description: `How ${SITE_CONFIG.brandName} handles technical data and protects user privacy across the website and Telegram Mini App.`,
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

                <h2>How to reach us</h2>
                <ul>
                  <li>
                    <strong>Email:</strong>{' '}
                    <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>
                  </li>
                  <li>
                    <strong>Response time:</strong> typically within 1–2 working days.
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
                <h1>Контакты и обратная связь</h1>
                <p>
                  Если вы заметили ошибку в работе поиска, неточность на странице направления, хотите
                  связаться по вопросам партнёрства или направить обращение по вопросам обработки
                  персональных данных (152-ФЗ) — напишите нам.
                </p>

                <h2>Способы связи</h2>
                <ul>
                  <li>
                    <strong>Электронная почта:</strong>{' '}
                    <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>
                  </li>
                  <li>
                    <strong>Время ответа:</strong> обычно в течение 1–2 рабочих дней (по обращениям
                    субъектов персональных данных — в сроки, установленные 152-ФЗ).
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

  if (pageKey === 'privacy') {
    return (
      <section className="section">
        <div className="container">
          <div className="card prose">
            {isEn ? (
              <>
                <h1>Privacy Policy</h1>
                <p>
                  This policy explains what technical data <strong>{SITE_CONFIG.brandName}</strong>{' '}
                  processes when you use our website and Telegram Mini App, and describes your
                  rights regarding those data.
                </p>

                <h2>1. Information we do not collect</h2>
                <p>
                  Because we do not sell tickets directly, we <strong>never collect or store</strong>{' '}
                  your passport details, bank card numbers, security codes, or payment credentials.
                  All personal and payment details are entered exclusively on the website of your
                  chosen booking partner.
                </p>

                <h2>2. Technical data we process</h2>
                <ul>
                  <li>
                    Search query parameters (origin, destination, travel dates, and filters) to
                    retrieve and cache fare results.
                  </li>
                  <li>
                    An anonymised IP hash for anti-abuse rate limiting, and your Telegram user ID /
                    username solely when you actively interact with our Telegram bot or Mini App to
                    manage price drop alerts.
                  </li>
                  <li>
                    Aggregated outbound click telemetry (route, partner source, timestamp) to verify
                    the reliability of our partner integrations.
                  </li>
                  <li>
                    Optional web analytics cookies (Yandex Metrika), loaded strictly after your
                    explicit consent — see our{' '}
                    <Link href={localizePath('/analytics', 'en')}>Analytics &amp; Cookie Policy</Link>.
                  </li>
                </ul>

                <h2>3. Partner websites</h2>
                <p>
                  When you click “Proceed to booking”, you leave {SITE_CONFIG.brandName} and visit
                  an external partner website governed by its own privacy policy and cookie
                  preferences.
                </p>

                <h2>4. Your rights &amp; data deletion enquiries</h2>
                <p>
                  You may delete your price alerts directly in the Telegram bot / Mini App, withdraw
                  analytics consent at any time on our{' '}
                  <Link href={localizePath('/analytics', 'en')}>Analytics &amp; Cookie Policy</Link>{' '}
                  page, or email us at{' '}
                  <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a> for
                  access or deletion requests.
                </p>
              </>
            ) : (
              <>
                <h1>Политика обработки персональных данных (152-ФЗ)</h1>
                <p>
                  Настоящая Политика разработана в соответствии с Федеральным законом от 27.07.2006
                  № 152-ФЗ «О персональных данных» (в т.ч. ст. 18.1) и определяет порядок обработки
                  и защиты данных пользователей веб-сайта <strong>{SITE_CONFIG.brandName}</strong> и
                  связанного с ним Telegram-бота / Mini App.
                </p>

                <h2>1. Какие данные мы не собираем</h2>
                <p>
                  Мы не продаём билеты напрямую и не требуем регистрации на веб-сайте, поэтому{' '}
                  <strong>не собираем и не храним</strong> ваши ФИО, паспортные данные, номера
                  банковских карт, CVC-коды или платёжные реквизиты. Ввод персональных и платёжных
                  данных происходит исключительно на стороне выбранного вами официального партнёра.
                </p>

                <h2>2. Состав обрабатываемых данных и цели обработки</h2>
                <ul>
                  <li>
                    <strong>Параметры поисковых запросов</strong> (маршрут, даты, фильтры) — для
                    формирования выдачи и краткосрочного кэширования результатов поиска.
                  </li>
                  <li>
                    <strong>Обезличенный хэш IP-адреса</strong> — исключительно для защиты API от
                    автоматического парсинга и перегрузки (rate limiting).
                  </li>
                  <li>
                    <strong>Идентификатор Telegram (Telegram ID) и имя пользователя</strong> —
                    обрабатываются только при добровольном использовании вами Telegram-бота или Mini
                    App для создания и отправки уведомлений о снижении цен на выбранные маршруты.
                  </li>
                  <li>
                    <strong>Обезличенная статистика переходов</strong> (маршрут, партнёр, дата) —
                    для сверки корректности работы партнёрских ссылок.
                  </li>
                  <li>
                    <strong>Файлы cookie и веб-аналитика (Яндекс Метрика)</strong> — подключаются
                    только с вашего согласия; подробный состав данных и управление согласием
                    доступны на странице{' '}
                    <Link href="/analytics">Сбор аналитической информации и файлы cookie</Link>.
                  </li>
                </ul>

                <h2>3. Правовые основания и сроки хранения</h2>
                <p>
                  Обработка осуществляется на основании согласия пользователя (ст. 6, ст. 9 152-ФЗ),
                  а также для исполнения функционала запрошенного пользователем сервиса (подписки на
                  уведомления о ценах). Данные подписок хранятся до момента их удаления
                  пользователем в боте/Mini App либо до истечения даты вылета; технические логи
                  кэша и лимитов автоматически очищаются по истечении TTL (от 15 минут до 24 часов).
                </p>

                <h2>4. Переход на сайты партнёров</h2>
                <p>
                  При переходе по кнопке «Перейти к покупке» вы попадаете на внешний ресурс
                  партнёра, где действует его собственная политика конфиденциальности и файлы cookie.
                </p>

                <h2>5. Права субъекта персональных данных и отзыв согласия</h2>
                <p>
                  Вы вправе в любой момент:
                </p>
                <ul>
                  <li>
                    отозвать согласие на сбор аналитики на странице{' '}
                    <Link href="/analytics">Сбор аналитики и cookie</Link>;
                  </li>
                  <li>удалить активные подписки на цены напрямую в Telegram-боте или Mini App;</li>
                  <li>
                    направить запрос на получение сведений об обрабатываемых данных, их уточнение
                    или уничтожение по электронной почте{' '}
                    <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>{' '}
                    (ответ и исполнение — в сроки, установленные 152-ФЗ).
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
