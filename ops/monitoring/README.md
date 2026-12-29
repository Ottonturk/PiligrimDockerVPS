# Мониторинг и централизованные логи Piligrim Flights (Grafana + Loki + Promtail)

Лёгкий аналог Kibana под текущие серверы (~300–400 МБ RAM на Москве и ~35–50 МБ RAM на США), хранение логов **14 дней** (`336h`, автоочистка компактором Loki), без записи ПД и секретов (редактируются на уровне `backend/src/utils/logger.js` и `bot/src/logger.js`).

- **Москва (`194.58.90.227`, 2 ГБ RAM + 1 ГБ Swap / 20 ГБ SSD):** `Loki` (`10.10.0.1:3100`, строго по WireGuard) + `Grafana` (`https://logs.piligrim.io`, порт `443` Москвы, доступна техкоманде из любой точки мира) + `Promtail` (`edge-nginx`, `edge-caddy`, `piligrim-postgres-ru`).
- **США (`38.180.136.10`, 1 ГБ RAM + 2 ГБ Swap / 20 ГБ SSD):** только лёгкий агент `Promtail` (`backend`, `frontend`, `bot`, `proxy`, `postgres`, `redis`, `piligrim-edge-failover.service`), который шлёт логи по шифрованному WireGuard на `10.10.0.1:3100`.

---

## Предварительная проверка внутреннего порта `:8443` на Origin (`38.180.136.10`)

Перед обновлением `edge-nginx` убедитесь, что после деплоя Origin Caddy слушает внутренний порт `:8443` (`tls internal`):
```bash
nc -vz -w 3 38.180.136.10 8443 && curl -skI --max-time 5 https://38.180.136.10:8443/api/health | head -n 5
```
Ожидается `succeeded!` / `open` и `HTTP/2 200`.

---

## Шаг 1. Добавить 1 ГБ Swap на Москве (`194.58.90.227`)

Если `free -h` показывает `Swap: 0B`, добавьте страховочный swap-файл от редких пиков памяти:
```bash
fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
free -h
```

---

## Шаг 2. Обновить `edge-proxy` и поднять `Loki + Grafana + Promtail` на Москве (`194.58.90.227`)

1. Обновите репозиторий и перезапустите `edge-nginx` + `edge-caddy` (переводит upstream на `38.180.136.10:8443` и JSON-логи):
   ```bash
   cd /opt/piligrim-edge/repo
   git pull --ff-only
   cd edge-proxy
   docker compose up -d --force-recreate edge-nginx edge-caddy
   docker compose exec -T edge-nginx nginx -t
   ```
2. Создайте файл **`.env`** (именно `.env`, он в `.gitignore` и автоматически подхватывается всеми командами `docker compose up / ps / logs / restart` без флага `--env-file`) и запустите стек:
   ```bash
   cd /opt/piligrim-edge/repo/ops/monitoring
   GRAFANA_PASS=$(openssl rand -hex 12)
   printf "WG_MOSCOW_IP=10.10.0.1\nLOGS_DOMAIN=logs.piligrim.io\nGRAFANA_ADMIN_USER=admin\nGRAFANA_ADMIN_PASSWORD=%s\n" "$GRAFANA_PASS" > .env
   chmod 600 .env
   echo "Логин Grafana: admin"
   echo "Пароль Grafana: $GRAFANA_PASS"

   docker compose -f docker-compose.moscow.yml up -d
   docker compose -f docker-compose.moscow.yml ps
   ```

---

## Шаг 3. Подключить HTTPS-доступ `https://logs.piligrim.io` (закрыт паролем + `noindex`)

1. В панели DNS **`reg.ru`** добавьте одну `A`-запись:
   - `logs` (`logs.piligrim.io`) → `194.58.90.227`
2. Дождитесь `dig +short A logs.piligrim.io` → `194.58.90.227` и создайте конфиг на Москве (`194.58.90.227`):
   ```bash
   cat > /opt/piligrim-edge/repo/edge-proxy/extra/logs.caddy << 'EOF'
   logs.piligrim.io {
   	header {
   		X-Robots-Tag "noindex, nofollow"
   		-Server
   	}
   	reverse_proxy piligrim-grafana:3000
   }
   EOF
   cd /opt/piligrim-edge/repo/edge-proxy && docker compose restart edge-caddy
   ```
   Через 10–15 секунд откройте **`https://logs.piligrim.io`**, войдите с логином `admin` и паролем из `.env`, откройте **Dashboards → Piligrim Flights → Piligrim Flights — Logs & Observability** (или **Explore → Loki** для поиска по логам как в Kibana).

