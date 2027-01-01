'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { isTelegramFeatureEnabled, normalizeTelegramMode } from '../lib/seo.js';

const TELEGRAM_SDK_URL = 'https://telegram.org/js/telegram-web-app.js';

const TelegramContext = createContext({
  isTma: false,
  telegramUserId: null,
  initData: '',
  hasVerifiedInitData: false,
  colorScheme: 'light',
  botUsername: 'PilgrimTravel_bot',
  telegramUiMode: 'all',
  telegramShareMode: 'all',
  canShowTelegramUi: () => true,
  canShowTelegramShare: () => true,
  openPartnerLink: (url) => {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
  },
});

export function useTelegram() {
  return useContext(TelegramContext);
}

/**
 * Определяем, открыт ли сайт внутри Telegram Mini App / WebView,
 * без блокирующей загрузки telegram-web-app.js для обычных браузеров и поисковых роботов.
 */
function detectTelegramContext() {
  if (typeof window === 'undefined') return { likelyTma: false, forcedTma: false };

  const params = new URLSearchParams(window.location.search);
  const forcedTma = params.get('tma') === '1';
  const hash = String(window.location.hash || '');
  const search = String(window.location.search || '');
  const ua = String(navigator.userAgent || '');

  const hasWebAppObject = Boolean(window.Telegram?.WebApp);
  const hasNativeProxy = Boolean(window.TelegramWebviewProxy || window.TelegramGameProxy);
  const hasTgHashParams =
    hash.includes('tgWebAppData=') ||
    hash.includes('tgWebAppVersion=') ||
    hash.includes('tgWebAppPlatform=');
  const hasTgQueryParam = search.includes('tgWebAppStartParam=');
  const hasTelegramUa = /Telegram/i.test(ua);

  return {
    forcedTma,
    likelyTma:
      forcedTma ||
      hasWebAppObject ||
      hasNativeProxy ||
      hasTgHashParams ||
      hasTgQueryParam ||
      hasTelegramUa,
  };
}

function loadTelegramSdkOnce() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(null);
    if (window.Telegram?.WebApp) return resolve(window.Telegram.WebApp);

    const existing = document.querySelector(`script[src="${TELEGRAM_SDK_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Telegram?.WebApp || null), { once: true });
      existing.addEventListener('error', () => resolve(null), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = TELEGRAM_SDK_URL;
    script.async = true;
    script.onload = () => resolve(window.Telegram?.WebApp || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

/**
 * Best-practice провайдер Telegram Mini App (TMA):
 * - не замедляет обычный веб-трафик и поисковых роботов (SDK грузится только в контексте Telegram);
 * - определяет запуск внутри Telegram (window.Telegram.WebApp.initData) или preview (?tma=1);
 * - передаёт подписанную строку initData для авторизованных запросов (/api/v1/alerts);
 * - вызывает ready() + expand(), применяет цветовую схему и класс html.is-tma;
 * - управляет нативной кнопкой BackButton на внутренних страницах;
 * - открывает внешние партнёрские ссылки (/go/:token) через tg.openLink(), не закрывая Mini App.
 */
export function TelegramProvider({
  children,
  botUsername = 'PilgrimTravel_bot',
  telegramUiMode = 'all',
  telegramShareMode = 'all',
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState({
    isTma: false,
    telegramUserId: null,
    initData: '',
    hasVerifiedInitData: false,
    colorScheme: 'light',
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let cancelled = false;
    const { likelyTma, forcedTma } = detectTelegramContext();

    if (!likelyTma) {
      document.documentElement.classList.remove('is-tma');
      return;
    }

    const applyTelegramState = (tg) => {
      if (cancelled) return;
      const rawInitData = String(tg?.initData || '').trim();
      const hasRealTma = Boolean(tg && (rawInitData || tg.initDataUnsafe?.user));
      const isTma = hasRealTma || forcedTma;

      if (!isTma) {
        document.documentElement.classList.remove('is-tma');
        return;
      }

      document.documentElement.classList.add('is-tma');
      const scheme = tg?.colorScheme === 'dark' ? 'dark' : 'light';
      document.documentElement.dataset.theme = scheme;

      if (tg) {
        try {
          tg.ready();
          tg.expand();
        } catch {}
      }

      setState({
        isTma: true,
        telegramUserId: tg?.initDataUnsafe?.user?.id ? String(tg.initDataUnsafe.user.id) : null,
        initData: rawInitData,
        hasVerifiedInitData: Boolean(rawInitData),
        colorScheme: scheme,
      });
    };

    if (window.Telegram?.WebApp) {
      applyTelegramState(window.Telegram.WebApp);
    } else if (forcedTma) {
      applyTelegramState(null);
    } else {
      loadTelegramSdkOnce().then(applyTelegramState);
    }

    return () => {
      cancelled = true;
    };
  }, []);

  // Управляем нативной кнопкой «Назад» в Telegram Mini App
  useEffect(() => {
    if (typeof window === 'undefined' || !state.isTma) return;
    const tg = window.Telegram?.WebApp;
    const backBtn = tg?.BackButton;
    if (!backBtn) return;

    const handleBack = () => {
      if (window.history.length > 1) {
        router.back();
      } else {
        router.push('/');
      }
    };

    if (pathname && pathname !== '/') {
      backBtn.show();
      backBtn.onClick(handleBack);
    } else {
      backBtn.hide();
    }

    return () => {
      try {
        backBtn.offClick(handleBack);
      } catch {}
    };
  }, [pathname, router, state.isTma]);

  const normalizedUiMode = normalizeTelegramMode(telegramUiMode, 'all');
  const normalizedShareMode = normalizeTelegramMode(telegramShareMode, normalizedUiMode);

  const value = useMemo(
    () => ({
      ...state,
      botUsername: String(botUsername || 'PilgrimTravel_bot').replace(/^@/, ''),
      telegramUiMode: normalizedUiMode,
      telegramShareMode: normalizedShareMode,
      canShowTelegramUi: (loc = 'ru') => isTelegramFeatureEnabled(normalizedUiMode, loc),
      canShowTelegramShare: (loc = 'ru') => isTelegramFeatureEnabled(normalizedShareMode, loc),
      openPartnerLink: (url) => {
        if (typeof window === 'undefined' || !url) return;
        const absoluteUrl = url.startsWith('http') ? url : `${window.location.origin}${url}`;
        const tg = window.Telegram?.WebApp;
        if (state.isTma && tg?.openLink) {
          try {
            tg.openLink(absoluteUrl);
            return;
          } catch {}
        }
        window.open(absoluteUrl, '_blank', 'noopener,noreferrer');
      },
    }),
    [state, botUsername, normalizedUiMode, normalizedShareMode]
  );

  return <TelegramContext.Provider value={value}>{children}</TelegramContext.Provider>;
}
