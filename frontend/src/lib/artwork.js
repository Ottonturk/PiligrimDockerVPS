import fs from 'node:fs';
import path from 'node:path';

/**
 * Резолвер авторской/заказной графики из frontend/public/art/.
 * Позволяет дизайнеру/владельцу просто положить готовые файлы (WebP/PNG/JPG/SVG)
 * без правки React-компонентов: при отсутствии файла используется процедурный японский декор.
 */

const ALLOWED_EXTS = ['.webp', '.png', '.jpg', '.jpeg', '.svg'];

function resolvePublicArtPath(relativeWithoutExt) {
  const clean = String(relativeWithoutExt || '').replace(/[^a-zA-Z0-9/_-]/g, '');
  if (!clean || clean.includes('..')) return null;

  const baseDir = path.join(process.cwd(), 'public', 'art');
  for (const ext of ALLOWED_EXTS) {
    const absPath = path.join(baseDir, `${clean}${ext}`);
    try {
      if (fs.existsSync(absPath)) {
        return `/art/${clean}${ext}`;
      }
    } catch {
      // ignore fs errors
    }
  }
  return null;
}

export function getHeroArtworkUrl() {
  return resolvePublicArtPath('hero');
}

export function getRouteArtworkUrl(slug, category = 'popular') {
  const safeSlug = String(slug || '').trim().toLowerCase();
  if (safeSlug) {
    const exact = resolvePublicArtPath(`routes/${safeSlug}`);
    if (exact) return exact;
  }
  const safeCategory = String(category || 'popular').trim().toLowerCase();
  return resolvePublicArtPath(`categories/${safeCategory}`);
}

export function getRouteVisualVariant(category = 'popular') {
  if (category === 'deals') return 'deals';
  if (category === 'exotic') return 'exotic';
  if (category === 'asia') return 'asia';
  return 'popular';
}
