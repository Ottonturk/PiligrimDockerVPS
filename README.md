# Piligrim Flights (`piligrim.io`)

Независимый метапоисковик авиабилетов с веб-витриной (Next.js 15 SSR), Telegram-ботом и Telegram Mini App (`@PilgrimTravel_bot`), построенный по антидорвейным принципам партнёрского комплаенса.

- **Боевой сайт:** https://piligrim.io (`www.piligrim.io` → `301` → `piligrim.io`)
- **White Label (живой поиск):** https://tickets.piligrim.io
- **Telegram-бот и Mini App:** https://t.me/PilgrimTravel_bot

---

## Архитектура продакшена

Двухуровневая схема (**Вариант B — СНГ Edge-прокси + Global Origin**):

```text
Пользователи (СНГ / Европа / Веб / Telegram Mini App)
        │ HTTPS (TLS 1.3 / HTTP/2 / HTTP/3)
        ▼
┌──────────────────────────────────────────────┐
│ Edge VPS — Москва Reg.cloud (msk-reg-1, 194.58.90.227) │
│ • edge-caddy: авто-SSL Let's Encrypt (TCP h1/h2)       │
│ • edge-nginx: дисковый кэш статики и 36 SEO  │
│   страниц (TTFB 6–90 мс по СНГ и Европе),    │
│   keepalive 32 до Origin, SSE без буфера     │
└──────────────────────┬───────────────────────┘
                       │ HTTPS keepalive + X-Forwarded-For
                       ▼
┌──────────────────────────────────────────────┐
│ Origin VPS — США (38.180.136.10)             │
│ • proxy (Caddy + trusted_proxies)            │
│ • frontend (Next.js 15 SSR, 36 маршрутов)    │
│ • backend (Express, SSE, трекер /go/:token)  │
│ • bot (@PilgrimTravel_bot + Price Alerts)    │
│ • PostgreSQL 16 (users, partner_clicks,      │
│   user_daily_usage, price_alerts)            │
│ • Redis 7 (кэш поисков, календаря, ЦБ РФ)    │
└──────────────────────────────────────────────┘
```

### Основные возможности
- **Поиск и агрегация:** Travelpayouts / Aviasales Data API v3 (`TRAVELPAYOUTS_ENV=live`), мульти-аэропортовые хабы, многоисточниковая выдача односторонних рейсов, White Label `tickets.piligrim.io`, полоса соседних дат ±3 дня, календарь цен на 6 месяцев, курсы ЦБ РФ (кэш 12 ч), полный русскоязычный справочник мира (~9 720 локаций, 1 183 авиакомпании) с автоисправлением раскладки `EN↔RU`.
- **Антидорвей и SEO:** 36 кураторских SSR-страниц `/flights/[slug]` (15 популярных + 8 экзотических + 13 Восточная и ЮВА), строгий `404` для чужих URL, `noindex, nofollow` на `/search` и `/alerts`, `X-Robots-Tag: noindex, nofollow` + `Cache-Control: no-store` на `/go/:token`, `rel="nofollow sponsored noopener noreferrer"`, JSON-LD (`Organization`, `WebSite`, `BreadcrumbList`, `ItemList`, `FAQPage`), динамические `robots.txt` и `sitemap.xml`, страницы доверия (`/about`, `/privacy`, `/terms`, `/contacts`), условная загрузка Telegram SDK без блокировки веб-рендеринга.
- **Подписки на снижение цен:** единая база `price_alerts` между `@PilgrimTravel_bot` и Telegram Mini App (`/alerts`), защита `/api/v1/alerts` через криптографическую подпись `X-Telegram-Init-Data` (`HMAC-SHA256`) и `X-Internal-Token` для бота, deep-link с веб-сайта в бота (`/start alert_...`).
- **Аналитика:** Яндекс Метрика (`YANDEX_METRIKA_ID`, SPA-хиты и цели `flight_search`, `partner_clickout`, `whitelabel_clickout`, `alert_created`) и runtime-верификация Яндекс Вебмастера / Google Search Console без пересборки Docker-образа.

---

## Структура репозитория

- `backend/` — Node.js Express API, адаптеры Travelpayouts / Amadeus, трекер `/go/:token`, HMAC-SHA256 проверка `initData`, тесты (`npm test`).
- `frontend/` — Next.js 15 App Router SSR-витрина и Telegram Mini App, каталог 36 маршрутов, SEO/JSON-LD, тесты (`npm test`).
- `bot/` — Telegram-бот `grammY` (`@PilgrimTravel_bot`), Личный кабинет подписок, фоновый планировщик уведомлений, тесты (`npm test`).
- `proxy/` — Caddyfile для Origin VPS (`38.180.136.10`).
- `edge-proxy/` — кэширующий Edge-прокси для РФ/СНГ VPS (`194.58.90.227`) + подробные команды функциональных и боевых проверок (см. [edge-proxy/README.md](./edge-proxy/README.md)).
- `tests/` — интеграционные Python-тесты (`pytest`).
- `.github/workflows/ci.yml` — CI/CD пайплайн (lint + unit/integration tests + сборка образов в GHCR + автодеплой на Origin VPS).

---

## Локальная проверка перед PR

```bash
cd backend && npm run lint && npm test
cd ../bot && npm run lint && npm test
cd ../frontend && npm run lint && npm test && NEXT_TELEMETRY_DISABLED=1 npm run build
```

Все изменения вносятся через feature/fix-ветки → Pull Request в `main` → зелёный CI → **Squash and merge**.
Все переменные окружения задокументированы в [.env.example](./.env.example).
