# Piligrim Flights (`piligrim.io`)

Независимый мультиязычный (**RU + EN-GB**) метапоисковик авиабилетов с веб-витриной (Next.js 15 SSR в японской редакционной эстетике *Washi & Aizome*), двуязычным Telegram-ботом и Telegram Mini App (`@PilgrimTravel_bot`), построенный по антидорвейным принципам партнёрского комплаенса и требованиям **152-ФЗ** и **149-ФЗ**.

- **Боевой сайт (RU):** https://piligrim.io (`www.piligrim.io` → `301` → `piligrim.io`)
- **Английская версия (EN-GB):** https://piligrim.io/en
- **White Label (живой поиск):** https://tickets.piligrim.io
- **Telegram-бот и Mini App:** https://t.me/PilgrimTravel_bot
- **Мониторинг и централизованные логи (Grafana + Loki):** https://logs.piligrim.io *(закрыт паролем, `noindex`)*

---

## Архитектура продакшена

Двухуровневая геораспределённая схема (**Edge РФ + RU-шард БД + Мониторинг в Москве** ↔ **Origin + Bot + GLOBAL-шард в США**):

```text
Пользователи (РФ / СНГ / Европа / Мир / Веб / Telegram Mini App)
        │ HTTPS (TLS 1.3 / HTTP/2, без HTTP/3 QUIC для стабильности в РФ)
        ▼
┌────────────────────────────────────────────────────────────────────┐
│ Edge + RU DB + Monitoring VPS — Москва Reg.cloud (194.58.90.227)   │
│ Ресурсы: 2 ГБ RAM + 1 ГБ Swap / 20 ГБ SSD (msk-reg-1, AS197695)    │
│ • edge-caddy: авто-SSL Let's Encrypt (piligrim.io, logs.piligrim.io│
│   через edge-proxy/extra/*.caddy, protocols h1 h2)                 │
│ • edge-nginx: дисковый кэш /_next/static/* (30д), /og (24ч),       │
│   86 SEO-страниц RU+EN (15м, TTFB 3–10 мс РФ), JSON access-логи,   │
│   keepalive 32 до Origin :8443, SSE и /search|/alerts без кэша     │
│ • piligrim-postgres-ru (PostgreSQL 16, 10.10.0.1:5432 строго по    │
│   WireGuard): ПД граждан РФ (152-ФЗ ч. 5 ст. 18) + бэкапы cron 7д  │
│ • Grafana + Loki (10.10.0.1:3100, хранение 14д) + Promtail         │
└────────────────────────┬─────────────────────────▲─────────────────┘
  HTTPS :8443            │                         │ WireGuard VPN
  (tls internal,         │                         │ 10.10.0.2 ↔ 10.10.0.1
   keepalive + XFF)      ▼                         │ (PG RU :5432, Loki :3100)
┌──────────────────────────────────────────────────┴─────────────────┐
│ Origin + Bot + GLOBAL DB VPS — США Даллас (38.180.136.10)          │
│ Ресурсы: 1 ГБ RAM + 2 ГБ Swap / 20 ГБ SSD (AS58061)                │
│ • proxy (Caddy: :8443 tls internal для Edge + :443 резерв,         │
│   trusted_proxies 194.58.90.227/32)                                │
│ • frontend (Next.js 15 SSR, RU + EN-GB, /og PNG 1200×630)          │
│ • backend (Express, SSE, /api/v1/rates, /go/:token, dbRouter.js,   │
│   STRICT_RU_LOCALIZATION=true, circuit breaker 2.5с/30с, NDJSON)   │
│ • bot (@PilgrimTravel_bot, RU+EN, Price Alerts — в США, т.к.       │
│   api.telegram.org недоступен напрямую из московского ДЦ)          │
│ • PostgreSQL 16 (GLOBAL-шард, строго не-РФ пользователи) + Redis 7 │
│ • promtail-us (отправка Docker-логов и journald в Loki по WG)      │
│ • piligrim-edge-failover (systemd timer 60с, ALERT_ONLY=true)      │
└────────────────────────────────────────────────────────────────────┘
```

