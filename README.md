# Piligrim Flights (`piligrim.io`)

Независимый мультиязычный (**RU + EN-GB**) метапоисковик авиабилетов с веб-витриной (Next.js 15 SSR), Telegram-ботом и Telegram Mini App (`@PilgrimTravel_bot`), построенный по антидорвейным принципам партнёрского комплаенса и требованиям 152-ФЗ / 149-ФЗ.

- **Боевой сайт (RU):** https://piligrim.io (`www.piligrim.io` → `301` → `piligrim.io`)
- **Английская версия (EN-GB):** https://piligrim.io/en
- **White Label (живой поиск):** https://tickets.piligrim.io
- **Telegram-бот и Mini App:** https://t.me/PilgrimTravel_bot

---

## Архитектура продакшена

Двухуровневая схема (**Вариант B — РФ Edge-прокси + Global Origin**):

```text
Пользователи (РФ / СНГ / Европа / Мир / Веб / Telegram Mini App)
        │ HTTPS (TLS 1.3 / HTTP/2, без HTTP/3 QUIC для стабильности в РФ)
        ▼
┌──────────────────────────────────────────────────────────┐
│ Edge VPS — Москва Reg.cloud (msk-reg-1, 194.58.90.227)   │
│ • edge-caddy: авто-SSL Let's Encrypt (protocols h1 h2)   │
│ • edge-nginx: дисковый кэш /_next/static/* (30д),        │
│   /og (24ч), 86 SEO-страниц RU+EN (15м, TTFB 3–10 мс РФ),│
│   keepalive 32 до Origin, SSE и /search|/alerts без кэша │
└──────────────────────────┬───────────────────────────────┘
                           │ HTTPS keepalive + X-Forwarded-For
                           ▼
┌──────────────────────────────────────────────────────────┐
│ Origin VPS — США (38.180.136.10)                         │
│ • proxy (Caddy + trusted_proxies 194.58.90.227/32)       │
│ • frontend (Next.js 15 SSR, RU + EN-GB, /og PNG 1200×630)│
│ • backend (Express, SSE, /api/v1/rates, /go/:token)      │
│ • bot (@PilgrimTravel_bot + Price Alerts)                │
│ • PostgreSQL 16 (users, partner_clicks,                  │
│   user_daily_usage, price_alerts)                        │
│ • Redis 7 (кэш поисков, календаря, курсов ЦБ РФ)         │
└──────────────────────────────────────────────────────────┘
```