---

## Шаг 4. Запустить лёгкий агент `Promtail` на США (`38.180.136.10`)

```bash
mkdir -p /opt/piligrim-monitoring
curl -fsSL https://raw.githubusercontent.com/Ottonturk/PiligrimDockerVPS/main/ops/monitoring/promtail-us.yml \
  -o /opt/piligrim-monitoring/promtail-us.yml
curl -fsSL https://raw.githubusercontent.com/Ottonturk/PiligrimDockerVPS/main/ops/monitoring/docker-compose.us-agent.yml \
  -o /opt/piligrim-monitoring/docker-compose.us-agent.yml

cd /opt/piligrim-monitoring
docker compose -f docker-compose.us-agent.yml up -d
docker compose -f docker-compose.us-agent.yml ps
```

*(Опционально — скрыть внутренний транспортный порт `8443` на США `38.180.136.10` от внешних сканеров, оставив доступ только для московского Edge `194.58.90.227`. На доступ техкоманды к `https://logs.piligrim.io` это правило **не влияет**, т.к. Grafana работает на порту `443` Москвы:)*
```bash
iptables -I DOCKER-USER -p tcp --dport 8443 ! -s 194.58.90.227 -j DROP
```

---

## Шаг 5. Алерты Grafana → Telegram (через WireGuard-ретранслятор на США)

Поскольку с московского VPS `194.58.90.227` домен `api.telegram.org` напрямую недоступен, Grafana шлёт Webhook-алерты по шифрованному WireGuard на лёгкий ретранслятор **`grafana-tg-relay.mjs`** (`10.10.0.2:9099`, 0 зависимостей, ~15 МБ RAM) на США `38.180.136.10`, который мгновенно доставляет их админу в Telegram.

Автоматически подключаются **4 правила** (`ops/monitoring/grafana/provisioning/alerting/`):
- **Edge 5xx Spike** (`>5` ошибок 5xx на `edge-nginx` за 5 мин)
- **Backend Error Spike** (`>5` `level=error` на `backend` за 5 мин)
- **RU PostgreSQL Shard Circuit Open** (любое событие `circuit_open` RU-шарда 152-ФЗ)
- **Telegram Bot Errors** (`>3` ошибок/варнингов бота за 15 мин)

### 5.1. Запустите ретранслятор на США (`38.180.136.10`)
```bash
mkdir -p /opt/piligrim-monitoring
curl -fsSL https://raw.githubusercontent.com/Ottonturk/PiligrimDockerVPS/main/ops/monitoring/grafana-tg-relay.mjs \
  -o /opt/piligrim-monitoring/grafana-tg-relay.mjs
chmod +x /opt/piligrim-monitoring/grafana-tg-relay.mjs

# Сгенерируйте общий секрет и возьмите TELEGRAM_BOT_TOKEN / ADMIN_TELEGRAM_IDS из /opt/piligrim-vps/.env
RELAY_SECRET=$(openssl rand -hex 20)
BOT_TOKEN=$(grep -E '^TELEGRAM_BOT_TOKEN=' /opt/piligrim-vps/.env | cut -d= -f2-)
ADMINS=$(grep -E '^ADMIN_TELEGRAM_IDS=' /opt/piligrim-vps/.env | cut -d= -f2-)

printf "BIND_HOST=10.10.0.2\nBIND_PORT=9099\nALERT_RELAY_SECRET=%s\nTELEGRAM_BOT_TOKEN=%s\nADMIN_TELEGRAM_IDS=%s\nLOGS_URL=https://logs.piligrim.io\n" \
  "$RELAY_SECRET" "$BOT_TOKEN" "$ADMINS" > /opt/piligrim-monitoring/relay.env
chmod 600 /opt/piligrim-monitoring/relay.env
echo "СОХРАНИТЕ ДЛЯ МОСКВЫ -> ALERT_RELAY_SECRET=${RELAY_SECRET}"

cat > /etc/systemd/system/piligrim-grafana-tg-relay.service << 'EOF'
[Unit]
Description=Piligrim Grafana to Telegram Alert Relay (WireGuard only)
After=network-online.target wg-quick@wg0.service

[Service]
Type=simple
Restart=always
RestartSec=5
EnvironmentFile=/opt/piligrim-monitoring/relay.env
ExecStart=/usr/bin/node /opt/piligrim-monitoring/grafana-tg-relay.mjs

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now piligrim-grafana-tg-relay.service
systemctl status piligrim-grafana-tg-relay.service --no-pager

# Если на 38.180.136.10 включён ufw — откройте порт 9099 СТРОГО на интерфейсе WireGuard (wg0):
ufw allow in on wg0 to any port 9099 proto tcp 2>/dev/null || true
```

