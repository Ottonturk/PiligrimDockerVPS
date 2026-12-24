'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatPrice } from '../lib/formatters.js';
import {
  CURRENCY_STORAGE_KEY,
  DEFAULT_CURRENCY,
  DEFAULT_RATES_TO_RUB,
  convertCurrency,
  normalizeCurrency,
} from '../lib/currency.js';

const CurrencyContext = createContext({
  currency: DEFAULT_CURRENCY,
  setCurrency: () => {},
  ratesToRub: DEFAULT_RATES_TO_RUB,
  partnerLogosEnabled: false,
  convertAmount: (amount) => amount,
  formatConvertedPrice: (amount, sourceCurrency = 'RUB', locale = 'ru') =>
    formatPrice(amount, sourceCurrency, locale),
});

export function CurrencyProvider({ children, partnerLogosEnabled = false }) {
  const [currency, setCurrencyState] = useState(DEFAULT_CURRENCY);
  const [ratesToRub, setRatesToRub] = useState(DEFAULT_RATES_TO_RUB);

  // Восстанавливаем выбранную валюту из localStorage после гидратации (по умолчанию всегда RUB)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
      if (saved) {
        setCurrencyState(normalizeCurrency(saved));
      }
    } catch {
      // ignore storage restrictions
    }
  }, []);

  // Загружаем актуальные курсы ЦБ РФ один раз при старте сессии
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/rates')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ratesToRub && typeof data.ratesToRub === 'object') {
          setRatesToRub((prev) => ({ ...prev, ...data.ratesToRub, RUB: 1 }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const setCurrency = useCallback((nextCode) => {
    const clean = normalizeCurrency(nextCode);
    setCurrencyState(clean);
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, clean);
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const convertAmount = useCallback(
    (amount, fromCurrency = DEFAULT_CURRENCY) =>
      convertCurrency(amount, fromCurrency, currency, ratesToRub),
    [currency, ratesToRub]
  );

  const formatConvertedPrice = useCallback(
    (amount, sourceCurrency = DEFAULT_CURRENCY, locale = 'ru') => {
      const converted = convertCurrency(amount, sourceCurrency, currency, ratesToRub);
      if (converted === null) return '—';
      return formatPrice(converted, currency, locale);
    },
    [currency, ratesToRub]
  );

  const value = useMemo(
    () => ({
      currency,
      setCurrency,
      ratesToRub,
      partnerLogosEnabled: Boolean(partnerLogosEnabled),
      convertAmount,
      formatConvertedPrice,
    }),
    [currency, setCurrency, ratesToRub, partnerLogosEnabled, convertAmount, formatConvertedPrice]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
