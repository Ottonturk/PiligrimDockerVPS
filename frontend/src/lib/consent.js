/**
 * Управление согласием пользователя на аналитические cookie и веб-аналитику (152-ФЗ РФ / UK GDPR).
 * Состояние хранится в localStorage и синхронизируется между баннером, футером и компонентом Яндекс Метрики.
 */

export const CONSENT_STORAGE_KEY = 'piligrim_analytics_consent_v1';
export const CONSENT_EVENT = 'piligrim:consent-changed';
export const OPEN_CONSENT_EVENT = 'piligrim:open-consent';

export const CONSENT_ACCEPTED = 'accepted';
export const CONSENT_NECESSARY = 'necessary';

export function normalizeConsentValue(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === CONSENT_ACCEPTED) return CONSENT_ACCEPTED;
  if (clean === CONSENT_NECESSARY) return CONSENT_NECESSARY;
  return null;
}

export function readStoredConsent() {
  if (typeof window === 'undefined') return null;
  try {
    return normalizeConsentValue(window.localStorage.getItem(CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeStoredConsent(status) {
  const normalized = normalizeConsentValue(status);
  if (!normalized || typeof window === 'undefined') return null;

  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, normalized);
  } catch {
    // ignore storage quota/privacy restrictions
  }

  try {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: normalized }));
  } catch {
    // ignore
  }

  return normalized;
}

export function openConsentBanner() {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(OPEN_CONSENT_EVENT));
  } catch {
    // ignore
  }
}
