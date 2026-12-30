import crypto from 'node:crypto';
import { redis } from '../db/redis.js';
import { buildYandexAffiliateUrl } from '../adapters/yandexTravelAdapter.js';

/**
 * Универсальный модуль партнёрских сравнений (Способ А — диплинки с трекингом /go/:token).
 * Все провайдеры выключены по умолчанию (ENABLE_KUPIBILET=false, ENABLE_TRIP_COM=false)
 * и не влияют на текущую выдачу Aviasales / White Label до явного включения в .env.
 */

function isTruthyFlag(val) {
  return String(val || '').trim().toLowerCase() === 'true';
}

export function formatIsoToDDMMYYYY(isoDate = '') {
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  return `${match[3]}${match[2]}${match[1]}`;
}

export function formatIsoToDDMM(isoDate = '') {
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  return `${match[3]}${match[2]}`;
}

function isSafeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function buildPartnerComparisonUrl(template, ctx = {}) {
  const rawTemplate = String(template || '').trim();
  if (!rawTemplate) return null;

  const origin = String(ctx.origin || '').trim().toUpperCase();
  const destination = String(ctx.destination || '').trim().toUpperCase();
  const departureDate = String(ctx.departureDate || '').trim();
  const returnDate = String(ctx.returnDate || '').trim();
  const adults = String(Math.max(1, Number(ctx.adults) || 1));
  const subId = String(ctx.subId || '').trim();
  const partnerCode = String(ctx.partnerCode || '').trim();
  const targetUrl = String(ctx.targetUrl || '').trim();

  const tokens = {
    origin,
    destination,
    departureDate,
    departureDDMMYYYY: formatIsoToDDMMYYYY(departureDate),
    departureDDMM: formatIsoToDDMM(departureDate),
    returnDate,
    returnDDMMYYYY: formatIsoToDDMMYYYY(returnDate),
    returnDDMM: formatIsoToDDMM(returnDate),
    adults,
    subId: encodeURIComponent(subId),
    partnerCode: encodeURIComponent(partnerCode),
    targetUrl,
    targetUrlEncoded: encodeURIComponent(targetUrl),
  };

  const rendered = rawTemplate.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key) =>
    Object.prototype.hasOwnProperty.call(tokens, key) ? tokens[key] : ''
  );

  return isSafeHttpUrl(rendered);
}

export function buildKupibiletSearchUrl({
  origin,
  destination,
  departureDate,
  returnDate = null,
  adults = 1,
  subId = '',
  partnerCode = '',
  template = '',
}) {
  const o = String(origin || '').trim().toUpperCase();
  const d = String(destination || '').trim().toUpperCase();
  const depDmy = formatIsoToDDMMYYYY(departureDate);
  if (!o || !d || !depDmy) return null;

  const retDmy = returnDate ? formatIsoToDDMMYYYY(returnDate) : '';
  const basePath = retDmy ? `${o}-${d}/${depDmy}/${retDmy}` : `${o}-${d}/${depDmy}`;
  const defaultParams = new URLSearchParams();
  if (partnerCode) defaultParams.set('partnerCode', partnerCode);
  if (subId) defaultParams.set('subCode', subId);
  if (Number(adults) > 1) defaultParams.set('adults', String(Math.max(1, Number(adults) || 1)));
  const qs = defaultParams.toString();
  const defaultTargetUrl = `https://www.kupibilet.ru/search/${basePath}${qs ? `?${qs}` : ''}`;

  if (template) {
    return buildPartnerComparisonUrl(template, {
      origin: o,
      destination: d,
      departureDate,
      returnDate: returnDate || '',
      adults,
      subId,
      partnerCode,
      targetUrl: defaultTargetUrl,
    });
  }

  return partnerCode ? isSafeHttpUrl(defaultTargetUrl) : null;
}

export function buildTripComSearchUrl({
  origin,
  destination,
  departureDate,
  returnDate = null,
  adults = 1,
  subId = '',
  marker = '',
  trs = '',
  tpProgramId = '',
  template = '',
}) {
  const o = String(origin || '').trim().toUpperCase();
  const d = String(destination || '').trim().toUpperCase();
  if (!o || !d || !departureDate) return null;

  const tripParams = new URLSearchParams({
    dcity: o.toLowerCase(),
    acity: d.toLowerCase(),
    ddate: departureDate,
    triptype: returnDate ? 'rt' : 'ow',
    class: 'y',
    quantity: String(Math.max(1, Number(adults) || 1)),
  });
  if (returnDate) tripParams.set('rdate', returnDate);
  const targetUrl = `https://www.trip.com/flights/showfarefirst?${tripParams.toString()}`;

  if (template) {
    return buildPartnerComparisonUrl(template, {
      origin: o,
      destination: d,
      departureDate,
      returnDate: returnDate || '',
      adults,
      subId,
      targetUrl,
    });
  }

  if (tpProgramId && marker) {
    const tpParams = new URLSearchParams({
      marker: String(marker).trim(),
      p: String(tpProgramId).trim(),
      u: targetUrl,
    });
    if (trs) tpParams.set('trs', String(trs).trim());
    if (subId) tpParams.set('sub_id', subId);
    return isSafeHttpUrl(`https://tp.media/r?${tpParams.toString()}`);
  }

  return null;
}

/**
 * Возвращает список включённых и валидно настроенных партнёров сравнения для данного поиска.
 * Если флаги выключены или не заданы креды партнёрки — возвращает [].
 */
