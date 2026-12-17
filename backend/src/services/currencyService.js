import { config } from '../config/env.js';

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
    // Безопасный fallback: если валюта неизвестна, возвращаем исходное значение
    return Math.round(numericAmount * 100) / 100;
  }

  return Math.round(numericAmount * rate * 100) / 100;
}

export function getSupportedRates() {
  return { ...config.fxRatesToRub };
}
