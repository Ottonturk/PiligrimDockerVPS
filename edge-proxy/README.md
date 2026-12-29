# Piligrim CIS Edge Proxy (Москва Reg.cloud `194.58.90.227` → Origin США `38.180.136.10:8443`)

Кэширующий Edge-прокси (Вариант B): терминирует HTTPS в Москве (`msk-reg-1`, чистый российский RIPE IPv4 REG.RU, `protocols h1 h2`), кэширует статику `/_next/static/*` (30д), динамические OpenGraph-превью `/og?...` (24ч) и публичные SEO-страницы на RU и EN (`/`, `/en`, `/flights`, `/flights/[slug]`, `/en/flights/[slug]`, `/about`, `/contacts`, `/privacy`, `/analytics`, `/terms`, `robots.txt`, `sitemap.xml`) на диске, пишет структурированные JSON access-логи в Loki, а динамику (`/api/*`, SSE `/api/v1/search/stream`, `/go/*`, `/search`, `/alerts`, `/en/search`, `/en/alerts`) пробрасывает по прогретому `keepalive`-соединению к внутреннему порту origin **`38.180.136.10:8443`** (`tls internal`) с передачей реального IP пользователя (`X-Forwarded-For`).

> **Почему upstream работает через порт `:8443` (`tls internal`), а не `:443`?**
> Пока DNS `piligrim.io` указывает на московский Edge (`194.58.90.227`), Caddy на Origin (`38.180.136.10`) не может проходить Let's Encrypt HTTP-01 challenge напрямую. Выделенный порт `:8443` с `tls internal` полностью исключает 502 / `SSL alert 80` при перезапуске Origin или сбросе volume `caddy_data`. Дополнительные внутренние домены (например, `logs.piligrim.io` для Grafana) подключаются через файлы `edge-proxy/extra/*.caddy` (в `.gitignore`).

---

## 1. Установка Docker и первичный запуск (`194.58.90.227`, Ubuntu 22.04/24.04)

```bash
curl -fsSL https://get.docker.com | sh
docker --version && docker compose version

mkdir -p /opt/piligrim-edge && cd /opt/piligrim-edge
git clone https://github.com/Ottonturk/PiligrimDockerVPS.git repo
cd repo/edge-proxy
docker compose up -d
docker compose ps
```

Убедитесь, что открыты порты `80/tcp`, `443/tcp` и `443/udp`.

---

## 2. Функциональная проверка на тестовом поддомене (`edge.piligrim.io`)

Тестовый поддомен `edge.piligrim.io` использует конфиг `Caddyfile` и автоматически добавляет `X-Robots-Tag: noindex, nofollow`, чтобы исключить дубли в поиске.

```bash
# 1. Проверка DNS и доступности самого Edge-узла
dig +short A edge.piligrim.io
curl -i https://edge.piligrim.io/_edge/health

# 2. Главная страница: 1-й запрос MISS, 2-й запрос HIT (~65 КБ HTML)
curl -sS -o /dev/null -D - --compressed https://edge.piligrim.io/ | grep -iE "^http/|^x-edge-|^x-robots-|^content-type:"
curl -sS -o /dev/null -D - --compressed https://edge.piligrim.io/ | grep -iE "^http/|^x-edge-|^x-robots-|^content-type:"

# 3. SSR-страница направления: 1-й запрос MISS, 2-й запрос HIT (~72 КБ HTML)
curl -sS -o /dev/null -D - --compressed https://edge.piligrim.io/flights/mow-ist | grep -iE "^http/|^x-edge-|^content-type:"
curl -sS -o /dev/null -D - --compressed https://edge.piligrim.io/flights/mow-ist | grep -iE "^http/|^x-edge-|^content-type:"

# 4. Антидорвейный строгий 404 (не должен кэшироваться как 200)
curl -sSI https://edge.piligrim.io/flights/fake-route | grep -iE "^http/|^x-edge-"

# 5. API health (без кэша Edge: X-Edge-Cache отсутствует)
curl -sS -i https://edge.piligrim.io/api/health | head -n 15

# 6. Защита подписок initData (поддельный X-Telegram-User-Id обязан вернуть 401)
curl -sS -i -H "X-Telegram-User-Id: 12345" https://edge.piligrim.io/api/v1/alerts

# 7. Живой SSE-стриминг без буферизации (должны прийти event: partial и event: done)
curl -sS -i -N "https://edge.piligrim.io/api/v1/search/stream?origin=MOW&destination=IST&departureDate=2027-07-15" | head -n 25
```

---

## 3. Переключение боевого домена `piligrim.io`

1. На VPS в Москве (`194.58.90.227`) переключите `edge-caddy` на боевой конфиг `Caddyfile.prod`:
   ```bash
   cd /opt/piligrim-edge/repo/edge-proxy
   echo "EDGE_CADDYFILE=./Caddyfile.prod" > .env
   docker compose up -d --force-recreate edge-caddy
   sleep 8 && docker compose logs --tail=25 edge-caddy
   ```
2. В панели DNS **reg.ru** обновите 2 `A`-записи:
   - `@` (`piligrim.io`) → `194.58.90.227`
   - `www` (`www.piligrim.io`) → `194.58.90.227`
   *(Запись `tickets.piligrim.io` для White Label не меняется.)*

---

## 4. Боевая проверка продакшена (`https://piligrim.io`)

