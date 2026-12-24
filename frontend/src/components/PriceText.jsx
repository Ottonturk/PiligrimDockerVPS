'use client';

import { usePathname } from 'next/navigation';
import { useCurrency } from './CurrencyProvider.jsx';
import { getLocaleFromPathname } from '../lib/i18n/config.js';

/**
 * Компактный клиентский вывод цены:
 * - при SSR рендерит исходную валюту (RUB по умолчанию) для SEO;
 * - на клиенте мгновенно пересчитывается при смене валюты в шапке.
 */
export default function PriceText({ amount, sourceCurrency = 'RUB', locale: localeProp }) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const { formatConvertedPrice } = useCurrency();

  return <>{formatConvertedPrice(amount, sourceCurrency, locale)}</>;
}