### Основные возможности
- **Поиск, агрегация и UX:** Travelpayouts / Aviasales Data API v3 (`TRAVELPAYOUTS_ENV=live`), мульти-аэропортовые хабы, многоисточниковая выдача односторонних рейсов, White Label `tickets.piligrim.io`, блок «Недавние поиски» (`localStorage`), фильтры по времени вылета (утро/день/вечер/ночь), авиакомпаниям, пересадкам, багажу и оплате картами РФ/Global, полоса соседних дат ±3 дня, календарь цен на 6 месяцев с интерактивным графиком динамики, ~9 720 локаций и 1 183 авиакомпании с автоисправлением раскладки `EN↔RU`.
- **Мультиязычность (RU + EN-GB) и валюты:** переключение языка `RU | EN` в шапке (веб, мобилка, Mini App) и в Telegram-боте (`/lang` + кнопка с сохранением в PostgreSQL `users.language`), полный перевод интерфейса и всех 36 направлений на британский английский (`<html lang="en-GB">`, `og:locale: en_GB`), `hreflang` (`ru`, `en`, `x-default`), переключатель валюты отображения **`RUB` (по умолчанию) / `USD` / `EUR` / `GBP`** на живых курсах ЦБ РФ (`GET /api/v1/rates`).
- **Визуал и юридическая чистота графики:** японская редакционная тема *Washi & Aizome* (`#f6f2ea`, `#13223a`, `#c93b32`, орнамент *Сэйгайха*, печать-*ханко*), автоматические слоты под заказную графику в `frontend/public/art/` (`hero.webp`, `categories/*.webp`, `routes/*.webp`), динамические OpenGraph PNG-превью 1200×630 (`/og`, шрифт DejaVu Sans с открытой лицензией), 100% авторские SVG-бейджи авиакомпаний по IATA-кодам (+ опциональный `ENABLE_PARTNER_AIRLINE_LOGOS=true` для `pics.avs.io`).
- **Антидорвей и SEO:** 36 кураторских SSR-страниц `/flights/[slug]` и `/en/flights/[slug]` (15 популярных + 8 экзотических + 13 Восточная и ЮВА), строгий `404` для чужих URL, `noindex, nofollow` на `/search`, `/en/search`, `/alerts`, `/en/alerts`, `X-Robots-Tag: noindex, nofollow` + `Cache-Control: no-store` на `/go/:token`, `rel="nofollow sponsored noopener noreferrer"`, JSON-LD (`Organization`, `WebSite`, `BreadcrumbList`, `ItemList`, `FAQPage`), двуязычный `sitemap.xml` (86 URL с `hreflang`), `robots.txt`.
- **Подписки на снижение цен:** единая логика `price_alerts` между `@PilgrimTravel_bot` и Telegram Mini App (`/alerts`), криптографическая защита `/api/v1/alerts` через `X-Telegram-Init-Data` (`HMAC-SHA256`) и `X-Internal-Token` для бота, deep-link с веба в бота (`/start alert_...`).
- **Локализация ПД и комплаенс РФ (152-ФЗ, 149-ФЗ):**
  - Региональное шардирование БД (`dbRouter.js`): RU-пользователи хранятся строго в московском `piligrim-postgres-ru`, зарубежные — в US `postgres`; действует `STRICT_RU_LOCALIZATION=true` (при недоступности RU-шарда ПД граждан РФ никогда не пишутся в американскую БД, `/alerts` отдаёт `503 RU_SHARD_UNAVAILABLE`, при этом поиск, календарь и редиректы работают 100%).
  - Яндекс Метрика (`115235337`, цели `flight_search`, `partner_clickout`, `whitelabel_clickout`, `alert_created`) запускается строго после согласия пользователя через cookie-баннер; есть страница `/analytics` (`/en/analytics`) с отзывом согласия, `/privacy` (152-ФЗ) и `/terms` (раскрытие алгоритма ранжирования по ст. 10.2-2 149-ФЗ).
