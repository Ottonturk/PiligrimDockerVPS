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
