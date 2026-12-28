# Настройка RU-шарда PostgreSQL (Москва `194.58.90.227`) + WireGuard ↔ Origin США (`38.180.136.10`)

Схема реализует **Regional Data Sharding** для соблюдения **ч. 5 ст. 18 152-ФЗ** без дублирования данных и без поломки Telegram-бота (`bot` остаётся на US VPS `38.180.136.10`, так как `api.telegram.org` с московского сервера недоступен):

- **RU-шард (`10.10.0.1:5432`, Москва `194.58.90.227`):** хранит **только** российских пользователей (`users`, `price_alerts`, `partner_clicks`, `user_daily_usage`).
- **GLOBAL-шард (`postgres:5432`, США `38.180.136.10`):** хранит **только** зарубежных (не-РФ) пользователей.
- Порт `5432` на `194.58.90.227` слушает **строго приватный WireGuard-интерфейс `10.10.0.1`** — из публичного интернета он полностью закрыт.

---

## Шаг 1. Установка WireGuard на обоих серверах

Выполните на **обоих** серверах (`194.58.90.227` и `38.180.136.10`):
```bash
apt-get update && apt-get install -y wireguard
umask 077
wg genkey | tee /etc/wireguard/private.key | wg pubkey > /etc/wireguard/public.key
echo "PUBLIC KEY: $(cat /etc/wireguard/public.key)"
```
Запишите оба публичных ключа (`MSK_PUB` с `194.58.90.227` и `US_PUB` с `38.180.136.10`).

---

## Шаг 2. Конфиг WireGuard на Москве (`194.58.90.227` → `10.10.0.1`)

Создайте `/etc/wireguard/wg0.conf` (подставьте `US_PUB` и свой приватный ключ Москвы):
```bash
cat > /etc/wireguard/wg0.conf << EOF
[Interface]
Address = 10.10.0.1/24
ListenPort = 51820
PrivateKey = $(cat /etc/wireguard/private.key)

[Peer]
# Origin VPS (Dallas, US)
PublicKey = <ВСТАВЬТЕ_US_PUB>
AllowedIPs = 10.10.0.2/32
EOF
chmod 600 /etc/wireguard/wg0.conf
systemctl enable --now wg-quick@wg0
wg show
```
*(Убедитесь, что в панели файрвола Reg.cloud / `ufw` разрешён входящий `UDP 51820` — если `ufw` выключен, ничего дополнительно открывать не нужно.)*

---

## Шаг 3. Конфиг WireGuard на США (`38.180.136.10` → `10.10.0.2`)

Создайте `/etc/wireguard/wg0.conf` (подставьте `MSK_PUB`; `PostUp` включает MASQUERADE, чтобы Docker-контейнер `backend` внутри `docker-compose.prod.yml` свободно доходил до `10.10.0.1:5432`):
```bash
cat > /etc/wireguard/wg0.conf << EOF
[Interface]
Address = 10.10.0.2/24
PrivateKey = $(cat /etc/wireguard/private.key)
PostUp = iptables -t nat -A POSTROUTING -o wg0 -j MASQUERADE
PostDown = iptables -t nat -D POSTROUTING -o wg0 -j MASQUERADE

[Peer]
# Moscow Edge & RU DB Shard
PublicKey = <ВСТАВЬТЕ_MSK_PUB>
Endpoint = 194.58.90.227:51820
AllowedIPs = 10.10.0.1/32
PersistentKeepalive = 25
EOF
chmod 600 /etc/wireguard/wg0.conf
systemctl enable --now wg-quick@wg0
ping -c 3 10.10.0.1
```
Ожидаемый результат: `3 packets transmitted, 3 received, 0% packet loss`.

---

## Шаг 4. Запуск `postgres-ru` на Москве (`194.58.90.227`)

```bash
cd /opt/piligrim-edge/repo
git pull --ff-only
cd edge-proxy

# Сгенерируйте надёжный пароль и сохраните в .env.postgres-ru (файл не коммитится в git):
RU_PASS=$(openssl rand -hex 20)
cat > .env.postgres-ru << EOF
WG_MOSCOW_IP=10.10.0.1
POSTGRES_RU_USER=piligrim_ru
POSTGRES_RU_PASSWORD=${RU_PASS}
POSTGRES_RU_DB=piligrim_ru_db
EOF
chmod 600 .env.postgres-ru
echo "Сохраните строку для Origin .env:"
echo "DATABASE_URL_RU=postgresql://piligrim_ru:${RU_PASS}@10.10.0.1:5432/piligrim_ru_db"

docker compose -f docker-compose.postgres-ru.yml --env-file .env.postgres-ru up -d
docker compose -f docker-compose.postgres-ru.yml ps
```