- **Наблюдаемость и отказоустойчивость:** структурированные NDJSON-логи в `backend`, `bot`, `edge-nginx` и `piligrim-edge-failover` (с автоматическим редактированием ПД и секретов `sanitizeLogFields`), централизованный сбор в `Grafana + Loki` (`https://logs.piligrim.io`, хранение 14 дней), ежеминутный мониторинг Edge (`ops/edge-failover`) с алертами в Telegram.

---

## Операционная документация и инструкции (Runbooks)

| Документ | Назначение |
| :--- | :--- |
| [edge-proxy/README.md](./edge-proxy/README.md) | Развёртывание московского Edge-прокси (`194.58.90.227`), перевод трафика на `:8443`, боевые тесты `curl`, автосброс кэша из CI и аварийный откат |
| [edge-proxy/WIREGUARD_RU_DB.md](./edge-proxy/WIREGUARD_RU_DB.md) | Настройка WireGuard `10.10.0.1 ↔ 10.10.0.2`, московского `piligrim-postgres-ru`, миграция RU-данных, `STRICT_RU_LOCALIZATION`, бэкапы и диагностика туннеля |
| [ops/monitoring/README.md](./ops/monitoring/README.md) | Стек `Grafana + Loki + Promtail` (`https://logs.piligrim.io`), 1 ГБ swap, настройка агента `promtail-us`, проверка RAM и шпаргалка LogQL-запросов |
| [ops/edge-failover/README.md](./ops/edge-failover/README.md) | Ежеминутный health-check Edge (`systemd timer`), Telegram-алерты и ручной/автоматический DNS-failover на `38.180.136.10` |
| [.env.example](./.env.example) | Полный справочник переменных окружения продакшена и разработки |

---

## Структура репозитория

- `backend/` — Node.js Express API, адаптеры Travelpayouts / Amadeus, `dbRouter.js` (RU/GLOBAL шардирование + circuit breaker), `utils/logger.js` (NDJSON + редактирование ПД), `scripts/migrate-ru-shard.mjs`, `GET /api/v1/rates`, `/go/:token`, HMAC-SHA256 `initData`, тесты (`npm test`).
- `frontend/` — Next.js 15 App Router SSR-витрина (RU + EN-GB) и Telegram Mini App, японская тема *Washi & Aizome*, `public/art/` слоты, каталог 36 маршрутов, `/og`, `CurrencyProvider`, `AirlineLogo`, 152-ФЗ cookie-согласие, тесты (`npm test`).
- `bot/` — двуязычный Telegram-бот `grammY` (`@PilgrimTravel_bot`), Личный кабинет подписок, планировщик уведомлений, `logger.js`, тесты (`npm test`).
- `proxy/` — Caddyfile для Origin VPS (`38.180.136.10`: внутренний `:8443` с `tls internal` + резервный `:443`).
- `edge-proxy/` — кэширующий Edge-прокси (`edge-caddy`, `edge-nginx`, `extra/*.caddy`) + `docker-compose.postgres-ru.yml` для Москвы (`194.58.90.227`).
- `ops/monitoring/` — `Loki`, `Grafana` (с преднастроенным дашбордом `piligrim-overview.json`), `Promtail` для Москвы и США.
- `ops/edge-failover/` — автономный мониторинг доступности Edge + заготовка DNS-failover.
- `tests/` — интеграционные Python-тесты (`pytest`).
- `.github/workflows/ci.yml` — CI/CD пайплайн: lint + тесты + сборка образов в GHCR + автодеплой на Origin VPS + автосброс HTML-кэша на Edge VPS (`EDGE_VPS_*`).

---

## Локальная проверка перед PR

```bash
cd backend && npm run lint && npm test
cd ../bot && npm run lint && npm test
cd ../frontend && npm run lint && npm test && NEXT_TELEMETRY_DISABLED=1 npm run build
```

Все изменения вносятся через feature/fix/docs-ветки → Pull Request в `main` → зелёный CI → **Squash and merge**.
