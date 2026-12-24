export const DEFAULT_CURRENCY = 'RUB';
export const SUPPORTED_CURRENCIES = ['RUB', 'USD', 'EUR', 'GBP'];
export const CURRENCY_STORAGE_KEY = 'piligrim_currency_v1';

export const CURRENCY_META = {
  RUB: { code: 'RUB', symbol: '₽', nameRu: 'Рубли', nameEn: 'Russian Rouble' },
  USD: { code: 'USD', symbol: '$', nameRu: 'Доллары США', nameEn: 'US Dollar' },
  EUR: { code: 'EUR', symbol: '€', nameRu: 'Евро', nameEn: 'Euro' },
  GBP: { code: 'GBP', symbol: '£', nameRu: 'Фунты стерлингов', nameEn: 'British Pound' },
};

// Резервные ориентировочные курсы к RUB (используются до получения живых курсов ЦБ РФ с /api/v1/rates)
export const DEFAULT_RATES_TO_RUB = {
  RUB: 1,
  USD: 92,
  EUR: 100,
  GBP: 117,
  TRY: 2.8,
  AED: 25,
  KZT: 0.19,
};

export function normalizeCurrency(raw) {
  const code = String(raw || '').trim().toUpperCase();
  if (SUPPORTED_CURRENCIES.includes(code)) {
    return code;
  }
  return DEFAULT_CURRENCY;
}

/**
 * Конвертирует сумму из исходной валюты предложения в выбранную пользователем валюту отображения
 * через базовый рублёвый кросс-курс (ratesToRub: сколько рублей за 1 единицу валюты).
 */
export function convertCurrency(
  amount,
  fromCurrency = DEFAULT_CURRENCY,
  toCurrency = DEFAULT_CURRENCY,
  ratesToRub = DEFAULT_RATES_TO_RUB
) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;

  const from = String(fromCurrency || DEFAULT_CURRENCY).trim().toUpperCase();
  const to = normalizeCurrency(toCurrency);

  if (from === to) {
    return Math.round(num);
  }

  const mergedRates = { ...DEFAULT_RATES_TO_RUB, ...(ratesToRub || {}), RUB: 1 };
  const fromRate = Number(mergedRates[from]);
  const toRate = Number(mergedRates[to]);

  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    return Math.round(num);
  }

  const amountRub = num * fromRate;
  return Math.max(1, Math.round(amountRub / toRate));
}
