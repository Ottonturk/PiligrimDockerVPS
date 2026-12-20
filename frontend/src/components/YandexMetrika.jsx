'use client';

import { Suspense, useEffect, useRef } from 'react';
import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';
import { setActiveMetrikaId, trackPageHit } from '../lib/analytics.js';

function YandexMetrikaRouteTracker({ counterId }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFirstRender = useRef(true);

  useEffect(() => {
    setActiveMetrikaId(counterId);
  }, [counterId]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const qs = searchParams?.toString();
    const url = qs ? `${pathname}?${qs}` : pathname;
    trackPageHit(url);
  }, [pathname, searchParams]);

  return null;
}

export default function YandexMetrika({ counterId, webvisor = false }) {
  const numericId = Number(counterId);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    return null;
  }

  const initScript = `
    (function(m,e,t,r,i,k,a){
      m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
      m[i].l=1*new Date();
      for (var j = 0; j < document.scripts.length; j++) { if (document.scripts[j].src === r) { return; } }
      k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a);
    })(window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
    window.__PILIGRIM_YM_ID__ = ${numericId};
    ym(${numericId}, "init", {
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true,
      webvisor: ${webvisor ? 'true' : 'false'}
    });
  `;

  return (
    <>
      <Script id="yandex-metrika" strategy="afterInteractive">
        {initScript}
      </Script>
      <noscript>
        <div>
          <img
            src={`https://mc.yandex.ru/watch/${numericId}`}
            style={{ position: 'absolute', left: '-9999px' }}
            alt=""
          />
        </div>
      </noscript>
      <Suspense fallback={null}>
        <YandexMetrikaRouteTracker counterId={numericId} />
      </Suspense>
    </>
  );
}
