# Автоматический DNS-Failover Edge (`194.58.90.227` → `38.180.136.10`) через API `reg.ru`

Лёгкий автономный ops-скрипт без зависимостей, который запускается **на резервном US VPS (`38.180.136.10`)** раз в минуту через `systemd timer`. Он вынесен полностью за пределы приложения и пишет структурированные **NDJSON**-логи в `journald` (готово к подключению Kibana / Filebeat / Vector / Grafana Loki).

## Как это работает
1. Каждую минуту проверяется `https://edge.piligrim.io/_edge/health` *(поддомен `edge.piligrim.io` всегда смотрит на `194.58.90.227` и не меняется при failover — поэтому скрипт точно видит момент восстановления Москвы)*.
2. При **3 сбоях подряд** (~3 мин):
   - в режиме `ALERT_ONLY=true` — только присылает тревогу в Telegram (`ADMIN_TELEGRAM_IDS`);
   - в режиме `ALERT_ONLY=false` — автоматически переключает A-записи `@` и `www` домена `piligrim.io` на `38.180.136.10` через API `reg.ru` и шлёт уведомление в Telegram.
3. При **5 успешных проверках подряд** после восстановления Москвы:
   - автоматически возвращает `@` и `www` на `194.58.90.227` (`AUTO_FAILBACK=true`) и шлёт уведомление в Telegram.

> **Текущий боевой режим (`piligrim.io`):** домен обслуживается на бесплатных DNS `ns1.reg.ru / ns2.reg.ru`, где минимальный TTL равен `3600` сек и нет API-белого списка для розничных зон. Поэтому таймер работает на `38.180.136.10` в режиме **`ALERT_ONLY=true`** — каждую минуту проверяет `https://edge.piligrim.io/_edge/health`, шлёт мгновенную тревогу в Telegram (`ADMIN_TELEGRAM_IDS`) и передаёт NDJSON-логи через `promtail-us` в Grafana (`https://logs.piligrim.io`).
> При затяжном падении московского VPS переключение делается за 1 минуту вручную в панели `reg.ru` (`@` и `www` → `38.180.136.10`), при этом `STRICT_RU_LOCALIZATION=true` гарантирует, что ПД граждан РФ не попадут в БД США.
>
> *(Если позже домен будет перенесён на DNS-провайдер с API и низким TTL 60–300 сек, можно включить `ALERT_ONLY=false` для полностью автоматического переключения.)*

---

## Установка на `38.180.136.10` (3 минуты)

### 1. Скопируйте скрипт на `38.180.136.10`
*(Требуется Node.js 20+ на хосте; если Node на хосте не установлен, можно запускать тот же скрипт через `docker exec` или поставить `nodejs`.)*
```bash
mkdir -p /opt/piligrim-failover /var/lib/piligrim-failover
curl -fsSL https://raw.githubusercontent.com/Ottonturk/PiligrimDockerVPS/main/ops/edge-failover/edge-failover.mjs \
  -o /opt/piligrim-failover/edge-failover.mjs
chmod +x /opt/piligrim-failover/edge-failover.mjs
```

### 2. Создайте файл настроек `/opt/piligrim-failover/failover.env`
Начните с безопасного режима `ALERT_ONLY=true`, проверьте `--dry-run`, затем переключите на `ALERT_ONLY=false`:
```bash
cat > /opt/piligrim-failover/failover.env << 'EOF'
FAILOVER_DOMAIN=piligrim.io
FAILOVER_SUBDOMAINS=@,www
EDGE_IP=194.58.90.227
ORIGIN_IP=38.180.136.10
EDGE_HEALTH_URL=https://edge.piligrim.io/_edge/health
FAIL_THRESHOLD=3
RECOVER_THRESHOLD=5
# true = только алерты в Telegram; false = реальное переключение DNS через API reg.ru
ALERT_ONLY=true
AUTO_FAILBACK=true
STATE_FILE=/var/lib/piligrim-failover/state.json

# Из /opt/piligrim-vps/.env (для уведомлений админу в Telegram)
TELEGRAM_BOT_TOKEN=
ADMIN_TELEGRAM_IDS=

# Доступ к API reg.ru (IP 38.180.136.10 должен быть добавлен в белый список API reg.ru)
REGRU_USERNAME=
REGRU_PASSWORD=
EOF
chmod 600 /opt/piligrim-failover/failover.env
```

### 3. Пробный запуск (`--dry-run`, ничего не меняет)
```bash
set -a && source /opt/piligrim-failover/failover.env && set +a
node /opt/piligrim-failover/edge-failover.mjs --dry-run
```

### 4. Подключите `systemd` таймер (проверка каждую минуту)
```bash
cat > /etc/systemd/system/piligrim-edge-failover.service << 'EOF'
[Unit]
Description=Piligrim Edge Health Check & DNS Failover
After=network-online.target

[Service]
Type=oneshot
EnvironmentFile=/opt/piligrim-failover/failover.env
ExecStart=/usr/bin/node /opt/piligrim-failover/edge-failover.mjs
EOF

cat > /etc/systemd/system/piligrim-edge-failover.timer << 'EOF'
[Unit]
Description=Run Piligrim Edge Failover Check every 60s

[Timer]
OnBootSec=30s
OnUnitActiveSec=60s
AccuracySec=5s

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now piligrim-edge-failover.timer
systemctl status piligrim-edge-failover.timer --no-pager
```

### Просмотр структурированных логов (собираются в Grafana Loki как `{service="edge-failover"}`)
```bash
journalctl -u piligrim-edge-failover.service -n 20 --no-pager
```
