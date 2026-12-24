import Link from 'next/link';
import { SITE_CONFIG } from '../../lib/formatters.js';
import { buildOgImageUrl, getRuntimeSeoConfig } from '../../lib/seo.js';
import { LOCALE_META, buildLocaleAlternates, localizePath } from '../../lib/i18n/config.js';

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
      title: 'Политика конфиденциальности',
      description: `Политика обработки и защиты данных пользователей сервиса ${SITE_CONFIG.brandName}.`,
    },
    en: {
      title: 'Privacy Policy',
      description: `How ${SITE_CONFIG.brandName} handles technical data and protects user privacy across the website and Telegram Mini App.`,
    },
  },
  terms: {
    path: '/terms',
    ru: {
      title: 'Пользовательское соглашение',
      description: `Условия использования метапоисковика авиабилетов ${SITE_CONFIG.brandName}.`,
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
                  guide, or wish to discuss a partnership, please get in touch.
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
                  Если вы заметили ошибку в работе поиска, неточность на странице направления или
                  хотите связаться по вопросам партнёрства — напишите нам.
                </p>

                <h2>Способы связи</h2>
                <ul>
                  <li>
                    <strong>Электронная почта:</strong>{' '}
                    <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>
                  </li>
                  <li>
                    <strong>Время ответа:</strong> обычно в течение 1–2 рабочих дней.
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
                  processes when you use our website and Telegram Mini App.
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
                    An anonymised IP hash or your Telegram user ID (when using our Telegram bot or
                    Mini App) for rate limiting, price drop alerts, and affiliate click attribution.
                  </li>
                  <li>
                    Aggregated outbound click telemetry (route, partner source, timestamp) to verify
                    the reliability of our partner integrations.
                  </li>
                </ul>

                <h2>3. Partner websites</h2>
                <p>
                  When you click “Proceed to booking”, you leave {SITE_CONFIG.brandName} and visit
                  an external partner website governed by its own privacy policy and cookie
                  preferences.
                </p>

                <h2>4. Data protection enquiries</h2>
                <p>
                  For any questions regarding data handling or deletion requests, please email us at{' '}
                  <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>.
                </p>
              </>
            ) : (
              <>
                <h1>Политика конфиденциальности</h1>
                <p>
                  Настоящая политика объясняет, какие технические данные обрабатывает сервис{' '}
                  <strong>{SITE_CONFIG.brandName}</strong> при использовании веб-сайта и Telegram
                  Mini App.
                </p>

                <h2>1. Какие данные мы не собираем</h2>
                <p>
                  Мы не продаём билеты напрямую, поэтому <strong>не собираем и не храним</strong>{' '}
                  ваши паспортные данные, номера банковских карт, CVC-коды или платёжные реквизиты.
                  Ввод персональных и платёжных данных происходит исключительно на стороне
                  выбранного вами партнёра.
                </p>

                <h2>2. Какие технические данные обрабатываются</h2>
                <ul>
                  <li>
                    Параметры поисковых запросов (маршрут, даты, фильтры) — для формирования выдачи
                    и кэширования результатов.
                  </li>
                  <li>
                    Обезличенный хэш IP-адреса или Telegram ID (при использовании Telegram Mini App
                    / бота) — для защиты от злоупотреблений (rate limiting) и учёта переходов по
                    партнёрским ссылкам.
                  </li>
                  <li>
                    Статистика кликов по выбранным предложениям (маршрут, провайдер, время перехода)
                    для сверки корректности работы партнёрских интеграций.
                  </li>
                </ul>

                <h2>3. Переход на сайты партнёров</h2>
                <p>
                  При переходе по кнопке «Перейти к покупке» вы попадаете на внешний ресурс
                  партнёра, где действует его собственная политика конфиденциальности и файлы cookie.
                </p>

                <h2>4. Обратная связь по вопросам данных</h2>
                <p>
                  По любым вопросам, связанным с обработкой данных, напишите нам на{' '}
                  <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>.
                </p>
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

              <h2>3. Responsibility for bookings</h2>
              <p>
                All matters concerning payment, e-ticket issuance, exchanges, refunds, and schedule
                changes are governed by the contract between you and the chosen partner (airline or
                travel agency).
              </p>

              <h2>4. Automated scraping restrictions</h2>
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

              <h2>3. Ответственность по бронированиям</h2>
              <p>
                Все вопросы, связанные с оплатой, выпиской маршрутной квитанции, обменом, возвратом
                билетов и изменениями расписания, регулируются договором между пользователем и
                выбранным партнёром (авиакомпанией или агентством).
              </p>

              <h2>4. Ограничение автоматического парсинга</h2>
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
