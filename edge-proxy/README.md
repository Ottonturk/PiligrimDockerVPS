# Piligrim CIS Edge Proxy (Беларусь `186.246.54.57` → Origin США `38.180.136.10`)

Лёгкий кэширующий Edge-прокси (Вариант B): терминирует HTTPS в Минске (`by-1`), кэширует статику `/_next/static/*` и публичные SEO-страницы (`/`, `/flights`, `/flights/[slug]`, `/about`, `/contacts`, `/privacy`, `/terms`, `robots.txt`, `sitemap.xml`) прямо на диске, а динамику (`/api/*`, SSE `/api/v1/search/stream`, `/go/*`, `/search`, `/alerts`) пробрасывает по прогретому `keepalive`-соединению к origin `38.180.136.10` с передачей реального IP пользователя (`X-Forwarded-For`).

---

## 1. Установка Docker на новом VPS (`186.246.54.57`, Ubuntu 22.04/24.04)

```bash
curl -fsSL https://get.docker.com | sh
docker --version && docker compose version
```

Убедитесь, что открыты порты `80/tcp` и `443/tcp` (если включён `ufw`: `ufw allow 80/tcp && ufw allow 443/tcp`).

---

## 2. Запуск в режиме тестирования (`edge.piligrim.io`)

1. В панели DNS **reg.ru** добавьте/обновите временную `A`-запись:
   - `edge` → `186.246.54.57`
   *(Основной домен `piligrim.io` пока НЕ трогаем!)*

2. На VPS в Беларуси (`186.246.54.57`) склонируйте репозиторий и поднимите `edge-proxy`:
   ```bash
   mkdir -p /opt/piligrim-edge && cd /opt/piligrim-edge
   git clone https://github.com/Ottonturk/PiligrimDockerVPS.git repo
   cd repo/edge-proxy
   docker compose up -d
   docker compose ps
   ```

3. Проверьте работу (тестовый домен автоматически отдаёт `X-Robots-Tag: noindex, nofollow`, чтобы не создать дубль в поиске):
   ```bash
   # Проверка самого Edge-узла
   curl -i https://edge.piligrim.io/_edge/health

   # Первый запрос (MISS) и второй запрос (HIT — должен быть в 5–10× быстрее!)
   curl -sSI https://edge.piligrim.io/ | grep -iE "http/|x-edge-|x-robots-"
   curl -sSI https://edge.piligrim.io/ | grep -iE "http/|x-edge-|x-robots-"

   # Проверка SSR-страницы направления (HIT со второго запроса) и честного 404
   curl -sSI https://edge.piligrim.io/flights/mow-ist | grep -iE "http/|x-edge-"
   curl -sSI https://edge.piligrim.io/flights/fake-route | grep -iE "http/|x-edge-"

   # Проверка SSE без буферизации
   curl -i -N "https://edge.piligrim.io/api/v1/search/stream?origin=MOW&destination=IST&departureDate=2027-07-15" | head -n 20
   ```

---

## 3. Переключение боевого домена `piligrim.io` (после успешного теста)

1. На VPS в Беларуси (`186.246.54.57`) переключите Caddy на боевой конфиг `Caddyfile.prod`:
   ```bash
   cd /opt/piligrim-edge/repo/edge-proxy
   echo "EDGE_CADDYFILE=./Caddyfile.prod" > .env
   docker compose up -d --force-recreate edge-caddy
   ```
2. В панели DNS **reg.ru** поменяйте `A`-записи:
   - `@` (`piligrim.io`) → `186.246.54.57`
   - `www` (`www.piligrim.io`) → `186.246.54.57`
   *(Через 1–5 минут Caddy автоматически получит SSL-сертификат Let's Encrypt для `piligrim.io`.)*

### Быстрый откат (1 минута)
Просто верните `A`-записи `@` и `www` в reg.ru обратно на `38.180.136.10` — origin VPS продолжает работать 24/7.

### Ручная очистка кэша на Edge-VPS (при необходимости)
```bash
cd /opt/piligrim-edge/repo/edge-proxy
docker compose exec edge-nginx sh -c "rm -rf /var/cache/nginx/pages/* /var/cache/nginx/static/*"
```
