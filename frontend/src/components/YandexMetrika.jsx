'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';
import { setActiveMetrikaId, trackPageHit } from '../lib/analytics.js';
import { CONSENT_ACCEPTED, CONSENT_EVENT, readStoredConsent } from '../lib/consent.js';

function YandexMetrikaRouteTracker({ counterId, enabled }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (enabled) {
      window[`disableYaCounter${counterId}`] = false;
      setActiveMetrikaId(counterId);
    } else {
      window[`disableYaCounter${counterId}`] = true;
      window.__PILIGRIM_YM_ID__ = 0;
    }
  }, [counterId, enabled]);

  useEffect(() => {
    if (!enabled) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const qs = searchParams?.toString();
    const url = qs ? `${pathname}?${qs}` : pathname;
    trackPageHit(url);
  }, [pathname, searchParams, enabled]);

  return null;
}

export default function YandexMetrika({ counterId, webvisor = false }) {
  const numericId = Number(counterId);
  const [consent, setConsent] = useState(null);

  useEffect(() => {
    setConsent(readStoredConsent());
    const handleConsentChange = (event) => {
      setConsent(event?.detail || readStoredConsent());
    };
    window.addEventListener(CONSENT_EVENT, handleConsentChange);
    return () => window.removeEventListener(CONSENT_EVENT, handleConsentChange);
  }, []);

  if (!Number.isFinite(numericId) || numericId <= 0) {
    return null;
  }

  // Строгий режим согласия (152-ФЗ / UK GDPR): загружаем счётчик только при явном согласии пользователя
  const analyticsAllowed = consent === CONSENT_ACCEPTED;

  const initScript = `
    (function(m,e,t,r,i,k,a){
      m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
      m[i].l=1*new Date();
      for (var j = 0; j < document.scripts.length; j++) { if (document.scripts[j].src === r) { return; } }
      k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a);
    })(window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
    window["disableYaCounter${numericId}"] = false;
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
      {analyticsAllowed && (
        <Script id="yandex-metrika" strategy="afterInteractive">
          {initScript}
        </Script>
      )}
      <Suspense fallback={null}>
        <YandexMetrikaRouteTracker counterId={numericId} enabled={analyticsAllowed} />
      </Suspense>
    </>
  );
}
