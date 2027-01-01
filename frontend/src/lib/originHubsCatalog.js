/**
 * Кураторский белый список 9 региональных городов вылета для антидорвейных SEO-страниц
 * `/from/[city]` и `/en/from/[city]`, а также виджета «Куда улететь из моего города».
 *
 * Любой slug вне этого списка на `/from/[city]` строго возвращает HTTP 404.
 */

export const ORIGIN_HUBS = [
  {
    slug: 'mow',
    iata: 'MOW',
    nameRu: 'Москва',
    nameFromRu: 'из Москвы',
    nameEn: 'Moscow',
    regionRu: 'Центральная Россия',
    regionEn: 'Central Russia',
    airportsRu: ['Шереметьево (SVO)', 'Домодедово (DME)', 'Внуково (VKO)', 'Жуковский (ZIA)'],
    airportsEn: ['Sheremetyevo (SVO)', 'Domodedovo (DME)', 'Vnukovo (VKO)', 'Zhukovsky (ZIA)'],
    heroTextRu:
      'Крупнейший авиаузел страны с прямыми рейсами по России, СНГ, Турции, ОАЭ, Египту, Китаю и Таиланду, а также удобными стыковками в Азию и на океанские острова.',
    heroTextEn:
      'Russia’s largest aviation hub with direct connections across domestic routes, CIS, Turkey, UAE, Egypt, China, and Thailand, plus one-stop links to Asia and Indian Ocean islands.',
    tipsRu:
      'При поиске из Москвы всегда указывайте общий код MOW — это позволяет сравнить тарифы одновременно из всех четырёх аэропортов (SVO, DME, VKO, ZIA) и не переплачивать за конкретный терминал.',
    tipsEn:
      'Search using the all-airports code MOW to compare fares across Sheremetyevo, Domodedovo, Vnukovo, and Zhukovsky simultaneously and catch lower departures.',
    faqRu: [
      {
        q: 'Куда дешевле всего улететь из Москвы в ближайший месяц?',
        a: 'Традиционно минимальные тарифы держатся на Санкт-Петербург, Казань, Минск, Сочи, Минеральные Воды и Баку; среди зарубежных направлений часто выгодны Стамбул, Ереван, Абу-Даби и Анталья.',
      },
      {
        q: 'Какой аэропорт Москвы чаще предлагает дешёвые билеты?',
        a: 'Лоукост-тарифы и бюджетные международные рейсы чаще вылетают из Внуково (VKO) и Жуковского (ZIA), а регулярные широкофюзеляжные рейсы в Азию и ОАЭ — из Шереметьево (SVO) и Домодедово (DME).',
      },
      {
        q: 'За сколько дней лучше покупать авиабилеты из Москвы?',
        a: 'По России и СНГ оптимальное окно — за 2–5 недель до вылета, на зарубежные и курортные направления — за 6–10 недель, а на праздники и высокий сезон — за 2–3 месяца.',
      },
    ],
    faqEn: [
      {
        q: 'Where are the cheapest flights from Moscow right now?',
        a: 'The lowest fares are typically found to Saint Petersburg, Kazan, Minsk, Sochi, Baku, and Yerevan, while Istanbul, Antalya, and Abu Dhabi frequently offer the sharpest international deals.',
      },
      {
        q: 'Which Moscow airport tends to have lower fares?',
        a: 'Vnukovo (VKO) and Zhukovsky (ZIA) frequently carry budget and low-cost services, whereas Sheremetyevo (SVO) and Domodedovo (DME) handle most long-haul and full-service departures.',
      },
      {
        q: 'How far in advance should I book flights from Moscow?',
        a: 'Domestic and CIS fares are usually sharpest 2–5 weeks ahead; international and leisure routes are best booked 6–10 weeks in advance, or earlier for peak holidays.',
      },
    ],
  },
  {
    slug: 'led',
    iata: 'LED',
    nameRu: 'Санкт-Петербург',
    nameFromRu: 'из Санкт-Петербурга',
    nameEn: 'Saint Petersburg',
    regionRu: 'Северо-Запад РФ',
    regionEn: 'Northwestern Russia',
    airportsRu: ['Пулково (LED)'],
    airportsEn: ['Pulkovo (LED)'],
    heroTextRu:
      'Прямые рейсы из Пулково по России, в Турцию, ОАЭ, СНГ и Таиланд, а также быстрые стыковки в Азию и на Мальдивы без лишней поездки в Москву.',
    heroTextEn:
      'Direct departures from Pulkovo across Russia, Turkey, the UAE, CIS, and Thailand, plus streamlined one-stop routes to Asia and the Maldives.',
    tipsRu:
      'Для дальних маршрутов из Санкт-Петербурга (Азия, Мальдивы) часто выгоднее сравнивать прямой билет с единой стыковкой через Дубай, Стамбул или Шереметьево — единый билет защищает при задержке первого сегмента.',
    tipsEn:
      'For long-haul trips from Saint Petersburg to Asia or the Maldives, compare single-ticket connections via Istanbul, Dubai, or Moscow so your baggage and onward connection stay protected.',
    faqRu: [
      {
        q: 'Куда можно улететь напрямую из Санкт-Петербурга (Пулково)?',
        a: 'Из Пулково выполняются прямые рейсы в Москву, Сочи, Калининград, Казань, Екатеринбург, Стамбул, Анталью, Дубай, Минск, Баку, Ереван, Ташкент и сезонные рейсы в Таиланд и Египет.',
      },
      {
        q: 'Выгоднее ли лететь из Пулково напрямую или через Москву?',
        a: 'На популярные направления (Турция, ОАЭ, СНГ) прямой перелёт из LED почти всегда выигрывает по времени и цене с учётом трансфера. На редкие азиатские и островные маршруты полезно сравнить оба варианта в календаре цен.',
      },
      {
        q: 'Как быстро отслеживать падение цен на вылеты из Санкт-Петербурга?',
        a: 'Откройте интересующее направление и нажмите «Следить за ценой» — Telegram-бот @PilgrimTravel_bot проверит календарь и пришлёт уведомление, как только тариф опустится ниже вашего порога.',
      },
    ],
    faqEn: [
      {
        q: 'Where can you fly direct from Saint Petersburg (Pulkovo)?',
        a: 'Pulkovo offers direct flights to Moscow, Sochi, Kaliningrad, Istanbul, Antalya, Dubai, Minsk, Baku, Yerevan, Tashkent, and seasonal leisure services to Thailand and Egypt.',
      },
      {
        q: 'Is it cheaper to fly direct from LED or via Moscow?',
        a: 'Direct flights usually save both money and time on Turkey, UAE, and CIS routes; for niche Asian or island destinations, comparing single-ticket connections via Istanbul or Dubai often pays off.',
      },
      {
        q: 'How can I track fare drops from Saint Petersburg?',
        a: 'Open any destination page and set a price alert via @PilgrimTravel_bot to receive an instant notification when the fare falls below your target budget.',
      },
    ],
  },
  {
    slug: 'aer',
    iata: 'AER',
    nameRu: 'Сочи',
    nameFromRu: 'из Сочи',
    nameEn: 'Sochi',
    regionRu: 'Юг России',
    regionEn: 'Southern Russia',
    airportsRu: ['Международный аэропорт Сочи (AER)'],
    airportsEn: ['Sochi International Airport (AER)'],
    heroTextRu:
      'Главный южный авиахаб России: короткие прямые перелёты в Турцию, Грузию, Армению, ОАЭ, Египет и десятки городов России.',
    heroTextEn:
      'Russia’s primary southern aviation hub with short direct flights to Turkey, Armenia, Georgia, the UAE, Egypt, and dozens of domestic destinations.',
    tipsRu:
      'Из Сочи перелёт в Стамбул, Тбилиси или Ереван занимает всего 1–2 часа, что делает аэропорт AER идеальной точкой старта и для бюджетных стыковок в Европу и Азию.',
    tipsEn:
      'With flight times of just 1–2 hours to Istanbul, Yerevan, and Tbilisi, Sochi (AER) is an ideal southern gateway for both direct breaks and onward connections.',
    faqRu: [
      {
        q: 'Какие зарубежные направления самые доступные из Сочи?',
        a: 'Самые короткие и недорогие международные рейсы из Сочи — в Стамбул, Анталью, Ереван, Тбилиси, Баку и Дубай.',
      },
      {
        q: 'Когда билеты из Сочи стоят дешевле всего?',
        a: 'Минимальные цены из Сочи наблюдаются вне летнего пляжного пика и новогодних каникул: в феврале–апреле и октябре–ноябре.',
      },
      {
        q: 'Какие карты подходят для оплаты авиабилетов с вылетом из Сочи?',
        a: 'В поиске Piligrim Flights можно отфильтровать предложения с оплатой российскими картами «Мир» и СБП либо зарубежными картами Visa/Mastercard.',
      },
    ],
    faqEn: [
      {
        q: 'Which international destinations are most affordable from Sochi?',
        a: 'Istanbul, Antalya, Yerevan, Tbilisi, Baku, and Dubai consistently provide the shortest flight times and lowest fares from Sochi.',
      },
      {
        q: 'When are flights from Sochi cheapest?',
        a: 'Fares drop noticeably outside the summer beach peak and New Year holidays, especially in February–April and October–November.',
      },
      {
        q: 'Which payment cards can be used when booking flights from Sochi?',
        a: 'Use the payment filter in Piligrim Flights to view offers supporting Russian cards (Mir/SBP) or international Visa/Mastercard cards.',
      },
    ],
  },
  {
    slug: 'svx',
    iata: 'SVX',
    nameRu: 'Екатеринбург',
    nameFromRu: 'из Екатеринбурга',
    nameEn: 'Yekaterinburg',
    regionRu: 'Урал',
    regionEn: 'Urals',
    airportsRu: ['Кольцово (SVX)'],
    airportsEn: ['Koltsovo (SVX)'],
    heroTextRu:
      'Уральский хаб Кольцово с прямыми рейсами в Москву, Санкт-Петербург, Сочи, Турцию, ОАЭ, Среднюю Азию и курорты Таиланда.',
    heroTextEn:
      'The Urals’ flagship hub at Koltsovo, linking Yekaterinburg directly with Moscow, Saint Petersburg, Sochi, Turkey, the UAE, Central Asia, and Thailand.',
    tipsRu:
      'Вылеты из Екатеринбурга в Дубай, Стамбул и Анталью часто дешевле в середине недели (вторник–четверг). Используйте фильтр «Только прямые» в виджете ниже, чтобы сразу отсечь длинные пересадки.',
    tipsEn:
      'Mid-week departures (Tuesday–Thursday) from Koltsovo to Dubai, Istanbul, and Antalya are often noticeably cheaper than weekend flights.',
    faqRu: [
      {
        q: 'Куда есть прямые рейсы из Екатеринбурга (Кольцово)?',
        a: 'Из SVX регулярно летают прямые рейсы в Москву, Санкт-Петербург, Сочи, Минеральные Воды, Стамбул, Анталью, Дубай, Ташкент, Алматы, Бишкек и на курорты Египта и Таиланда.',
      },
      {
        q: 'Насколько удобно лететь из Екатеринбурга в Азию и на острова?',
        a: 'Географически Екатеринбург удобно расположен для перелётов в ОАЭ и Азию: перелёт в Дубай занимает около 5,5 часов, а в Таиланд и на Мальдивы доступны удобные стыковки в 1 пересадку.',
      },
      {
        q: 'Есть ли комиссия при поиске билетов из Екатеринбурга на Piligrim Flights?',
        a: 'Нет, мы не добавляем наценок — переход на бронирование ведёт напрямую к партнёру по честной цене тарифа.',
      },
    ],
    faqEn: [
      {
        q: 'Which direct destinations are served from Yekaterinburg (Koltsovo)?',
        a: 'Direct services connect SVX with Moscow, Saint Petersburg, Sochi, Istanbul, Antalya, Dubai, Tashkent, Almaty, Bishkek, and seasonal resorts in Egypt and Thailand.',
      },
      {
        q: 'Is Yekaterinburg well placed for flights to the UAE and Asia?',
        a: 'Yes — Dubai is around 5.5 hours nonstop from SVX, and Thailand, Japan, and the Maldives are easily reached with a single connection.',
      },
      {
        q: 'Does Piligrim Flights charge a booking fee?',
        a: 'No. Fares are displayed transparently with zero markup, and booking takes place directly with the partner.',
      },
    ],
  },
  {
    slug: 'kzn',
    iata: 'KZN',
    nameRu: 'Казань',
    nameFromRu: 'из Казани',
    nameEn: 'Kazan',
    regionRu: 'Поволжье',
    regionEn: 'Volga Region',
    airportsRu: ['Международный аэропорт Казань (KZN)'],
    airportsEn: ['Kazan International Airport (KZN)'],
    heroTextRu:
      'Удобные прямые и стыковочные перелёты из Казани в Турцию, ОАЭ, Египет, Таиланд, СНГ и главные города России.',
    heroTextEn:
      'Convenient direct and one-stop departures from Kazan to Turkey, the UAE, Egypt, Thailand, CIS cities, and major Russian destinations.',
    tipsRu:
      'Из Казани регулярно появляются промо-тарифы в Стамбул, Дубай и Санкт-Петербург. Сравнивайте соседние даты ±3 дня — разница между пятницей и вторником нередко достигает 25–35%.',
    tipsEn:
      'Promotional fares from Kazan to Istanbul, Dubai, and Saint Petersburg appear frequently — check ±3 nearby dates to save up to 25–35%.',
    faqRu: [
      {
        q: 'Какие популярные направления доступны с вылетом из Казани?',
        a: 'Из Казани востребованы Москва, Санкт-Петербург, Сочи, Калининград, Стамбул, Анталья, Дубай, Шарджа, Ташкент, Бишкек и маршруты в Бангкок и Пхукет.',
      },
      {
        q: 'Можно ли улететь из Казани в Юго-Восточную Азию с 1 пересадкой?',
        a: 'Да, из KZN удобно летать в Бангкок, Пхукет, Токио и на Бали с одной стыковкой через Дубай, Шарджу, Стамбул или Москву.',
      },
      {
        q: 'Как узнать, включён ли багаж в дешёвый билет из Казани?',
        a: 'На странице поиска нажмите фильтр «Только с багажом» — в выдаче останутся только тарифы с включённым регистрируемым багажом.',
      },
    ],
    faqEn: [
      {
        q: 'What are the most popular flights from Kazan?',
        a: 'Top routes from KZN include Moscow, Saint Petersburg, Sochi, Istanbul, Antalya, Dubai, Sharjah, Tashkent, and connecting fares to Bangkok and Phuket.',
      },
      {
        q: 'Can I reach Southeast Asia from Kazan with one stop?',
        a: 'Yes — smooth single-stop itineraries connect Kazan with Bangkok, Phuket, Tokyo, and Bali via Dubai, Sharjah, Istanbul, or Moscow.',
      },
      {
        q: 'How do I filter for fares with checked baggage?',
        a: 'Enable the “Baggage included” filter on the search results page to show only fares that include checked luggage.',
      },
    ],
  },
  {
    slug: 'ovb',
    iata: 'OVB',
    nameRu: 'Новосибирск',
    nameFromRu: 'из Новосибирска',
    nameEn: 'Novosibirsk',
    regionRu: 'Сибирь',
    regionEn: 'Siberia',
    airportsRu: ['Толмачёво (OVB)'],
    airportsEn: ['Tolmachevo (OVB)'],
    heroTextRu:
      'Главный транзитный хаб Сибири: сильная маршрутная сеть по РФ, прямой доступ в Среднюю Азию, ОАЭ, Турцию, Китай и Таиланд.',
    heroTextEn:
      'Siberia’s leading transit hub at Tolmachevo, offering extensive domestic links plus direct access to Central Asia, the UAE, Turkey, China, and Thailand.',
    tipsRu:
      'Толмачёво — базовый хаб S7 Airlines с отличной географией в Азию: из Новосибирска в Бангкок, Пекин и Дубай лететь ближе и часто дешевле, чем из европейской части РФ.',
    tipsEn:
      'As a major hub for S7 Airlines, Tolmachevo offers shorter flight times and competitive fares to China, Thailand, Central Asia, and the UAE.',
    faqRu: [
      {
        q: 'Куда выгоднее всего лететь за границу из Новосибирска?',
        a: 'Наиболее выгодными зарубежными направлениями из OVB чаще всего становятся Казахстан, Узбекистан, Кыргызстан, Китай (Пекин/Шанхай), ОАЭ (Дубай), Турция и Таиланд.',
      },
      {
        q: 'Сколько лететь из Новосибирска до Дубая и Таиланда?',
        a: 'Прямой перелёт Новосибирск — Дубай занимает около 6 часов, а до Бангкока и Пхукета — примерно 7–7,5 часов.',
      },
      {
        q: 'Как найти самые дешёвые билеты из Толмачёво в пределах моего бюджета?',
        a: 'Выберите максимальный бюджет в виджете «Куда улететь из Новосибирска» ниже — система сразу отфильтрует актуальные направления по минимальной цене.',
      },
    ],
    faqEn: [
      {
        q: 'Which international destinations are best value from Novosibirsk?',
        a: 'Kazakhstan, Uzbekistan, Kyrgyzstan, China, Dubai, Turkey, and Thailand frequently offer the most competitive international fares from OVB.',
      },
      {
        q: 'How long are flights from Novosibirsk to Dubai and Thailand?',
        a: 'Nonstop flights take around 6 hours to Dubai and 7–7.5 hours to Bangkok or Phuket.',
      },
      {
        q: 'How can I browse Tolmachevo deals within a fixed budget?',
        a: 'Use the budget filter in the “Where to fly from Novosibirsk” widget below to display destinations matching your maximum fare.',
      },
    ],
  },
  {
    slug: 'vvo',
    iata: 'VVO',
    nameRu: 'Владивосток',
    nameFromRu: 'из Владивостока',
    nameEn: 'Vladivostok',
    regionRu: 'Дальний Восток',
    regionEn: 'Russian Far East',
    airportsRu: ['Кневичи (VVO)'],
    airportsEn: ['Knevichi (VVO)'],
    heroTextRu:
      'Восточные ворота России в Азию: всего 2–4 часа до Китая, Японии и Южной Кореи, прямые рейсы в Таиланд и по всему Дальнему Востоку.',
    heroTextEn:
      'Russia’s Pacific gateway to East Asia: just 2–4 hours to China, Japan, and South Korea, plus Thailand leisure links and Far East domestic routes.',
    tipsRu:
      'Из Владивостока перелёты в Китай (Пекин, Харбин, Шанхай) и стыковки в Токио, Сеул, Бангкок и на Мальдивы намного короче и часто в 1,5–2 раза дешевле вылетов из Москвы.',
    tipsEn:
      'Flights from Vladivostok to China, Japan, South Korea, and Southeast Asia are dramatically shorter — and often far cheaper — than European-Russia departures.',
    faqRu: [
      {
        q: 'Куда ближе и дешевле всего улететь из Владивостока за границу?',
        a: 'Ближайшие и самые бюджетные зарубежные маршруты из VVO — города Китая (Харбин, Пекин, Шанхай, Далянь), а также удобные перелёты в Токио, Сеул, Бангкок и Пхукет.',
      },
      {
        q: 'Как добраться из Владивостока в Токио или на Мальдивы?',
        a: 'В Токио удобнее всего лететь с короткой стыковкой в Китае (Пекин/Шанхай/Харбин), а на Мальдивы — через Китай, Таиланд или ОАЭ.',
      },
      {
        q: 'В какие месяцы билеты из Владивостока в Азию дешевле?',
        a: 'Вне китайского Нового года, майских праздников и августа — особенно выгодны март, апрель, октябрь и ноябрь.',
      },
    ],
    faqEn: [
      {
        q: 'Which international trips are shortest and cheapest from Vladivostok?',
        a: 'Chinese cities (Harbin, Beijing, Shanghai, Dalian) are the quickest and most affordable international flights, followed by Tokyo, Seoul, Bangkok, and Phuket.',
      },
      {
        q: 'What is the easiest route from Vladivostok to Tokyo or the Maldives?',
        a: 'Tokyo is fastest via a short Chinese transit (Beijing or Shanghai), while the Maldives work well via China, Bangkok, or the UAE.',
      },
      {
        q: 'When are Asian fares from Vladivostok lowest?',
        a: 'March, April, October, and November usually offer the sharpest fares outside Lunar New Year and August peak travel.',
      },
    ],
  },
  {
    slug: 'khv',
    iata: 'KHV',
    nameRu: 'Хабаровск',
    nameFromRu: 'из Хабаровска',
    nameEn: 'Khabarovsk',
    regionRu: 'Дальний Восток',
    regionEn: 'Russian Far East',
    airportsRu: ['Хабаровск-Новый (KHV)'],
    airportsEn: ['Khabarovsk Novy (KHV)'],
    heroTextRu:
      'Ключевой транспортный узел Приамурья: прямые рейсы в Москву, Новосибирск, Владивосток, Китай и курортные направления Юго-Восточной Азии.',
    heroTextEn:
      'Key Amur region aviation hub offering flights across the Russian Far East, Moscow, Novosibirsk, China, and Southeast Asian holiday spots.',
    tipsRu:
      'При планировании отдыха в Таиланде, Вьетнаме или Японии из Хабаровска сравнивайте прямые сезонные чартеры и регулярные стыковки через Харбин, Пекин или Владивосток.',
    tipsEn:
      'When heading from Khabarovsk to Thailand, Vietnam, or Japan, compare seasonal nonstops against scheduled connections via Harbin, Beijing, or Vladivostok.',
    faqRu: [
      {
        q: 'Какие популярные направления есть из Хабаровска (KHV)?',
        a: 'Из Хабаровска активно летают в Москву, Новосибирск, Владивосток, Южно-Сахалинск, Иркутск, Харбин, Пекин и сезонно в Таиланд (Пхукет/Бангкок).',
      },
      {
        q: 'Как сэкономить на билетах из Хабаровска в Москву или Азию?',
        a: 'Бронируйте за 4–8 недель до вылета, проверяйте календарь низких цен по соседним датам и настраивайте уведомление о падении цены в Telegram-боте.',
      },
      {
        q: 'Можно ли оплатить билеты из Хабаровска российской картой?',
        a: 'Да, большинство предложений российских и партнёрских авиакасс принимают карты «Мир» и СБП — воспользуйтесь фильтром «Карты РФ».',
      },
    ],
    faqEn: [
      {
        q: 'What are the main flight destinations from Khabarovsk (KHV)?',
        a: 'Key routes include Moscow, Novosibirsk, Vladivostok, Yuzhno-Sakhalinsk, Irkutsk, Harbin, Beijing, and seasonal flights to Thailand.',
      },
      {
        q: 'How can I find cheaper flights from Khabarovsk to Moscow or Asia?',
        a: 'Book 4–8 weeks ahead, check the monthly low-fare calendar for flexible dates, and enable Telegram price drop alerts.',
      },
      {
        q: 'Can flights from Khabarovsk be paid with Russian cards?',
        a: 'Yes — select the Russian Cards filter on the search page to see offers accepting Mir and SBP.',
      },
    ],
  },
  {
    slug: 'yks',
    iata: 'YKS',
    nameRu: 'Якутск',
    nameFromRu: 'из Якутска',
    nameEn: 'Yakutsk',
    regionRu: 'Республика Саха (Якутия)',
    regionEn: 'Sakha Republic (Yakutia)',
    airportsRu: ['Международный аэропорт Якутск (YKS)'],
    airportsEn: ['Yakutsk Airport (YKS)'],
    heroTextRu:
      'Прямые перелёты из Якутска в Москву, Новосибирск, Иркутск, Владивосток и Хабаровск, а также удобные стыковки в Китай и Юго-Восточную Азию.',
    heroTextEn:
      'Direct links from Yakutsk to Moscow, Novosibirsk, Irkutsk, Vladivostok, and Khabarovsk, plus practical connections to China and Southeast Asia.',
    tipsRu:
      'На маршрутах из Якутска в Москву и Азию тарифы сильно зависят от сезона: летом и в декабре цены растут заранее, поэтому подписка на снижение цены экономит 10–25% стоимости билета.',
    tipsEn:
      'Fares from Yakutsk fluctuate heavily in summer and December — setting an early Telegram price alert helps catch sub-average releases.',
    faqRu: [
      {
        q: 'Куда есть прямые рейсы из Якутска (YKS)?',
        a: 'Из Якутска выполняются прямые рейсы в Москву, Новосибирск, Иркутск, Красноярск, Хабаровск, Владивосток, Благовещенск и международные рейсы в Китай (Харбин и др. по сезону).',
      },
      {
        q: 'Как удобнее лететь из Якутска в Пекин, Бангкок или Токио?',
        a: 'Самые короткие по времени маршруты в Азию из Якутска строятся через Хабаровск, Владивосток, Иркутск или Харбин.',
      },
      {
        q: 'Почему удобно проверять календарь цен из Якутска заранее?',
        a: 'Из-за ограниченной частоты рейсов разница между соседними днями вылета может превышать 5 000–10 000 ₽ — календарь сразу показывает самые выгодные даты месяца.',
      },
    ],
    faqEn: [
      {
        q: 'Where can I fly nonstop from Yakutsk (YKS)?',
        a: 'Direct flights connect Yakutsk with Moscow, Novosibirsk, Irkutsk, Krasnoyarsk, Khabarovsk, Vladivostok, and seasonal China routes such as Harbin.',
      },
      {
        q: 'What are the best transit hubs for flying from Yakutsk to Asia?',
        a: 'Khabarovsk, Vladivostok, Irkutsk, and Harbin typically deliver the shortest total travel times to Beijing, Bangkok, and Tokyo.',
      },
      {
        q: 'Why does the low-fare calendar help so much from Yakutsk?',
        a: 'Because flight frequencies are lower, adjacent departure dates can differ significantly in price — the monthly calendar highlights the cheapest days at a glance.',
      },
    ],
  },
];

