# Вариант 3 (Active-Active): локальный `frontend + backend + redis` в Москве (`194.58.90.227`) + сохранение узла в США (`38.180.136.10`)

Схема полностью исключает транзитный проход российского веб- и Mini App-трафика (`IP`, `X-Telegram-Init-Data`, `Redis`, `PostgreSQL RU`) через США (**100% соблюдение ч. 5 ст. 18 152-ФЗ**), ускоряет живой поиск в РФ на **150–300 мс** и сохраняет американский VPS (`38.180.136.10`) как:
1. Рабочий узел для Telegram-бота (`@PilgrimTravel_bot`, т.к. `api.telegram.org` доступен с США).
2. `GLOBAL`-шард БД для иностранных пользователей (`10.10.0.2:5432` строго по WireGuard).
3. Горячий резерв на случай аварии Москвы и готовый узел под будущий GeoDNS (Европа/США/Мир).

*(Ссылки `/go/:token`, созданные Telegram-ботом в США, прозрачно подхватываются московским `edge-nginx` через 404-fallback `@us_bot_go_fallback`, а все веб-/Mini App-ссылки резолвятся в Москве за ~2 мс.)*

---

## Шаг 1. Открыть US PostgreSQL строго внутри WireGuard (`10.10.0.2:5432`) на США (`38.180.136.10`)

После мерджа PR и деплоя в `main` добавьте `WG_US_IP=10.10.0.2` в `/opt/piligrim-vps/.env` на **`38.180.136.10`** и пересоздайте `postgres`:
```bash
echo "WG_US_IP=10.10.0.2" >> /opt/piligrim-vps/.env
cd /opt/piligrim-vps
docker compose -f docker-compose.prod.yml up -d --force-recreate postgres
ss -tlnp | grep 5432
```
Ожидается `10.10.0.2:5432` (публичный интернет закрыт!).

---

## Шаг 2. Разрешить Docker-контейнерам Москвы ходить по WireGuard к `10.10.0.2:5432` (на Москве `194.58.90.227`)

Проверьте `/etc/wireguard/wg0.conf` на **`194.58.90.227`**: если в секции `[Interface]` ещё нет `PostUp`/`PostDown` MASQUERADE, добавьте их и перезапустите `wg0`:
```bash
grep -q "MASQUERADE" /etc/wireguard/wg0.conf || sed -i '/^\[Interface\]/a PostUp = iptables -t nat -A POSTROUTING -o wg0 -j MASQUERADE\nPostDown = iptables -t nat -D POSTROUTING -o wg0 -j MASQUERADE' /etc/wireguard/wg0.conf
systemctl restart wg-quick@wg0
nc -vz -w 3 10.10.0.2 5432
```
*(Если после перезапуска `wg0` `ping 10.10.0.2` молчит — выполните `systemctl restart wg-quick@wg0` также на `38.180.136.10`.)*

---

## Шаг 3. Создать `.env.moscow-app` и запустить локальный стек на Москве (`194.58.90.227`)

1. Обновите репозиторий:
   ```bash
   cd /opt/piligrim-edge/repo && git pull --ff-only
   ```
2. Создайте `/opt/piligrim-edge/repo/edge-proxy/.env.moscow-app` на основе `/opt/piligrim-vps/.env` с США (все ключи Travelpayouts, `TELEGRAM_BOT_TOKEN`, `YANDEX_METRIKA_ID`, `OPERATOR_NAME`, `OPERATOR_INN`, `PRIVACY_EMAIL` те же самые!), но с двумя строками БД:
   ```env
   # GLOBAL-шард в США (строго по WireGuard, используется только для НЕ-РФ пользователей)
   DATABASE_URL=postgresql://piligrim_user:<ПАРОЛЬ_US_PG>@10.10.0.2:5432/piligrim_db
   # RU-шард локально в Москве (0.5 мс, все пользователи РФ!)
   DATABASE_URL_RU=postgresql://piligrim_ru:<ПАРОЛЬ_RU_PG>@10.10.0.1:5432/piligrim_ru_db
   STRICT_RU_LOCALIZATION=true
   REDIS_URL=redis://piligrim-redis:6379
   ```
   Установите права `chmod 600 /opt/piligrim-edge/repo/edge-proxy/.env.moscow-app`.

3. Запустите локальные `redis + backend + frontend` (если образы GHCR приватные, предварительно сделайте `docker login ghcr.io`):
   ```bash
   cd /opt/piligrim-edge/repo/edge-proxy
   docker compose -f docker-compose.moscow-app.yml --env-file .env.moscow-app pull
   docker compose -f docker-compose.moscow-app.yml --env-file .env.moscow-app up -d
   docker compose -f docker-compose.moscow-app.yml --env-file .env.moscow-app ps
   ```

4. **Проверка до переключения трафика:** убедитесь, что локальный московский `backend` видит ОБЕ базы (`"global":true,"ru":true`) и локальный `redis` (`"redis":true`):
   ```bash
   docker exec piligrim-backend wget -qO- http://127.0.0.1:3000/api/health && echo ""
   ```

---

## Шаг 4. Переключить `edge-nginx` на локальный стек (`nginx.local.conf`)

```bash
cd /opt/piligrim-edge/repo/edge-proxy
grep -q "^EDGE_NGINX_CONF=" .env 2>/dev/null \
  && sed -i 's|^EDGE_NGINX_CONF=.*|EDGE_NGINX_CONF=./nginx.local.conf|' .env \
  || echo "EDGE_NGINX_CONF=./nginx.local.conf" >> .env

docker compose up -d --force-recreate edge-nginx
docker compose exec -T edge-nginx nginx -t
docker compose exec -T edge-nginx sh -c "rm -rf /var/cache/nginx/pages/*"
```

### Проверка после переключения
```bash
# 1. Заголовок X-Edge-Mode: local подтверждает локальную обработку в Москве
curl -sSI https://piligrim.io/ | grep -iE "^http/|^x-edge-"

# 2. Проверка API health и скорости живого поиска (без крюка в США!)
curl -sS https://piligrim.io/api/health && echo ""
curl -sS -o /dev/null -w "code=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s\n" \
  -X POST https://piligrim.io/api/v1/search \
  -H "Content-Type: application/json" \
  -d '{"origin":"MOW","destination":"IST","departureDate":"2027-07-15","sortBy":"price_asc"}'

# 3. Контроль RAM на Москве (194.58.90.227)
free -h && docker stats --no-stream piligrim-backend piligrim-frontend piligrim-redis
```

*(Логи новых контейнеров `piligrim-backend`, `piligrim-frontend`, `piligrim-redis` автоматически появятся в Grafana `https://logs.piligrim.io` под меткой `host="msk-reg-1"` благодаря `promtail-moscow`! А GitHub Actions CI теперь автоматически обновляет оба сервера — и США, и Москву — при каждом мердже в `main`.)*

---

## Мгновенный откат на проксирование в США (5 секунд — выполнять ТОЛЬКО при аварии!)

> **Внимание:** не запускайте команды ниже при обычной проверке — они переключают `edge-nginx` обратно с локального московского стека на проксирование в США.

```bash
cd /opt/piligrim-edge/repo/edge-proxy
sed -i 's|^EDGE_NGINX_CONF=.*|EDGE_NGINX_CONF=./nginx.conf|' .env
docker compose up -d --force-recreate edge-nginx
```