*(Опционально — ежедневный локальный бэкап RU-базы на Москве в 03:30 UTC, хранение 7 дней:)*
```bash
mkdir -p /opt/piligrim-edge/backups
(crontab -l 2>/dev/null; echo '30 3 * * * docker exec piligrim-postgres-ru pg_dump -U piligrim_ru piligrim_ru_db | gzip > /opt/piligrim-edge/backups/ru_$(date +\%F).sql.gz && find /opt/piligrim-edge/backups -name "ru_*.sql.gz" -mtime +7 -delete') | crontab -
```

---

## Шаг 5. Подключение `DATABASE_URL_RU` и миграция RU-пользователей на США (`38.180.136.10`)

1. Добавьте строку `DATABASE_URL_RU=postgresql://piligrim_ru:...@10.10.0.1:5432/piligrim_ru_db` в `/opt/piligrim-vps/.env` на `38.180.136.10`.
2. Перезапустите `backend`:
   ```bash
   cd /opt/piligrim-vps
   docker compose -f docker-compose.prod.yml up -d --force-recreate backend
   ```
3. Проверьте `/api/health` — в ответе должно появиться `"dbShards":{"shardingEnabled":true,"global":true,"ru":true}`:
   ```bash
   curl -sS https://piligrim.io/api/health
   ```
4. Выполните пробный прогон миграции (**dry-run**, ничего не меняет) и затем перенос (`--apply`):
   ```bash
   cd /opt/piligrim-vps
   docker compose -f docker-compose.prod.yml exec backend node scripts/migrate-ru-shard.mjs
   docker compose -f docker-compose.prod.yml exec backend node scripts/migrate-ru-shard.mjs --apply
   ```
5. После проверки подписок в боте и `/api/v1/stats` с разбивкой `byShard` удалите перенесённые RU-строки из американской БД, чтобы на дисках США не осталось ПД граждан РФ *(выполнено в проде)*:
   ```bash
   docker compose -f docker-compose.prod.yml exec backend node scripts/migrate-ru-shard.mjs --purge-source
   ```

---

## Строгий режим 152-ФЗ (`STRICT_RU_LOCALIZATION=true`) и проверка шардов

- Параметр `STRICT_RU_LOCALIZATION` задаётся в `/opt/piligrim-vps/.env` на `38.180.136.10` (по умолчанию **`true`** в `backend/src/db/dbRouter.js`).
- При временной недоступности московского `piligrim-postgres-ru` (или разрыве WireGuard):
  - `backend` включает circuit breaker (таймаут 2.5 сек, пауза 30 сек) и **никогда не записывает ПД граждан РФ в американскую БД**;
  - поиск билетов, календарь цен и партнёрские редиректы `/go/:token` продолжают работать на 100%;
  - операции с профилем и подписками RU-пользователей (`/api/v1/alerts`) возвращают корректный `HTTP 503 RU_SHARD_UNAVAILABLE`.

### Проверка содержимого обеих БД (аудит отсутствия RU-данных в США)
- **На Москве (`194.58.90.227` — RU-шард):**
  ```bash
  docker exec piligrim-postgres-ru psql -U piligrim_ru -d piligrim_ru_db -c \
    "SELECT 'users' AS tbl, count(*) FROM users UNION ALL SELECT 'price_alerts', count(*) FROM price_alerts UNION ALL SELECT 'partner_clicks', count(*) FROM partner_clicks UNION ALL SELECT 'user_daily_usage', count(*) FROM user_daily_usage;"
  ```
- **На США (`38.180.136.10` — GLOBAL-шард):**
  ```bash
  cd /opt/piligrim-vps && docker compose -f docker-compose.prod.yml exec postgres psql -U piligrim_user -d piligrim_db -c \
    "SELECT 'users' AS tbl, count(*) FROM users UNION ALL SELECT 'price_alerts', count(*) FROM price_alerts UNION ALL SELECT 'partner_clicks', count(*) FROM partner_clicks UNION ALL SELECT 'user_daily_usage', count(*) FROM user_daily_usage;"
  ```

---

## Диагностика WireGuard после перезагрузки VPS

Если после плановой перезагрузки московского или американского VPS `ping 10.10.0.1` не отвечает (залипший handshake) или `backend` ловит `ETIMEDOUT 10.10.0.1:5432`:
1. Проверьте состояние туннеля: `wg show` (обратите внимание на `latest handshake`).
2. Перезапустите интерфейс на **обоих** серверах:
   ```bash
   systemctl restart wg-quick@wg0
   ```
3. Убедитесь на США (`38.180.136.10`), что `ping -c 2 10.10.0.1` отвечает с `0% packet loss`, а `/api/health` показывает `"ru":true`.
