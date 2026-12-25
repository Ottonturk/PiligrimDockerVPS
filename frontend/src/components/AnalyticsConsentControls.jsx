'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  CONSENT_ACCEPTED,
  CONSENT_EVENT,
  CONSENT_NECESSARY,
  readStoredConsent,
  writeStoredConsent,
} from '../lib/consent.js';
import { getLocaleFromPathname } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

export default function AnalyticsConsentControls({ locale: localeProp }) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).consent;
  const [status, setStatus] = useState(null);

  useEffect(() => {
    setStatus(readStoredConsent());
    const onChange = (e) => setStatus(e?.detail || readStoredConsent());
    window.addEventListener(CONSENT_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_EVENT, onChange);
  }, []);

  const statusText =
    status === CONSENT_ACCEPTED
      ? dict.statusAccepted
      : status === CONSENT_NECESSARY
        ? dict.statusNecessary
        : dict.statusUnset;

  return (
    <div className="consent-panel">
      <div className="consent-panel__status">
        <span>{dict.currentStatusLabel}</span>{' '}
        <strong>{statusText}</strong>
      </div>
      <div className="consent-panel__actions">
        <button
          type="button"
          className={`btn btn--sm ${status === CONSENT_ACCEPTED ? 'btn--primary' : 'btn--secondary'}`}
          onClick={() => setStatus(writeStoredConsent(CONSENT_ACCEPTED))}
        >
          {dict.acceptBtn}
        </button>
        <button
          type="button"
          className={`btn btn--sm ${status === CONSENT_NECESSARY ? 'btn--primary' : 'btn--secondary'}`}
          onClick={() => setStatus(writeStoredConsent(CONSENT_NECESSARY))}
        >
          {dict.necessaryBtn}
        </button>
      </div>
    </div>
  );
}
