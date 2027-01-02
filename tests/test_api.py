import hashlib
import hmac
import json
import os
import subprocess
import time
from urllib.parse import urlencode
import requests


def build_signed_init_data(user_obj, bot_token):
    params = {
        "auth_date": str(int(time.time())),
        "query_id": "AAHdF6IQAAAAAN0XohDhrOrc",
        "user": json.dumps(user_obj, separators=(",", ":")),
    }
    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(params.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    params["hash"] = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    return urlencode(params)


def wait_for_server(url, proc, timeout=10.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if proc.poll() is not None:
            _, stderr = proc.communicate()
            raise RuntimeError(
                f"Node server exited early with code {proc.returncode}:\n{stderr.decode()}"
            )
        try:
            resp = requests.get(url, timeout=1.0)
            if resp.status_code == 200:
                return
        except requests.RequestException:
            time.sleep(0.2)
    raise TimeoutError(f"Server did not start within {timeout}s")


def test_backend_flight_search_calendar_locations_and_redirect():
    env = os.environ.copy()
    test_bot_token = "123456:pytest_bot_token_secret"
    env["NODE_ENV"] = "test"
    env["PORT"] = "3099"
    env["DATABASE_URL"] = ""
    env["REDIS_URL"] = ""
    env["TELEGRAM_BOT_TOKEN"] = test_bot_token
    env["ENABLE_AMADEUS"] = "false"
    env["AMADEUS_ENV"] = "mock"
    env["TRAVELPAYOUTS_ENV"] = "mock"
    env["TRAVELPAYOUTS_MARKER"] = "555777"
    env["FX_AUTO_SYNC"] = "false"
    env["DOMAIN_NAME"] = "http://localhost:3099"

    proc = subprocess.Popen(
        ["node", "src/index.js"],
        cwd="backend",
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    base_url = "http://localhost:3099"
    try:
        wait_for_server(f"{base_url}/api/health", proc)

        # 1. Проверка health, noindex и приоритета российских провайдеров
        health_resp = requests.get(f"{base_url}/api/health", timeout=5)
        assert health_resp.status_code == 200
        assert health_resp.headers.get("X-Robots-Tag") == "noindex, nofollow"
        health = health_resp.json()
        assert health["status"] == "ok"
        assert health["service"] == "piligrim-flights-backend"
        assert health["providers"] == ["aviasales"]

        # 2. Автокомплит городов и аэропортов (/api/v1/locations)
        loc_resp = requests.get(f"{base_url}/api/v1/locations", params={"q": "моск", "limit": 5}, timeout=5)
        assert loc_resp.status_code == 200
        assert loc_resp.json()["items"][0]["code"] == "MOW"

        # 3. Валидация некорректного IATA и дат
        bad_resp = requests.post(
            f"{base_url}/api/v1/search",
            json={"origin": "MO", "destination": "IST", "departureDate": "2026-07-15"},
            timeout=5,
        )
        assert bad_resp.status_code == 400

        bad_return = requests.post(
            f"{base_url}/api/v1/search",
            json={
                "origin": "MOW",
                "destination": "IST",
                "departureDate": "2026-07-15",
                "returnDate": "2026-07-10",
            },
            timeout=5,
        )
        assert bad_return.status_code == 400

        # 4. Поиск (Web-пользователь без X-Telegram-User-Id) — выдача Aviasales RU
        search_resp = requests.post(
            f"{base_url}/api/v1/search",
            json={
                "origin": "MOW",
                "destination": "IST",
                "departureDate": "2026-07-15",
                "sortBy": "price_asc",
            },
            timeout=5,
        )
        assert search_resp.status_code == 200
        data = search_resp.json()
        assert data["activeProviders"] == ["aviasales"]
        items = data["items"]
        assert len(items) == 3
        prices = [item["bestPriceRub"] for item in items]
        assert prices == sorted(prices)
        assert items[0]["offers"][0]["source"] == "aviasales"
        assert items[0]["offers"][0]["paymentRegion"] == "RU"

        # 5. Фильтрация: прямые + с багажом (с Telegram-заголовком)
        filtered_resp = requests.post(
            f"{base_url}/api/v1/search",
            headers={"X-Telegram-User-Id": "12345"},
            json={
                "origin": "MOW",
                "destination": "IST",
                "departureDate": "2026-07-15",
                "directOnly": True,
                "withBaggage": True,
            },
            timeout=5,
        )
        assert filtered_resp.status_code == 200
        filtered_items = filtered_resp.json()["items"]
        assert len(filtered_items) == 1
        assert filtered_items[0]["maxStops"] == 0

        # 6. Календарь низких цен (/api/v1/calendar) + трекер /go/:token (антибот + браузерный 302)
        browser_headers = {
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36"
        }
        cal_resp = requests.get(
            f"{base_url}/api/v1/calendar",
            params={"origin": "MOW", "destination": "IST", "month": "2026-07"},
            timeout=5,
        )
        assert cal_resp.status_code == 200
        cal_data = cal_resp.json()
        assert len(cal_data["days"]) == 31
        assert cal_data["stats"]["minPrice"] > 0
        cal_token = cal_data["days"][0]["redirectUrl"].split("/go/")[1]
        # Автоматизированные скрипты (python-requests) получают 403 до редиректа
        bot_redir = requests.get(f"{base_url}/go/{cal_token}", allow_redirects=False, timeout=5)
        assert bot_redir.status_code == 403
        # Живые браузеры получают 302 на партнёра
        cal_redir = requests.get(
            f"{base_url}/go/{cal_token}",
            headers=browser_headers,
            allow_redirects=False,
            timeout=5,
        )
        assert cal_redir.status_code == 302
        assert "sub_id=cal_web_MOW_IST" in cal_redir.headers["Location"]

        # 7. Проверка SSE-стриминга (/api/v1/search/stream)
        sse_resp = requests.get(
            f"{base_url}/api/v1/search/stream",
            params={
                "origin": "MOW",
                "destination": "IST",
                "departureDate": "2026-07-15",
                "directOnly": "true",
            },
            timeout=5,
        )
        assert sse_resp.status_code == 200
        assert "text/event-stream" in sse_resp.headers.get("Content-Type", "")
        assert "event: partial" in sse_resp.text
        assert "event: done" in sse_resp.text

        # 8. Проверка 302-редиректа по токену /go/:token и заголовков безопасности
        first_offer = items[0]["offers"][0]
        assert "affiliateUrl" not in first_offer
        token = first_offer["redirectUrl"].split("/go/")[1]
        redir = requests.get(
            f"{base_url}/go/{token}",
            headers=browser_headers,
            allow_redirects=False,
            timeout=5,
        )
        assert redir.status_code == 302
        assert redir.headers.get("X-Robots-Tag") == "noindex, nofollow"
        assert "no-store" in redir.headers.get("Cache-Control", "")
        location = redir.headers["Location"]
        assert location.startswith("https://www.aviasales.ru/search/MOW1507IST1")
        assert "marker=555777" in location
        assert "sub_id=web_MOW_IST" in location

        # 9. Проверка 404 на несуществующий токен
        missing = requests.get(
            f"{base_url}/go/abcdef123456",
            headers=browser_headers,
            allow_redirects=False,
            timeout=5,
        )
        assert missing.status_code == 404
        assert "FindBetterPrice" not in missing.text

        # 10. Проверка API подписок на снижение цены (/api/v1/alerts) с защитой initData HMAC-SHA256
        spoofed_alert = requests.post(
            f"{base_url}/api/v1/alerts",
            headers={"X-Telegram-User-Id": "777001"},
            json={
                "origin": "MOW",
                "destination": "IST",
                "departureDate": "2027-07-15",
                "targetPriceRub": 20000,
            },
            timeout=5,
        )
        assert spoofed_alert.status_code == 401

        signed_init_data = build_signed_init_data({"id": 777001, "username": "pytest_user"}, test_bot_token)
        create_alert = requests.post(
            f"{base_url}/api/v1/alerts",
            headers={"X-Telegram-Init-Data": signed_init_data},
            json={
                "origin": "MOW",
                "destination": "IST",
                "departureDate": "2027-07-15",
                "targetPriceRub": 20000,
            },
            timeout=5,
        )
        assert create_alert.status_code == 201
        alert_id = create_alert.json()["alert"]["id"]

        listed = requests.get(
            f"{base_url}/api/v1/alerts",
            headers={"X-Telegram-Init-Data": signed_init_data},
            timeout=5,
        )
        assert listed.status_code == 200
        assert listed.json()["total"] == 1

        check_forbidden = requests.post(f"{base_url}/api/v1/alerts/check", timeout=5)
        assert check_forbidden.status_code == 403

        check_ok = requests.post(
            f"{base_url}/api/v1/alerts/check",
            headers={"X-Internal-Service": "bot", "X-Internal-Token": test_bot_token},
            json={"limit": 10},
            timeout=5,
        )
        assert check_ok.status_code == 200
        assert len(check_ok.json()["triggered"]) == 1

        deleted = requests.delete(
            f"{base_url}/api/v1/alerts/{alert_id}",
            headers={"X-Telegram-Init-Data": signed_init_data},
            timeout=5,
        )
        assert deleted.status_code == 200
    finally:
        proc.terminate()
        proc.wait(timeout=5)
