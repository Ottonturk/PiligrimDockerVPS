'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

const TelegramContext = createContext({
  isTma: false,
  telegramUserId: null,
  colorScheme: 'light',
  openPartnerLink: (url) => {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
  },
});

export function useTelegram() {
  return useContext(TelegramContext);
}

/**
 * Best-practice провайдер Telegram Mini App (TMA):
 * - определяет запуск внутри Telegram (window.Telegram.WebApp.initData) или preview (?tma=1);
 * - вызывает ready() + expand(), применяет цветовую схему и класс html.is-tma;
 * - управляет нативной кнопкой BackButton на внутренних страницах;
 * - открывает внешние партнёрские ссылки (/go/:token) через tg.openLink(), не закрывая Mini App.
 */
export function TelegramProvider({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState({
    isTma: false,
    telegramUserId: null,
    colorScheme: 'light',
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const tg = window.Telegram?.WebApp;
    const params = new URLSearchParams(window.location.search);
    const forcedTma = params.get('tma') === '1';
    const hasRealTma = Boolean(tg && (tg.initData || tg.initDataUnsafe?.user));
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
      colorScheme: scheme,
    });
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

  const value = useMemo(
    () => ({
      ...state,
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
    [state]
  );

  return <TelegramContext.Provider value={value}>{children}</TelegramContext.Provider>;
}