### Основные возможности
- **Поиск, агрегация и UX:** Travelpayouts / Aviasales Data API v3 (`TRAVELPAYOUTS_ENV=live`), мульти-аэропортовые хабы, многоисточниковая выдача односторонних рейсов, White Label `tickets.piligrim.io`, блок «Недавние поиски» (`localStorage`), фильтры по времени вылета (утро/день/вечер/ночь), авиакомпаниям, пересадкам, багажу и оплате картами РФ/Global, полоса соседних дат ±3 дня, календарь цен на 6 месяцев с интерактивным графиком динамики, ~9 720 локаций и 1 183 авиакомпании с автоисправлением раскладки `EN↔RU`.
- **Мультиязычность (RU + EN-GB) и валюты:** переключение языка `RU | EN` в шапке (веб, мобилка, Mini App) с сохранением пути и query-параметров, полный перевод интерфейса и всех 36 направлений на британский английский (`<html lang="en-GB">`, `og:locale: en_GB`), `hreflang` (`ru`, `en`, `x-default`), переключатель валюты отображения **`RUB` (по умолчанию) / `USD` / `EUR` / `GBP`** на живых курсах ЦБ РФ (`GET /api/v1/rates`).
- **Визуал и юридическая чистота графики:** динамические OpenGraph PNG-превью 1200×630 (`/og`, шрифт DejaVu Sans с открытой лицензией) для главной, каталога и всех 36 направлений на RU и EN; 100% авторские SVG-бейджи авиакомпаний по IATA-кодам (с опциональным переключением на официальный партнёрский CDN Travelpayouts `pics.avs.io` через `ENABLE_PARTNER_AIRLINE_LOGOS=true`); директория `frontend/public/` готова к будущему заказному редизайну в японском стиле.
- **Антидорвей и SEO:** 36 кураторских SSR-страниц `/flights/[slug]` и `/en/flights/[slug]` (15 популярных + 8 экзотических + 13 Восточная и ЮВА), строгий `404` для чужих URL, `noindex, nofollow` на `/search`, `/en/search`, `/alerts`, `/en/alerts`, `X-Robots-Tag: noindex, nofollow` + `Cache-Control: no-store` на `/go/:token`, `rel="nofollow sponsored noopener noreferrer"`, JSON-LD (`Organization`, `WebSite`, `BreadcrumbList`, `ItemList`, `FAQPage`), двуязычный `sitemap.xml` (86 URL с `hreflang`), `robots.txt`, условная загрузка Telegram SDK без блокировки веб-рендеринга.
- **Подписки на снижение цен:** единая база `price_alerts` между `@PilgrimTravel_bot` и Telegram Mini App (`/alerts`), криптографическая защита `/api/v1/alerts` через `X-Telegram-Init-Data` (`HMAC-SHA256`) и `X-Internal-Token` для бота, deep-link с веба в бота (`/start alert_...`).
- **Аналитика и комплаенс РФ (152-ФЗ, 149-ФЗ):** Яндекс Метрика (`YANDEX_METRIKA_ID`, цели `flight_search`, `partner_clickout`, `whitelabel_clickout`, `alert_created`) с **управляемым баннером согласия на cookie/аналитику**, отдельная страница [Сбор аналитики и cookie](/analytics) (`/en/analytics`) со ссылкой в футере и мгновенным отзывом согласия, обновлённая политика обработки ПД (`/privacy`, 152-ФЗ) и раскрытие алгоритма ранжирования «Оптимальные» (`/terms`, ст. 10.2-2 149-ФЗ).

---

## Структура репозитория

- `backend/` — Node.js Express API, адаптеры Travelpayouts / Amadeus, `GET /api/v1/rates` (ЦБ РФ), трекер `/go/:token`, HMAC-SHA256 проверка `initData`, тесты (`npm test`).
- `frontend/` — Next.js 15 App Router SSR-витрина (RU + EN-GB) и Telegram Mini App, каталог 36 маршрутов, генератор `/og`, `CurrencyProvider`, `AirlineLogo`, 152-ФЗ cookie-согласие, тесты (`npm test`).
- `bot/` — Telegram-бот `grammY` (`@PilgrimTravel_bot`), Личный кабинет подписок, фоновый планировщик уведомлений, тесты (`npm test`).
- `proxy/` — Caddyfile для Origin VPS (`38.180.136.10`).
- `edge-proxy/` — кэширующий Edge-прокси для РФ VPS (`194.58.90.227`) + подробные команды функциональных и боевых проверок (см. [edge-proxy/README.md](./edge-proxy/README.md)).
- `tests/` — интеграционные Python-тесты (`pytest`).
- `.github/workflows/ci.yml` — CI/CD пайплайн: lint + unit/integration tests + сборка образов в GHCR + автодеплой на Origin VPS + автоматический сброс HTML-кэша на Edge VPS (`EDGE_VPS_*` секреты).

---

## Локальная проверка перед PR

```bash
cd backend && npm run lint && npm test
cd ../bot && npm run lint && npm test
cd ../frontend && npm run lint && npm test && NEXT_TELEMETRY_DISABLED=1 npm run build
```

Все изменения вносятся через feature/fix-ветки → Pull Request в `main` → зелёный CI → **Squash and merge**.
Все переменные окружения задокументированы в [.env.example](./.env.example).
