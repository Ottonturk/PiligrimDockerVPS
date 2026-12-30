# Piligrim Flights (`piligrim.io`)

Независимый мультиязычный (**RU + EN-GB**) метапоисковик авиабилетов с веб-витриной (Next.js 15 SSR в японской редакционной эстетике *Washi & Aizome*), двуязычным Telegram-ботом и Telegram Mini App (`@PilgrimTravel_bot`), построенный по антидорвейным принципам партнёрского комплаенса и требованиям **152-ФЗ** и **149-ФЗ**.

- **Боевой сайт (RU):** https://piligrim.io (`www.piligrim.io` → `301` → `piligrim.io`)
- **Английская версия (EN-GB):** https://piligrim.io/en
- **White Label (живой поиск):** https://tickets.piligrim.io
- **Официальная почта на домене (РФ, REG.RU):** `support@piligrim.io`
- **Telegram-бот и Mini App:** https://t.me/PilgrimTravel_bot
- **Мониторинг, логи и алерты (Grafana + Loki):** https://logs.piligrim.io *(закрыт паролем, `noindex`)*

---

## Архитектура продакшена (Вариант 3 — Active-Active)

Двухузловая схема с **100% локальной обработкой РФ-трафика в Москве** и сохранением полноценного узла в США (Telegram-бот + `GLOBAL`-шард БД + горячий резерв / будущий GeoDNS):

```text
Пользователи (РФ / СНГ / Европа / Мир / Веб / Telegram Mini App)
        │ HTTPS (TLS 1.3 / HTTP/2, без HTTP/3 QUIC для стабильности в РФ)
        ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Москва Full-Stack + RU DB + Monitoring — Reg.cloud (194.58.90.227)     │
│ Ресурсы: 2 ГБ RAM (~1.2 GiB свободно) + 1 ГБ Swap / 20 ГБ SSD          │
│ • edge-caddy: авто-SSL Let's Encrypt (piligrim.io, logs.piligrim.io)   │
│ • edge-nginx (nginx.local.conf, X-Edge-Mode: local): дисковый кэш      │
│   /_next/static/* (30д), /og (24ч), 132 SEO-страниц RU+EN (15м),       │
│   JSON-логи, 404-fallback /go/:token на США для ссылок Telegram-бота   │
│ • piligrim-frontend + piligrim-backend + piligrim-redis (локально РФ!) │
│ • piligrim-postgres-ru (10.10.0.1:5432 строго по WG + cron-бэкапы 7д)  │
│ • Grafana (4 правила алертов) + Loki (10.10.0.1:3100, 14д) + Promtail  │
└──────────────────────────┬───────────────────────────▲─────────────────┘
  WireGuard VPN            │ 10.10.0.1 ↔ 10.10.0.2     │ WireGuard VPN
  (GLOBAL PG :5432,        │ + HTTPS :8443 fallback    │ (RU PG :5432,
   TG Alert Relay :9099)   ▼                           │  Loki :3100)
┌──────────────────────────────────────────────────────┴─────────────────┐
│ США Hot-Standby + Bot + GLOBAL DB — Даллас (38.180.136.10)             │
│ Ресурсы: 1 ГБ RAM (~400 MiB свободно) + 2 ГБ Swap / 20 ГБ SSD          │
│ • proxy (Caddy: :8443 tls internal + :443 резерв)                      │
│ • frontend + backend + redis (горячий резерв и узел под GeoDNS)        │
│ • bot (@PilgrimTravel_bot, RU+EN, Alerts, Weekly Digest, /chat_id)     │
│ • postgres (GLOBAL-шард, строго на 10.10.0.2:5432 внутри WireGuard)    │
│ • piligrim-grafana-tg-relay (10.10.0.2:9099 — алерты Grafana → TG)     │
│ • promtail-us + piligrim-edge-failover (systemd timer 60с, ALERT_ONLY) │
└────────────────────────────────────────────────────────────────────────┘
```

