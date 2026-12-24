import fs from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { CURATED_ROUTES, getLocalizedRouteBySlug } from '../../lib/routesCatalog.js';
import { getRuntimeSeoConfig } from '../../lib/seo.js';
import { normalizeLocale } from '../../lib/i18n/config.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const WIDTH = 1200;
const HEIGHT = 630;

// Загружаем открытый шрифт с поддержкой кириллицы и латиницы (DejaVu Sans в Docker / кастомный шрифт в public/fonts)
let cachedFontsPromise = null;

async function readFirstExisting(paths) {
  for (const p of paths) {
    try {
      return await fs.readFile(p);
    } catch {
      // пробуем следующий путь
    }
  }
  return null;
}

async function loadOgFonts() {
  if (!cachedFontsPromise) {
    cachedFontsPromise = (async () => {
      const cwd = process.cwd();
      const regularData = await readFirstExisting([
        path.join(cwd, 'public/fonts/og-sans-regular.ttf'),
        '/usr/share/fonts/dejavu/DejaVuSans.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/System/Library/Fonts/Supplemental/Arial.ttf',
      ]);
      const boldData = await readFirstExisting([
        path.join(cwd, 'public/fonts/og-sans-bold.ttf'),
        '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
      ]);

      const fonts = [];
      if (regularData) {
        fonts.push({ name: 'PiligrimSans', data: regularData, style: 'normal', weight: 400 });
      }
      if (boldData) {
        fonts.push({ name: 'PiligrimSans', data: boldData, style: 'normal', weight: 700 });
      }
      return fonts;
    })();
  }
  return cachedFontsPromise;
}