export function getConfiguredComparisonPartners(
  { origin, destination, departureDate, returnDate = null, adults = 1, userSource = 'web' } = {},
  env = process.env
) {
  const list = [];
  const o = String(origin || '').trim().toUpperCase();
  const d = String(destination || '').trim().toUpperCase();
  if (!o || !d || !departureDate) return list;

  // 1. Яндекс Путешествия (Яндекс Дистрибуция https://yandex.ru/support/travel-distr/ru/steps)
  // Включается через ENABLE_YANDEX_COMPARISON=true (или автоматически при ENABLE_YANDEX_TRAVEL=true с заданным CLID/шаблоном)
  const yandexClid = String(env.YANDEX_TRAVEL_CLID || '').trim();
  const yandexTemplate = String(env.YANDEX_TRAVEL_AFFILIATE_TEMPLATE || '').trim();
  const yandexCompareEnabled =
    isTruthyFlag(env.ENABLE_YANDEX_COMPARISON) ||
    (isTruthyFlag(env.ENABLE_YANDEX_TRAVEL) && Boolean(yandexClid || yandexTemplate));
  if (yandexCompareEnabled && (yandexClid || yandexTemplate)) {
    const subId = `cmp_ya_${userSource}_${o}_${d}`.slice(0, 64);
    const affiliateUrl = buildYandexAffiliateUrl({
      origin: o,
      destination: d,
      departureDate,
      returnDate,
      adults,
      clid: yandexClid,
      vid: String(env.YANDEX_TRAVEL_VID || subId).trim(),
      erid: String(env.YANDEX_TRAVEL_ERID || '').trim(),
      template: yandexTemplate,
    });
    if (affiliateUrl) {
      list.push({
        id: 'yandex',
        marketplace: 'yandex',
        labelRu: 'Яндекс Путешествия',
        labelEn: 'Yandex Travel',
        paymentRegion: 'RU',
        badgeRu: 'Карты РФ · Кэшбэк Плюса',
        badgeEn: 'RU cards · Yandex Travel',
        subId,
        affiliateUrl,
      });
    }
  }

  // 2. Купибилет (cpa.kupibilet.ru / Admitad / Affilza)
  if (isTruthyFlag(env.ENABLE_KUPIBILET)) {
    const subId = `cmp_kb_${userSource}_${o}_${d}`.slice(0, 64);
    const affiliateUrl = buildKupibiletSearchUrl({
      origin: o,
      destination: d,
      departureDate,
      returnDate,
      adults,
      subId,
      partnerCode: String(env.KUPIBILET_PARTNER_CODE || '').trim(),
      template: String(env.KUPIBILET_AFFILIATE_TEMPLATE || '').trim(),
    });
    if (affiliateUrl) {
      list.push({
        id: 'kupibilet',
        marketplace: 'kupibilet',
        labelRu: 'Купибилет',
        labelEn: 'Kupibilet',
        paymentRegion: 'RU',
        badgeRu: 'Карты РФ · Смарт-маршруты',
        badgeEn: 'RU cards · Smart routes',
        subId,
        affiliateUrl,
      });
    }
  }

  // 2. Trip.com (Travelpayouts tp.media или прямой шаблон)
  if (isTruthyFlag(env.ENABLE_TRIP_COM)) {
    const subId = `cmp_trip_${userSource}_${o}_${d}`.slice(0, 64);
    const affiliateUrl = buildTripComSearchUrl({
      origin: o,
      destination: d,
      departureDate,
      returnDate,
      adults,
      subId,
      marker: String(env.TRAVELPAYOUTS_MARKER || '').trim(),
      trs: String(env.TRAVELPAYOUTS_TRS || '').trim(),
      tpProgramId: String(env.TRIP_COM_TP_P_ID || '').trim(),
      template: String(env.TRIP_COM_AFFILIATE_TEMPLATE || '').trim(),
    });
    if (affiliateUrl) {
      list.push({
        id: 'tripcom',
        marketplace: 'tripcom',
        labelRu: 'Trip.com',
        labelEn: 'Trip.com',
        paymentRegion: 'GLOBAL',
        badgeRu: 'Азия и мир · Международные и РФ карты',
        badgeEn: 'Asia & Global · Worldwide cards',
        subId,
        affiliateUrl,
      });
    }
  }

  return list;
}

/**
 * Оборачивает партнёрские URL сравнения в защищённые /go/:token ссылки (noindex, учёт в partner_clicks и Grafana).
 */
export async function createPartnerComparisonRedirects({
  domain,
  actor,
  origin,
  destination,
  departureDate,
  returnDate = null,
  adults = 1,
  env = process.env,
  redisClient = redis,
}) {
  const userSource = actor?.source || 'web';
  const telegramId = actor?.telegramId || null;
  const partners = getConfiguredComparisonPartners(
    { origin, destination, departureDate, returnDate, adults, userSource },
    env
  );

  if (partners.length === 0) return [];

  return Promise.all(
    partners.map(async (partner) => {
      const token = crypto.randomBytes(6).toString('hex');
      await redisClient.setEx(
        `go:${token}`,
        86400,
        JSON.stringify({
          telegramId,
          userSource,
          marketplace: partner.marketplace,
          externalId: `cmp_${partner.id}_${origin}_${destination}_${departureDate}`,
          title: `${origin}-${destination} ${departureDate} (${partner.labelEn})`,
          priceRub: null,
          priceOriginal: null,
          currency: 'RUB',
          origin,
          destination,
          departureDate,
          subId: partner.subId,
          affiliateUrl: partner.affiliateUrl,
        })
      );

      return {
        id: partner.id,
        marketplace: partner.marketplace,
        labelRu: partner.labelRu,
        labelEn: partner.labelEn,
        paymentRegion: partner.paymentRegion,
        badgeRu: partner.badgeRu,
        badgeEn: partner.badgeEn,
        redirectUrl: `${domain}/go/${token}`,
      };
    })
  );
}