### Основные возможности
- **Поиск, агрегация и партнёрское ранжирование:** Travelpayouts / Aviasales Data API v3 (`TRAVELPAYOUTS_ENV=live`), адаптер **Яндекс Путешествий** (`ENABLE_YANDEX_TRAVEL`, `yandexTravelAdapter.js` — `auto`/`mock`/`live`, склейка дублей по `flightHash` и честное ранжирование нескольких поставщиков в `rankingService.js`, поддержка `affiliate_clid`/`vid`/`erid`/`ya.cc`), опциональные партнёрские переходы **Купибилет** (`ENABLE_KUPIBILET`, `cpa.kupibilet.ru`) и **Trip.com** (`ENABLE_TRIP_COM`, Travelpayouts `tp.media`) с трекингом `/go/:token`, White Label `tickets.piligrim.io`, мульти-аэропортовые хабы, фильтры (время вылета, авиакомпании, пересадки, багаж, карты РФ/Global), полоса соседних дат ±3 дня, календарь цен на 6 месяцев, ~9 721 локация и 1 184 авиакомпании с автоисправлением раскладки `EN↔RU`.
- **Витрина, каталог 58 направлений и «Самые выгодные сегодня!»:** на главной — отдельный 8-карточный блок **«Самые выгодные авиабилеты сегодня!»** (`category: 'deals'`, без пересечений с остальными блоками, с живыми минимальными ценами из календаря), а также **Популярные (21)**, **Экзотические (11)** и **Восточная и Юго-Восточная Азия (18)** с региональными вылетами из **СПб (`LED`), Сочи (`AER`), Екатеринбурга (`SVX`), Казани (`KZN`), Новосибирска (`OVB`), Владивостока (`VVO`), Хабаровска (`KHV`) и Якутска (`YKS`)**.
- **Мультиязычность (RU + EN-GB) и валюты:** переключение языка `RU | EN` в шапке и боте (`/lang`), полный перевод интерфейса и всех 58 направлений на британский английский (`en-GB`), `hreflang`, валюты **`RUB` / `USD` / `EUR` / `GBP`** на живых курсах ЦБ РФ (`GET /api/v1/rates`).
- **Визуал, новогодняя тема и юридическая чистота графики:** японская редакционная тема *Washi & Aizome*, автоматические слоты под заказную графику `frontend/public/art/` (включая `categories/deals.webp` и региональные маршруты), динамические OpenGraph PNG-превью 1200×630 (`/og`, DejaVu Sans, палитра под `deals`), авторские SVG-бейджи авиакомпаний (+ опция `ENABLE_PARTNER_AIRLINE_LOGOS=true`), отключаемое новогоднее оформление (`ENABLE_NEW_YEAR_THEME=true|false`: мини-снеговик SVG в логотипе + лёгкий CSS-снег без внешних CDN).
- **Антидорвей и SEO:** 58 кураторских SSR-страниц `/flights/[slug]` и `/en/flights/[slug]`, строгий `404` для чужих URL, `noindex, nofollow` на `/search`, `/alerts`, `/go/:token`, JSON-LD, двуязычный `sitemap.xml` (**132 URL** с `hreflang`), `robots.txt`.
- **Telegram-бот, подписки и еженедельный автопостинг:** единая база `price_alerts` между `@PilgrimTravel_bot` и Telegram Mini App (`/alerts`, `X-Telegram-Init-Data` `HMAC-SHA256`), кнопка **`📤 Поделиться`** в выдаче и постах, еженедельный автопостинг **«Самые лучшие цены недели»** (`DIGEST_TARGETS` / `DIGEST_CHANNEL_ID` — до 5 постов по категориям сразу в несколько публичных/приватных каналов, групп и веток-форумов, с кнопками «🔔 Следить за ценой», «🔎 Смотреть календарь» и «📤 Поделиться»), админ-команды `/digest_preview`, `/digest_publish` и `/chat_id`.
- **Комплаенс РФ (152-ФЗ, 149-ФЗ):**
  - 100% РФ веб- и Mini App-трафика (`IP`, `X-Telegram-Init-Data`, `Redis`, `piligrim-postgres-ru`, `Loki`, Яндекс Метрика, почта `support@piligrim.io` на REG.RU) обрабатывается и хранится в РФ (Москва); действует `STRICT_RU_LOCALIZATION=true`.
  - Отдельная страница согласия [`/consent`](/consent) (`/en/consent`, ст. 9 152-ФЗ), полная редакция [`/privacy`](/privacy) (таблица РКН по ст. 18.1, сроки 10/7/30 дней), [`/contacts`](/contacts) с реквизитами оператора из runtime `.env` (`OPERATOR_NAME`, `OPERATOR_INN`, `PRIVACY_EMAIL`), [`/analytics`](/analytics) с управляемым cookie-баннером (Яндекс Метрика `115235337` не грузится до клика «Принять»), [`/terms`](/terms) (ст. 10.2-2 149-ФЗ).
  - Явное согласие до записи в БД в боте и чекбокс в Mini App (`consent_accepted_at`, `consent_version`), отказ от хранения `username`, мгновенное удаление всех данных командой `/delete_me` и кнопкой в `/alerts` (`DELETE /api/v1/users/me`), суточная автоочистка истёкших подписок (`>7д`) и счётчиков (`>30д`).
- **Наблюдаемость и алерты:** структурированные NDJSON-логи (с редактированием ПД/секретов `sanitizeLogFields`), централизованный `Grafana + Loki` (`https://logs.piligrim.io`, хранение 14 дней), живые метрики поисков (SSE + POST), кликов и ошибок, 4 правила алертов с доставкой в Telegram через WireGuard-ретранслятор (`10.10.0.2:9099`).

---

## Операционная документация и инструкции (Runbooks)