### 5.2. Подключите секрет в Grafana на Москве (`194.58.90.227`) и сделайте тест
Подставьте `<RELAY_SECRET>` из предыдущего шага:
```bash
cd /opt/piligrim-edge/repo && git pull --ff-only
cd ops/monitoring
printf "ALERT_RELAY_URL=http://10.10.0.2:9099/grafana-alert\nALERT_RELAY_SECRET=<ВСТАВЬТЕ_RELAY_SECRET>\n" >> .env
docker compose -f docker-compose.moscow.yml up -d --force-recreate grafana

# 1. Проверка доступности ретранслятора по WireGuard
curl -sS http://10.10.0.2:9099/health && echo ""

# 2. Живой тест доставки уведомления в ваш Telegram
RELAY_SEC=$(grep -E '^ALERT_RELAY_SECRET=' .env | cut -d= -f2-)
curl -sS -X POST http://10.10.0.2:9099/grafana-alert \
  -H "Authorization: Bearer ${RELAY_SEC}" \
  -H "Content-Type: application/json" \
  -d '{"status":"firing","title":"Тест алертов Grafana -> Telegram","commonLabels":{"severity":"warning"},"alerts":[{"status":"firing","labels":{"alertname":"Test Alert","severity":"warning"},"annotations":{"summary":"Связка Grafana (Москва) -> WireGuard -> Telegram (США) работает!"}}]}' && echo ""
```
Вам мгновенно придёт тестовое уведомление в Telegram от `@PilgrimTravel_bot`! Также все 4 правила появятся в **`https://logs.piligrim.io/alerting/list`**.

---

## Проверка работы и расхода памяти

- **На Москве (`194.58.90.227`):**
  ```bash
  free -h && docker stats --no-stream piligrim-loki piligrim-grafana piligrim-promtail-moscow
  ```
- **На США (`38.180.136.10`):**
  ```bash
  free -h && docker stats --no-stream piligrim-promtail-us
  ```
- **В Grafana → Explore → Loki:**
  - Убедиться, что приходят логи с США по WireGuard: `{host="us-origin"}`
  - Убедиться, что приходят логи с Москвы: `{host="moscow-edge"}`

---

## Обслуживание

### Сброс пароля администратора Grafana (если забыт)
```bash
docker exec -it piligrim-grafana grafana cli admin reset-admin-password 'НОВЫЙ_ПАРОЛЬ'
```

### Обновление конфигов мониторинга после `git pull`
- Москва:
  ```bash
  cd /opt/piligrim-edge/repo && git pull --ff-only
  cd ops/monitoring && docker compose -f docker-compose.moscow.yml up -d --force-recreate
  ```
- США: повторно скачать `promtail-us.yml` и выполнить `docker compose -f docker-compose.us-agent.yml up -d --force-recreate`.

---

## Полезные запросы в Grafana → Explore (аналог Kibana Discover)

- Все ошибки и предупреждения со всех серверов:
  ```logql
  {level=~"error|warn"}
  ```
- Поиски авиабилетов по конкретному направлению (например, Токио):
  ```logql
  {service="backend", event="flight_search"} | json | destination="TYO"
  ```
- Все 5xx-ошибки на московском Edge:
  ```logql
  {service="edge-nginx"} | json | status >= 500
  ```
- Партнёрские переходы (клики `/go/:token`):
  ```logql
  {service="backend", event="partner_clickout"} | json
  ```
- События `edge-failover` и RU-шарда БД:
  ```logql
  {service="edge-failover"} or {service="backend"} |= "circuit_open"
  ```
