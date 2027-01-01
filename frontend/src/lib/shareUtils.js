/**
 * Утилиты для умного шаринга билетов, графиков цен и подборок направлений с UTM-метками
 * (для сквозного анализа вирального и Telegram-трафика в Яндекс Метрике и Grafana/Loki).
 */

export function buildUtmUrl(
  rawUrl,
  {
    source = 'piligrim_web',
    medium = 'share',
    campaign = 'general',
    content = '',
  } = {}
) {
  const fallback = 'https://piligrim.io';
  try {
    const url = new URL(String(rawUrl || fallback));
    if (source) url.searchParams.set('utm_source', String(source).trim().slice(0, 64));
    if (medium) url.searchParams.set('utm_medium', String(medium).trim().slice(0, 64));
    if (campaign) url.searchParams.set('utm_campaign', String(campaign).trim().slice(0, 64));
    if (content) url.searchParams.set('utm_content', String(content).trim().slice(0, 80));
    return url.toString();
  } catch {
    return String(rawUrl || fallback);
  }
}

export function buildTelegramShareIntentUrl(targetUrl, text = '') {
  const params = new URLSearchParams({
    url: String(targetUrl || 'https://piligrim.io'),
  });
  if (text) {
    params.set('text', String(text).trim());
  }
  return `https://t.me/share/url?${params.toString()}`;
}

export function buildTicketSharePayload({
  siteUrl = 'https://piligrim.io',
  locale = 'ru',
  origin,
  destination,
  departureDate,
  returnDate = '',
  priceText = '',
  carrierName = '',
  source = 'piligrim_web',
} = {}) {
  const base = String(siteUrl || 'https://piligrim.io').replace(/\/$/, '');
  const prefix = locale === 'en' ? '/en' : '';
  const searchParams = new URLSearchParams({
    origin: String(origin || '').toUpperCase(),
    destination: String(destination || '').toUpperCase(),
    departureDate: String(departureDate || ''),
    adults: '1',
  });
  if (returnDate) searchParams.set('returnDate', String(returnDate));

  const rawUrl = `${base}${prefix}/search?${searchParams.toString()}`;
  const content = `${String(origin || '').toLowerCase()}-${String(destination || '').toLowerCase()}`;
  const url = buildUtmUrl(rawUrl, {
    source,
    medium: 'share',
    campaign: 'ticket_card',
    content,
  });

  const routeLabel = `${String(origin || '').toUpperCase()} → ${String(destination || '').toUpperCase()}`;
  const carrierPart = carrierName ? ` (${carrierName})` : '';
  const pricePart = priceText ? ` — ${priceText}` : '';
  const text =
    locale === 'en'
      ? `Flight ${routeLabel} on ${departureDate}${carrierPart}${pricePart} on Piligrim Flights`
      : `Авиабилет ${routeLabel} на ${departureDate}${carrierPart}${pricePart} на Piligrim Flights`;

  return {
    title: locale === 'en' ? `Flight ${routeLabel}` : `Авиабилет ${routeLabel}`,
    text,
    url,
    campaign: 'ticket_card',
    content,
  };
}

export function buildCalendarSharePayload({
  siteUrl = 'https://piligrim.io',
  locale = 'ru',
  origin,
  destination,
  month = '',
  minPriceText = '',
  slug = '',
  source = 'piligrim_web',
} = {}) {
  const base = String(siteUrl || 'https://piligrim.io').replace(/\/$/, '');
  const prefix = locale === 'en' ? '/en' : '';
  const cleanSlug =
    String(slug || '').trim().toLowerCase() ||
    `${String(origin || '').toLowerCase()}-${String(destination || '').toLowerCase()}`;
  const rawUrl = `${base}${prefix}/flights/${cleanSlug}`;
  const content = month ? `${cleanSlug}_${month}` : cleanSlug;
  const url = buildUtmUrl(rawUrl, {
    source,
    medium: 'share',
    campaign: 'price_calendar',
    content,
  });

  const routeLabel = `${String(origin || '').toUpperCase()} → ${String(destination || '').toUpperCase()}`;
  const pricePart = minPriceText ? (locale === 'en' ? ` from ${minPriceText}` : ` от ${minPriceText}`) : '';
  const monthPart = month ? ` (${month})` : '';
  const text =
    locale === 'en'
      ? `Low-fare calendar ${routeLabel}${monthPart}${pricePart} — Piligrim Flights`
      : `График низких цен ${routeLabel}${monthPart}${pricePart} — Piligrim Flights`;

  return {
    title: locale === 'en' ? `Fare chart ${routeLabel}` : `График цен ${routeLabel}`,
    text,
    url,
    campaign: 'price_calendar',
    content,
  };
}

export function buildOriginHubSharePayload({
  siteUrl = 'https://piligrim.io',
  locale = 'ru',
  originIata,
  originName,
  source = 'piligrim_web',
} = {}) {
  const base = String(siteUrl || 'https://piligrim.io').replace(/\/$/, '');
  const prefix = locale === 'en' ? '/en' : '';
  const slug = String(originIata || 'mow').trim().toLowerCase();
  const rawUrl = `${base}${prefix}/from/${slug}`;
  const content = `from_${slug}`;
  const url = buildUtmUrl(rawUrl, {
    source,
    medium: 'share',
    campaign: 'origin_hub',
    content,
  });

  const text =
    locale === 'en'
      ? `Cheapest flights from ${originName || slug.toUpperCase()} right now — Piligrim Flights`
      : `Куда дешевле всего улететь (${originName || slug.toUpperCase()}) прямо сейчас — Piligrim Flights`;

  return {
    title: locale === 'en' ? `Flights from ${originName}` : `Авиабилеты: ${originName}`,
    text,
    url,
    campaign: 'origin_hub',
    content,
  };
}