| Документ | Назначение |
| :--- | :--- |
| [edge-proxy/MOSCOW_FULLSTACK.md](./edge-proxy/MOSCOW_FULLSTACK.md) | **Основная боевая схема (Вариант 3 Active-Active):** локальный `frontend + backend + redis` в Москве, `nginx.local.conf`, `WG_US_IP=10.10.0.2` и 5-секундный откат |
| [edge-proxy/README.md](./edge-proxy/README.md) | Базовая настройка московского Edge-прокси (`194.58.90.227`), боевые `curl`-тесты и автодеплой из CI |
| [edge-proxy/WIREGUARD_RU_DB.md](./edge-proxy/WIREGUARD_RU_DB.md) | Настройка WireGuard `10.10.0.1 ↔ 10.10.0.2`, `piligrim-postgres-ru`, `STRICT_RU_LOCALIZATION`, аудит БД и диагностика туннеля |
| [ops/monitoring/README.md](./ops/monitoring/README.md) | `Grafana + Loki + Promtail` (`https://logs.piligrim.io`), 1 ГБ swap, **алерты Grafana → Telegram по WireGuard (`10.10.0.2:9099`)**, LogQL-запросы |
| [ops/edge-failover/README.md](./ops/edge-failover/README.md) | Ежеминутный health-check Edge (`systemd timer`), Telegram-алерты и ручной/автоматический DNS-failover |
| [.env.example](./.env.example) | Полный справочник переменных окружения (`OPERATOR_*`, `ENABLE_YANDEX_TRAVEL`, `ENABLE_KUPIBILET`, `ENABLE_TRIP_COM`, `ENABLE_NEW_YEAR_THEME`, `DIGEST_TARGETS`, `WG_US_IP`) |

### Расположение `.env` файлов на боевых серверах
- **Москва (`194.58.90.227`):**
  - Приложение (`backend + frontend + redis`): `/opt/piligrim-edge/repo/edge-proxy/.env.moscow-app`
  - Прокси (`edge-caddy` / `edge-nginx`): `/opt/piligrim-edge/repo/edge-proxy/.env`
  - RU-шард БД: `/opt/piligrim-edge/repo/edge-proxy/.env.postgres-ru`
  - Мониторинг (`Grafana + Loki`): `/opt/piligrim-edge/repo/ops/monitoring/.env`
- **США (`38.180.136.10`):**
  - Приложение (`backend + frontend + bot + postgres`): `/opt/piligrim-vps/.env`
  - Ретранслятор алертов Grafana → Telegram: `/opt/piligrim-monitoring/relay.env`
  - Edge-failover: `/opt/piligrim-failover/failover.env`

---

## Структура репозитория

- `backend/` — Express API, Travelpayouts / Яндекс Путешествия (`yandexTravelAdapter.js`) / Amadeus, `rankingService.js` (склейка дублей и мульти-провайдерное ранжирование), `partnerComparisons.js` (Яндекс + Купибилет + Trip.com), `dbRouter.js` (RU/GLOBAL + `STRICT_RU_LOCALIZATION`), `userPrefsService.js` (согласия, `/delete_me`, автоочистка), `utils/logger.js` (NDJSON + редактирование ПД), `GET /api/v1/rates`, `/go/:token`, тесты (`npm test`).
- `frontend/` — Next.js 15 App Router SSR (RU + EN-GB) и Telegram Mini App, тема *Washi & Aizome*, 58 маршрутов (`routesCatalog.js` + `regionalAndDealsRoutes.js`), блок «Самые выгодные сегодня!», `NewYearSnow` + снеговик в `Header`, `/og`, `/consent`, `/privacy`, `/analytics`, `PriceAlertWidget`, `AlertsCabinetClient`, тесты (`npm test`).
- `bot/` — двуязычный Telegram-бот `grammY` (`@PilgrimTravel_bot`), согласие по ст. 9 152-ФЗ, `/delete_me`, Личный кабинет подписок, еженедельный мульти-канальный дайджест `weeklyDigest.js` (`/digest_preview`, `/digest_publish`, `/chat_id`), тесты (`npm test`).
- `proxy/` — Caddyfile для Origin VPS (`38.180.136.10`: `:8443 tls internal` + `:443`).
- `edge-proxy/` — `edge-caddy`, `edge-nginx` (`nginx.conf` + `nginx.local.conf`), `docker-compose.moscow-app.yml`, `docker-compose.postgres-ru.yml`.
- `ops/monitoring/` — `Loki`, `Grafana` (дашборд `piligrim-overview.json` + 4 правила алертов), `Promtail` (Москва/США) и `grafana-tg-relay.mjs`.
- `ops/edge-failover/` — автономный мониторинг доступности Edge + заготовка DNS-failover.
- `.github/workflows/ci.yml` — CI/CD: lint + тесты + сборка образов в GHCR + **автодеплой обоих VPS** (США + Москва по общему `VPS_SSH_KEY`) + автосброс HTML-кэша на Москве.

---

## Локальная проверка перед PR

```bash
cd backend && npm run lint && npm test
cd ../bot && npm run lint && npm test
cd ../frontend && npm run lint && npm test && NEXT_TELEMETRY_DISABLED=1 npm run build
node --test ops/monitoring/grafana-tg-relay.test.mjs
```

Все изменения вносятся через feature/fix/docs-ветки → Pull Request в `main` → зелёный CI → **Squash and merge**.
