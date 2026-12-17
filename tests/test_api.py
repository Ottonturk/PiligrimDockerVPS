import os
import subprocess
import time
import requests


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


def test_backend_flight_search_sse_and_redirect():
    env = os.environ.copy()
    env["PORT"] = "3099"
    env["DATABASE_URL"] = ""
    env["REDIS_URL"] = ""
    env["AMADEUS_ENV"] = "mock"
    env["TRAVELPAYOUTS_MARKER"] = "555777"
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

        # 1. Проверка health и noindex на API
        health_resp = requests.get(f"{base_url}/api/health", timeout=5)
        assert health_resp.status_code == 200
        assert health_resp.headers.get("X-Robots-Tag") == "noindex, nofollow"
        health = health_resp.json()
        assert health["status"] == "ok"
        assert health["service"] == "piligrim-flights-backend"

        # 2. Проверка валидации некорректного IATA и дат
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

        # 3. Поиск без заголовка X-Telegram-User-Id (Web-пользователь) + сортировка по цене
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
        items = data["items"]
        assert len(items) == 3
        prices = [item["bestPriceRub"] for item in items]
        assert prices == sorted(prices)

        # 4. Фильтрация: прямые + с багажом (с Telegram-заголовком)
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
        assert len(filtered_items) == 2
        assert all(item["maxStops"] == 0 for item in filtered_items)

        # 5. Проверка SSE-стриминга (/api/v1/search/stream)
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

        # 6. Проверка 302-редиректа по токену /go/:token и заголовков безопасности
        first_offer = items[0]["offers"][0]
        assert "affiliateUrl" not in first_offer
        token = first_offer["redirectUrl"].split("/go/")[1]
        redir = requests.get(f"{base_url}/go/{token}", allow_redirects=False, timeout=5)
        assert redir.status_code == 302
        assert redir.headers.get("X-Robots-Tag") == "noindex, nofollow"
        assert "no-store" in redir.headers.get("Cache-Control", "")
        location = redir.headers["Location"]
        assert location.startswith("https://www.aviasales.ru/search/MOW1507IST1")
        assert "marker=555777" in location
        assert "sub_id=web_MOW_IST" in location

        # 7. Проверка 404 на несуществующий токен
        missing = requests.get(f"{base_url}/go/abcdef123456", allow_redirects=False, timeout=5)
        assert missing.status_code == 404
        assert "FindBetterPrice" not in missing.text
    finally:
        proc.terminate()
        proc.wait(timeout=5)
