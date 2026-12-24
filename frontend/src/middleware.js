import { NextResponse } from 'next/server';
import { getLocaleFromPathname } from './lib/i18n/config.js';

export function middleware(request) {
  const locale = getLocaleFromPathname(request.nextUrl.pathname);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-piligrim-locale', locale);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|go/|og|favicon.ico|robots.txt|sitemap.xml|icon.svg).*)',
  ],
};
