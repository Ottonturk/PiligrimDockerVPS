const BACKEND_URL = (process.env.BACKEND_URL || 'http://backend:3000').replace(/\/$/, '');

function getInternalToken() {
  return (process.env.INTERNAL_API_SECRET || process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

async function parseJsonResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Server error (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function searchFlights(userId, payload) {
  const res = await fetch(`${BACKEND_URL}/api/v1/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-User-Id': String(userId),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  return parseJsonResponse(res);
}

export async function resolveLocationIata(rawToken) {
  const cleaned = String(rawToken || '').trim();
  if (!cleaned) return null;
  if (/^[A-Za-z]{3}$/.test(cleaned)) {
    return { code: cleaned.toUpperCase(), nameRu: cleaned.toUpperCase(), nameEn: cleaned.toUpperCase() };
  }

  const res = await fetch(`${BACKEND_URL}/api/v1/locations?q=${encodeURIComponent(cleaned)}&limit=1`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  const first = data?.items?.[0];
  return first ? { code: first.code, nameRu: first.nameRu, nameEn: first.nameEn || first.nameRu } : null;
}

export async function listAlerts(userId) {
  const res = await fetch(`${BACKEND_URL}/api/v1/alerts`, {
    headers: {
      'X-Telegram-User-Id': String(userId),
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    signal: AbortSignal.timeout(5000),
  });
  return parseJsonResponse(res);
}

export async function createAlert(userId, payload) {
  const res = await fetch(`${BACKEND_URL}/api/v1/alerts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-User-Id': String(userId),
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(5000),
  });
  return parseJsonResponse(res);
}

export async function deleteAlert(userId, alertId) {
  const res = await fetch(`${BACKEND_URL}/api/v1/alerts/${encodeURIComponent(alertId)}`, {
    method: 'DELETE',
    headers: {
      'X-Telegram-User-Id': String(userId),
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    signal: AbortSignal.timeout(5000),
  });
  return parseJsonResponse(res);
}

export async function checkDueAlerts(limit = 25) {
  const res = await fetch(`${BACKEND_URL}/api/v1/alerts/check`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    body: JSON.stringify({ limit }),
    signal: AbortSignal.timeout(25000),
  });
  return parseJsonResponse(res);
}

export async function getUserLanguage(userId) {
  const res = await fetch(`${BACKEND_URL}/api/v1/users/language`, {
    headers: {
      'X-Telegram-User-Id': String(userId),
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return data?.language || null;
}

export async function setUserLanguage(userId, language) {
  const res = await fetch(`${BACKEND_URL}/api/v1/users/language`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-User-Id': String(userId),
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    body: JSON.stringify({ language }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return data?.language || null;
}

export async function getUserConsent(userId) {
  const res = await fetch(`${BACKEND_URL}/api/v1/users/consent`, {
    headers: {
      'X-Telegram-User-Id': String(userId),
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return { consented: false };
  return res.json().catch(() => ({ consented: false }));
}

export async function acceptUserConsent(userId, language = 'ru') {
  const res = await fetch(`${BACKEND_URL}/api/v1/users/consent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-User-Id': String(userId),
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    body: JSON.stringify({ language }),
    signal: AbortSignal.timeout(5000),
  });
  return parseJsonResponse(res);
}

export async function deleteMyData(userId) {
  const res = await fetch(`${BACKEND_URL}/api/v1/users/me`, {
    method: 'DELETE',
    headers: {
      'X-Telegram-User-Id': String(userId),
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    signal: AbortSignal.timeout(5000),
  });
  return parseJsonResponse(res);
}

export async function getHealth(userId) {
  const res = await fetch(`${BACKEND_URL}/api/health`, {
    headers: { 'X-Telegram-User-Id': String(userId) },
    signal: AbortSignal.timeout(4000),
  });
  return res.json();
}

export async function getAdminStats(userId) {
  const res = await fetch(`${BACKEND_URL}/api/v1/stats`, {
    headers: { 'X-Telegram-User-Id': String(userId) },
    signal: AbortSignal.timeout(5000),
  });
  return parseJsonResponse(res);
}

export async function fetchRouteCalendar(origin, destination, month) {
  const query = new URLSearchParams({
    origin: String(origin).toUpperCase(),
    destination: String(destination).toUpperCase(),
    month: String(month),
    direct: 'false',
  });
  const res = await fetch(`${BACKEND_URL}/api/v1/calendar?${query.toString()}`, {
    headers: {
      'X-Internal-Service': 'bot',
      'X-Internal-Token': getInternalToken(),
    },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return null;
  return res.json().catch(() => null);
}
