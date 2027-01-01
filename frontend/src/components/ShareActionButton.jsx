'use client';

import { useState } from 'react';
import { buildTelegramShareIntentUrl, buildUtmUrl } from '../lib/shareUtils.js';
import { trackGoal } from '../lib/analytics.js';
import { useTelegram } from './TelegramProvider.jsx';

/**
 * Компактная кнопка «Поделиться» (Web Share API / копирование UTM-ссылки + Telegram Share)
 * для карточек билетов, графиков цен и региональных подборок.
 */
export default function ShareActionButton({
  url,
  text,
  title = '',
  campaign = 'general',
  content = '',
  locale = 'ru',
  label,
  compact = false,
}) {
  const [copied, setCopied] = useState(false);
  const { isTma, openPartnerLink, canShowTelegramShare } = useTelegram();
  const isEn = locale === 'en';
  const showTgShare = isTma || canShowTelegramShare(locale);

  const defaultLabel = isEn ? 'Share' : 'Поделиться';
  const copiedLabel = isEn ? 'Link copied ✓' : 'Ссылка скопирована ✓';

  const webUtmUrl = buildUtmUrl(url, {
    source: isTma ? 'piligrim_tma' : 'piligrim_web',
    medium: 'share',
    campaign,
    content,
  });

  const tgUtmUrl = buildUtmUrl(url, {
    source: isTma ? 'piligrim_tma_tg_share' : 'piligrim_web_tg_share',
    medium: 'share',
    campaign,
    content,
  });

  const tgShareHref = buildTelegramShareIntentUrl(tgUtmUrl, text);

  const handleShareClick = async () => {
    trackGoal('share_click', {
      campaign,
      content,
      channel: 'web_or_copy',
      locale,
    });

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && !isTma) {
      try {
        await navigator.share({
          title: title || text,
          text,
          url: webUtmUrl,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(webUtmUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2400);
        return;
      }
    } catch {
      // Fallback ниже
    }

    if (typeof window !== 'undefined') {
      window.prompt(isEn ? 'Copy share link:' : 'Скопируйте ссылку:', webUtmUrl);
    }
  };

  const handleTelegramClick = (e) => {
    trackGoal('share_click', {
      campaign,
      content,
      channel: 'telegram',
      locale,
    });
    if (isTma) {
      e.preventDefault();
      openPartnerLink(tgShareHref);
    }
  };

  return (
    <div className={`share-actions${compact ? ' share-actions--compact' : ''}`}>
      <button
        type="button"
        className={`btn btn--secondary btn--sm share-btn${copied ? ' share-btn--copied' : ''}`}
        onClick={handleShareClick}
        title={isEn ? 'Copy or share link with UTM tracking' : 'Поделиться или скопировать ссылку'}
      >
        {copied ? copiedLabel : `📤 ${label || defaultLabel}`}
      </button>

      {showTgShare ? (
        <a
          href={tgShareHref}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn--secondary btn--sm share-btn share-btn--tg"
          onClick={handleTelegramClick}
          title={isEn ? 'Share in Telegram' : 'Отправить в Telegram'}
          aria-label={isEn ? 'Share in Telegram' : 'Отправить в Telegram'}
        >
          ✈ TG
        </a>
      ) : null}
    </div>
  );
}
