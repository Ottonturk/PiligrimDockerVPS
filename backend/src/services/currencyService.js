import { config } from '../config/env.js';
import { redis } from '../db/redis.js';

const FX_REDIS_KEY = 'fx:cbr:rates:v1';
const MEMORY_TTL_MS = 10 * 60 * 1000; // 10 минут локальный тёплый кэш

let memoryRatesCache = {
  rates: null,
  expiresAt: 0,
};

/**
 * Парсит XML ежедневных курсов ЦБ РФ (https://www.cbr.ru/scripts/XML_daily.asp)
 * и возвращает словарь { CODE: rubPerOneUnit }.
 */
export function parseCbrXmlRates(xmlText = '') {
  const rates = { RUB: 1 };
  const valuteRegex = /<Valute\b[^>]*>([\s\S]*?)<\/Valute>/gi;

  for (const match of String(xmlText).matchAll(valuteRegex)) {
    const block = match[1];
    const codeMatch = block.match(/<CharCode>([A-Z]{3})<\/CharCode>/i);
    const nominalMatch = block.match(/<Nominal>(\d+)<\/Nominal>/i);
    const valueMatch = block.match(/<Value>([\d.,]+)<\/Value>/i);

    if (!codeMatch || !valueMatch) continue;

    const code = codeMatch[1].toUpperCase();
    const nominal = Math.max(1, parseInt(nominalMatch?.[1] || '1', 10));
    const rawValue = parseFloat(valueMatch[1].replace(',', '.'));

    if (Number.isFinite(rawValue) && rawValue > 0) {
      rates[code] = Math.round((rawValue / nominal) * 10000) / 10000;
    }
  }

  return rates;
}

function isAutoSyncEnabled() {
  if (process.env.NODE_ENV === 'test') return false;
  const envFlag = process.env.FX_AUTO_SYNC;
  if (envFlag !== undefined) {
    return String(envFlag).trim().toLowerCase() !== 'false';
  }
  return config.fx.autoSync;
}

/**
 * Получает актуальные курсы валют к RUB:
 * 1) локальный тёплый кэш -> 2) Redis (TTL 12ч) -> 3) ЦБ РФ XML -> 4) fallback из .env
 */
export async function getLiveFxRates() {
  const fallbackRates = { ...config.fxRatesToRub };

  if (!isAutoSyncEnabled()) {
    return fallbackRates;
  }

  const now = Date.now();
  if (memoryRatesCache.rates && now < memoryRatesCache.expiresAt) {
    return memoryRatesCache.rates;
  }

  try {
    const cached = await redis.get(FX_REDIS_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      const merged = { ...fallbackRates, ...parsed, RUB: 1 };
      memoryRatesCache = { rates: merged, expiresAt: now + MEMORY_TTL_MS };
      return merged;
    }
  } catch {
    // Продолжаем к синхронизации
  }

  try {
    const response = await fetch(config.fx.cbrUrl, {
      method: 'GET',
      headers: { Accept: 'application/xml, text/xml' },
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      throw new Error(`CBR FX HTTP ${response.status}`);
    }

    const xml = await response.text();
    const parsedRates = parseCbrXmlRates(xml);

    if (Object.keys(parsedRates).length > 1) {
      const merged = { ...fallbackRates, ...parsedRates, RUB: 1 };
      await redis.setEx(FX_REDIS_KEY, config.fx.cacheTtlSec, JSON.stringify(merged));
      memoryRatesCache = { rates: merged, expiresAt: now + MEMORY_TTL_MS };
      return merged;
    }
  } catch (err) {
    console.warn('FX auto-sync unavailable, using env fallback rates:', err?.message || 'Unknown error');
  }

  memoryRatesCache = { rates: fallbackRates, expiresAt: now + 60_000 };
  return fallbackRates;
}

/**
 * Конвертирует цену оффера в базовую валюту (RUB) для корректного
 * мультивалютного сравнения и сортировки между провайдерами (EUR/USD/RUB).
 */
export function convertToBaseRub(amount, currency = 'RUB', customRates = null) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    return 0;
  }

  const code = String(currency || 'RUB').trim().toUpperCase();
  const rates = customRates || config.fxRatesToRub;
  const rate = Number(rates[code]);

  if (!Number.isFinite(rate) || rate <= 0) {
    return Math.round(numericAmount * 100) / 100;
  }

  return Math.round(numericAmount * rate * 100) / 100;
}

export function getSupportedRates() {
  return { ...config.fxRatesToRub };
}