export function getAllOriginHubSlugs() {
  return ORIGIN_HUBS.map((h) => h.slug);
}

export function getOriginHubBySlug(slug) {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return null;
  return ORIGIN_HUBS.find((h) => h.slug === clean || h.iata.toLowerCase() === clean) || null;
}

export function localizeOriginHub(hub, locale = 'ru') {
  if (!hub) return null;
  const isEn = locale === 'en';
  return {
    slug: hub.slug,
    iata: hub.iata,
    name: isEn ? hub.nameEn : hub.nameRu,
    nameFrom: isEn ? `from ${hub.nameEn}` : hub.nameFromRu,
    region: isEn ? hub.regionEn : hub.regionRu,
    airports: isEn ? hub.airportsEn : hub.airportsRu,
    heroText: isEn ? hub.heroTextEn : hub.heroTextRu,
    tips: isEn ? hub.tipsEn : hub.tipsRu,
    faq: isEn ? hub.faqEn : hub.faqRu,
  };
}

export function getLocalizedOriginHubBySlug(slug, locale = 'ru') {
  return localizeOriginHub(getOriginHubBySlug(slug), locale);
}

export function getLocalizedOriginHubs(locale = 'ru') {
  return ORIGIN_HUBS.map((h) => localizeOriginHub(h, locale));
}
