'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CONSENT_ACCEPTED,
  CONSENT_NECESSARY,
  OPEN_CONSENT_EVENT,
  readStoredConsent,
  writeStoredConsent,
} from '../lib/consent.js';
import { getLocaleFromPathname, localizePath } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

export default function CookieConsentBanner() {
  const pathname = usePathname() || '/';
  const locale = getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).consent;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const existing = readStoredConsent();
    if (!existing) {
      setVisible(true);
    }

    const handleOpen = () => setVisible(true);
    window.addEventListener(OPEN_CONSENT_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, handleOpen);
  }, []);

  if (!visible) return null;

  const handleChoice = (choice) => {
    writeStoredConsent(choice);
    setVisible(false);
  };

  return (
    <aside className="cookie-banner" role="dialog" aria-label={dict.bannerTitle}>
      <div className="container cookie-banner__inner">
        <div className="cookie-banner__text">
          <strong>{dict.bannerTitle}:</strong> {dict.bannerText}{' '}
          <Link href={localizePath('/analytics', locale)} onClick={() => setVisible(false)}>
            {dict.moreLink}
          </Link>
          {' · '}
          <Link href={localizePath('/privacy', locale)} onClick={() => setVisible(false)}>
            {dict.privacyLink}
          </Link>
        </div>
        <div className="cookie-banner__actions">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => handleChoice(CONSENT_NECESSARY)}
          >
            {dict.necessaryBtn}
          </button>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => handleChoice(CONSENT_ACCEPTED)}
          >
            {dict.acceptBtn}
          </button>
        </div>
      </div>
    </aside>
  );
}