```bash
# 1. Проверка DNS всех хостов
dig +short A piligrim.io www.piligrim.io edge.piligrim.io tickets.piligrim.io

# 2. Редирект www -> piligrim.io (301 Permanent)
curl -sSI https://www.piligrim.io/ | grep -iE "^http/|^location:"

# 3. Главная страница: HTTP/2 200, X-Edge-Node: msk-reg-1, X-Edge-Cache: HIT, БЕЗ X-Robots-Tag: noindex!
curl -sS -o /dev/null -D - --compressed -w "code=%{http_code} size=%{size_download} ttfb=%{time_starttransfer}s total=%{time_total}s\n" https://piligrim.io/ | grep -iE "^http/|^x-edge-|^x-robots-|^code="

# 4. Проверка наличия бренда и счётчика Яндекс Метрики в HTML
curl -sS --compressed https://piligrim.io/ | grep -oE "Piligrim Flights|115235337" | sort -u

# 5. SSR-страница направления (HIT, без noindex) и честный 404
curl -sS -o /dev/null -D - --compressed https://piligrim.io/flights/mow-ist | grep -iE "^http/|^x-edge-|^x-robots-"
curl -sSI https://piligrim.io/flights/fake-route | grep -iE "^http/|^x-edge-"

# 6. Технические SEO-файлы (robots.txt, sitemap.xml, icon.svg)
curl -sS https://piligrim.io/robots.txt
curl -sSI https://piligrim.io/sitemap.xml | grep -iE "^http/|^x-edge-"
curl -sSI https://piligrim.io/icon.svg | grep -iE "^http/|^x-edge-"

# 7. API health и защита /api/v1/alerts (401 + X-Robots-Tag: noindex, nofollow, без кэша)
curl -sS -i https://piligrim.io/api/health | head -n 15
curl -sS -i -H "X-Telegram-User-Id: 12345" https://piligrim.io/api/v1/alerts

# 8. Живой SSE-стрим поиска
curl -sS -i -N "https://piligrim.io/api/v1/search/stream?origin=MOW&destination=IST&departureDate=2027-07-15" | head -n 25

# 9. POST-поиск + проверка 302-редиректа /go/:token (noindex, no-store, White Label / Aviasales)
REDIRECT_URL=$(curl -sS -X POST https://piligrim.io/api/v1/search \
  -H "Content-Type: application/json" \
  -d '{"origin":"MOW","destination":"IST","departureDate":"2027-07-15","sortBy":"price_asc"}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('liveSearchRedirectUrl') or d['items'][0]['offers'][0]['redirectUrl'])")
echo "Redirect URL: $REDIRECT_URL"
curl -sSI "$REDIRECT_URL" | grep -iE "^http/|^location:|^x-robots-|^cache-control:|^x-edge-"
```

---

## 5. Результаты боевых замеров скорости (`piligrim.io`: Edge Москва `msk-reg-1`, `194.58.90.227`)

| Регион / Город | Главная `/` (кэш HIT) | `/flights/mow-ist` (кэш HIT) | TTFB сейчас |
| :--- | :--- | :--- | :--- |
| **Россия — Москва** | **68–77 мс** | **18–21 мс** | **3–4 мс** |
| **Россия — Санкт-Петербург** | **84 мс** | **~30 мс** | **10 мс** |
| **Россия — Новосибирск / Сибирь** | **304–425 мс** | **~220 мс** | **53–76 мс** |
| **Азербайджан (Баку)** | **495 мс** | **~340 мс** | **85 мс** |
| **Европа (Франкфурт / Амстердам)** | **216–217 мс** | **~160 мс** | **42 мс** |

*(Проверка доступности: 34/34 узлов в РФ с 0% потерь без VPN и 22/23 глобальных узлов, включая 4/4 городов США.)*

---

## 6. Обслуживание, обновление конфигов и быстрый откат

### Автоматическое обновление и сброс кэша Москвы из GitHub Actions CI
После каждого деплоя в `main` пайплайн `.github/workflows/ci.yml` обновляет локальные контейнеры `backend`/`frontend` на Москве (при наличии `.env.moscow-app`, Вариант 3) и очищает HTML-кэш `/var/cache/nginx/pages/*` на `194.58.90.227`. Для работы достаточно:
- `EDGE_VPS_HOST` = `194.58.90.227`
- `EDGE_VPS_USER` = `root` (опционально, по умолчанию `root`)
- Добавить публичную часть рабочего `VPS_SSH_KEY` в `/root/.ssh/authorized_keys` на `194.58.90.227` (секрет `EDGE_VPS_SSH_KEY` можно не создавать — CI автоматически использует `VPS_SSH_KEY`).

### Обновить конфиг `edge-proxy` с GitHub и очистить кэш вручную
```bash
cd /opt/piligrim-edge/repo
git pull origin main
cd edge-proxy
docker compose exec edge-nginx sh -c "rm -rf /var/cache/nginx/pages/* /var/cache/nginx/static/*"
docker compose up -d --force-recreate edge-nginx
```

### Быстрый откат (1 минута)
В панели **reg.ru** верните `A`-записи `@` и `www` обратно на **`38.180.136.10`** — origin VPS продолжает работать 24/7 на порту `:443` со всеми данными (при возврате DNS Let's Encrypt на Origin автоматически обновит сертификат).

### Связанные инструкции
- **Основной режим (Вариант 3 — локальный стек на Москве):** [MOSCOW_FULLSTACK.md](./MOSCOW_FULLSTACK.md)
- RU-шард PostgreSQL + WireGuard: [WIREGUARD_RU_DB.md](./WIREGUARD_RU_DB.md)
- Централизованные логи и алерты Grafana + Loki: [../ops/monitoring/README.md](../ops/monitoring/README.md)
- Мониторинг Edge и DNS-failover: [../ops/edge-failover/README.md](../ops/edge-failover/README.md)