function getCategoryTheme(category) {
  if (category === 'exotic') {
    return {
      bg: 'linear-gradient(135deg, #072f3b 0%, #0d5c63 52%, #138a72 100%)',
      orb: 'rgba(45, 212, 191, 0.22)',
      pillBg: 'rgba(16, 185, 129, 0.22)',
      pillBorder: 'rgba(110, 231, 183, 0.45)',
      pillText: '#d1fae5',
      accent: '#34d399',
    };
  }
  if (category === 'asia') {
    // Лёгкий акцент в духе японской эстетики (индиго + киноварь) — органично для будущего редизайна
    return {
      bg: 'linear-gradient(135deg, #161b33 0%, #1e2d5a 55%, #3b1d38 100%)',
      orb: 'rgba(239, 68, 68, 0.24)',
      pillBg: 'rgba(244, 63, 94, 0.2)',
      pillBorder: 'rgba(253, 164, 175, 0.45)',
      pillText: '#ffe4e6',
      accent: '#fb7185',
    };
  }
  return {
    bg: 'linear-gradient(135deg, #07223d 0%, #0b3b66 52%, #0f5da8 100%)',
    orb: 'rgba(56, 189, 248, 0.22)',
    pillBg: 'rgba(56, 189, 248, 0.18)',
    pillBorder: 'rgba(125, 211, 252, 0.4)',
    pillText: '#e0f2fe',
    accent: '#38bdf8',
  };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const locale = normalizeLocale(searchParams.get('locale'));
  const type = String(searchParams.get('type') || 'home').trim().toLowerCase();
  const slug = String(searchParams.get('slug') || '').trim().toLowerCase();
  const isEn = locale === 'en';
  const seo = getRuntimeSeoConfig();
  const domainLabel = seo.siteUrl.replace(/^https?:\/\//, '');

  // Строго проверяем slug по курируемому каталогу — исключаем генерацию произвольных картинок злоумышленниками
  const route = slug ? getLocalizedRouteBySlug(slug, locale) : null;
  const theme = getCategoryTheme(route?.category || 'popular');

  let eyebrow = isEn ? 'Independent Flight Metasearch' : 'Независимый метапоисковик авиабилетов';
  let title = isEn ? 'Transparent flight comparison' : 'Честный поиск и сравнение авиабилетов';
  let subtitle = isEn
    ? `Low-fare calendar across ${CURATED_ROUTES.length} curated routes, baggage & payment filters — no hidden fees`
    : `Календарь низких цен по ${CURATED_ROUTES.length} направлениям, фильтры багажа и оплаты — без скрытых комиссий`;
  let badges = isEn
    ? ['Zero commission', 'Fare calendar', 'RU & Global cards']
    : ['Без комиссии', 'Календарь цен', 'Карты РФ и Global'];
  let iataBadge = '';

  if (route) {
    iataBadge = `${route.origin} → ${route.destination}`;
    eyebrow = `${route.country} · ${isEn ? 'Flight time' : 'В пути'}: ${route.avgDuration}`;
    title = isEn
      ? `Flights ${route.originName} — ${route.destinationName}`
      : `Авиабилеты ${route.originName} — ${route.destinationName}`;
    subtitle = isEn
      ? `Low-fare calendar, airlines, airports, and daily price trends — no hidden fees`
      : `Календарь дешёвых дат, авиакомпании, аэропорты и динамика цен по дням — без комиссии`;
    badges = [
      route.directAvailable
        ? isEn
          ? 'Direct flights available'
          : 'Есть прямые рейсы'
        : isEn
          ? 'Smart connections'
          : 'Удобные стыковки',
      isEn ? 'Low-fare calendar' : 'Календарь низких цен',
      isEn ? 'No hidden fees' : 'Без наценок',
    ];
  } else if (type === 'flights') {
    eyebrow = isEn ? 'Curated Route Directory' : 'Каталог направлений';
    title = isEn
      ? `${CURATED_ROUTES.length} Popular, Exotic & Asian Destinations`
      : `${CURATED_ROUTES.length} популярных, экзотических и азиатских направлений`;
    subtitle = isEn
      ? 'Inspect daily price charts, airlines, airports, and direct or connecting options'
      : 'Графики цен по дням, авиакомпании, аэропорты и сравнение прямых и стыковочных рейсов';
  }

  const fonts = await loadOgFonts();
  const fontFamily = fonts.length > 0 ? 'PiligrimSans, sans-serif' : 'sans-serif';

  const image = new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          background: theme.bg,
          color: '#ffffff',
          fontFamily,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Декоративные геометрические круги (100% процедурная графика, без сторонних изображений) */}
        <div
          style={{
            position: 'absolute',
            right: '-90px',
            top: '-90px',
            width: '440px',
            height: '440px',
            borderRadius: '999px',
            background: theme.orb,
            display: 'flex',
          }}
        />
        <div
          style={{
            position: 'absolute',
            right: '60px',
            top: '56px',
            width: '240px',
            height: '240px',
            borderRadius: '999px',
            border: '2px solid rgba(255, 255, 255, 0.14)',
            display: 'flex',
          }}
        />

        {/* Верхняя строка: бренд + язык + IATA */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '14px',
                background: 'rgba(255, 255, 255, 0.16)',
                border: '1px solid rgba(255, 255, 255, 0.26)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '28px',
                fontWeight: 700,
              }}
            >
              ✈
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '28px', fontWeight: 700, letterSpacing: '-0.02em' }}>
                {seo.brandName}
              </span>
              <span style={{ fontSize: '18px', color: 'rgba(255, 255, 255, 0.78)' }}>
                {eyebrow}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {iataBadge ? (
              <div
                style={{
                  padding: '10px 22px',
                  borderRadius: '999px',
                  background: theme.pillBg,
                  border: `1.5px solid ${theme.pillBorder}`,
                  color: theme.pillText,
                  fontSize: '24px',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  display: 'flex',
                }}
              >
                {iataBadge}
              </div>
            ) : null}
            <div
              style={{
                padding: '10px 18px',
                borderRadius: '999px',
                background: 'rgba(255, 255, 255, 0.12)',
                border: '1px solid rgba(255, 255, 255, 0.24)',
                fontSize: '18px',
                fontWeight: 700,
                display: 'flex',
              }}
            >
              {isEn ? 'EN-GB' : 'RU'}
            </div>
          </div>
        </div>

        {/* Основной заголовок и описание */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '980px' }}>
          <div
            style={{
              fontSize: title.length > 42 ? '52px' : '62px',
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: '-0.025em',
              display: 'flex',
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: '26px',
              lineHeight: 1.38,
              color: 'rgba(255, 255, 255, 0.86)',
              display: 'flex',
            }}
          >
            {subtitle}
          </div>
        </div>

        {/* Нижняя панель с бейджами преимуществ и доменом */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: '24px',
            borderTop: '1px solid rgba(255, 255, 255, 0.2)',
          }}
        >
          <div style={{ display: 'flex', gap: '12px' }}>
            {badges.map((text) => (
              <div
                key={text}
                style={{
                  padding: '8px 18px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.12)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  fontSize: '19px',
                  color: '#f8fafc',
                  display: 'flex',
                }}
              >
                {text}
              </div>
            ))}
          </div>

          <div
            style={{
              fontSize: '24px',
              fontWeight: 700,
              color: theme.accent,
              display: 'flex',
            }}
          >
            {domainLabel}
          </div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: fonts.length > 0 ? fonts : undefined,
      headers: {
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    }
  );

  return image;
}
