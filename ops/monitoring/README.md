# Мониторинг и централизованные логи Piligrim Flights (Grafana + Loki + Promtail)

Лёгкий аналог Kibana под текущие серверы (~300–400 МБ RAM на Москве и ~35–50 МБ RAM на США), хранение логов **14 дней**, без записи ПД и секретов.

- **Москва (`194.58.90.227`, 1.5 ГБ свободно):** `Loki` (`10.10.0.1:3100`, строго по WireGuard) + `Grafana` (`https://logs.piligrim.io`) + `Promtail` (`edge-nginx`, `edge-caddy`, `piligrim-postgres-ru`).
- **США (`38.180.136.10`, 381 МБ свободно):** только лёгкий `Promtail` (`backend`, `frontend`, `bot`, `proxy`, `postgres`, `redis`, `piligrim-edge-failover.service`), который шлёт логи по шифрованному WireGuard на `10.10.0.1:3100`.

---

## Шаг 1 (рекомендуется). Добавить 1 ГБ Swap на Москве (`194.58.90.227`)

На `194.58.90.227` сейчас `Swap: 0B`. Страховочный swap-файл защитит сервер от редких пиков памяти:
```bash
fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
free -h
```

---

## Шаг 2. Обновить `edge-proxy` и поднять `Loki + Grafana + Promtail` на Москве (`194.58.90.227`)

1. Обновите репозиторий и перезапустите `edge-nginx` + `edge-caddy` (переведёт upstream на новый внутренний порт `38.180.136.10:8443` и JSON-формат логов):
   ```bash
   cd /opt/piligrim-edge/repo
   git pull --ff-only
   cd edge-proxy
   docker compose up -d --force-recreate edge-nginx edge-caddy
   docker compose exec -T edge-nginx nginx -t
   ```
2. Задайте надёжный пароль Grafana и запустите стек мониторинга:
   ```bash
   cd /opt/piligrim-edge/repo/ops/monitoring
   GRAFANA_PASS=$(openssl rand -base64 16)
   cat > .env.monitoring << EOF
   WG_MOSCOW_IP=10.10.0.1
   LOGS_DOMAIN=logs.piligrim.io
   GRAFANA_ADMIN_USER=admin
   GRAFANA_ADMIN_PASSWORD=${GRAFANA_PASS}
   EOF
   chmod 600 .env.monitoring
   echo "Логин Grafana: admin"
   echo "Пароль Grafana: ${GRAFANA_PASS}"

   docker compose -f docker-compose.moscow.yml --env-file .env.monitoring up -d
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
   Через 10–15 секунд откройте **`https://logs.piligrim.io`** — войдите с логином `admin` и вашим паролем, откройте **Dashboards → Piligrim Flights → Piligrim Flights — Logs & Observability** (или **Explore → Loki** для поиска по логам как в Kibana!).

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

*(Опционально — закрыть внутренний порт `8443` на `38.180.136.10` от всего интернета, кроме Москвы `194.58.90.227`:)*
```bash
iptables -I DOCKER-USER -p tcp --dport 8443 ! -s 194.58.90.227 -j DROP
```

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
- События `edge-failover` и RU-шарда БД:
  ```logql
  {service="edge-failover"} or {service="backend"} |= "circuit_open"
  ```
