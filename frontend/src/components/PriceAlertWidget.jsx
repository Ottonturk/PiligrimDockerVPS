'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { formatPrice, formatShortDate } from '../lib/formatters.js';
import { buildAlertBotDeepLink, suggestTargetPriceRub } from '../lib/alertsHelper.js';
import { trackGoal } from '../lib/analytics.js';
import { useTelegram } from './TelegramProvider.jsx';
import { useCurrency } from './CurrencyProvider.jsx';
import { getLocaleFromPathname, localizePath } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

export default function PriceAlertWidget({
  locale: localeProp,
  origin,
  destination,
  departureDate,
  bestPriceRub = null,
}) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).alerts;

  const { hasVerifiedInitData, initData, botUsername, canShowTelegramUi } = useTelegram();
  const { currency, formatConvertedPrice } = useCurrency();
  const [expanded, setExpanded] = useState(false);
  const [priceInput, setPriceInput] = useState(() => String(suggestTargetPriceRub(bestPriceRub)));
  const [userEdited, setUserEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAlert, setSavedAlert] = useState(null);
  const [error, setError] = useState('');
  const [alreadyConsented, setAlreadyConsented] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);

  useEffect(() => {
    setSavedAlert(null);
    setError('');
    setUserEdited(false);
    setPriceInput(String(suggestTargetPriceRub(bestPriceRub)));
  }, [origin, destination, departureDate]);

  useEffect(() => {
    if (!expanded || !hasVerifiedInitData || !initData || alreadyConsented) return;
    let active = true;
    fetch('/api/v1/users/consent', {
      headers: { 'X-Telegram-Init-Data': initData },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.consented) {
          setAlreadyConsented(true);
          setConsentChecked(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [expanded, hasVerifiedInitData, initData, alreadyConsented]);

  useEffect(() => {
    if (!userEdited && bestPriceRub) {
      setPriceInput(String(suggestTargetPriceRub(bestPriceRub)));
    }
  }, [bestPriceRub, userEdited]);

  if (!origin || !destination || !departureDate) {
    return null;
  }

  // Если Telegram UI скрыт для данной версии сайта (TELEGRAM_UI_MODE=en_only|off) и мы не внутри Mini App
  if (!hasVerifiedInitData && !canShowTelegramUi(locale)) {
    return null;
  }

  const parsedPrice = Math.round(Number(String(priceInput).replace(/[^\d]/g, '')) || 0);
  const botDeepLink = buildAlertBotDeepLink({
    botUsername,
    origin,
    destination,
    departureDate,
    targetPriceRub: parsedPrice >= 500 ? parsedPrice : suggestTargetPriceRub(bestPriceRub),
  });

  const handleTmaSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!Number.isFinite(parsedPrice) || parsedPrice < 500 || parsedPrice > 2_000_000) {
      setError(dict.errInvalidPrice);
      return;
    }

    if (!alreadyConsented && !consentChecked) {
      setError(dict.errConsentRequired);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/v1/alerts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Init-Data': initData,
        },
        body: JSON.stringify({
          origin,
          destination,
          departureDate,
          targetPriceRub: parsedPrice,
          consentAccepted: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || dict.errSaveFailed);
        return;
      }

      setAlreadyConsented(true);
      setSavedAlert(data.alert || { origin, destination, departureDate, targetPriceRub: parsedPrice });
      trackGoal('alert_created', {
        origin,
        destination,
        targetPriceRub: parsedPrice,
        channel: 'tma',
        locale,
      });
    } catch {
      setError(dict.errNetworkSave);
    } finally {
      setSaving(false);
    }
  };

  if (savedAlert) {
    return (
      <div className="alert-widget alert-widget--saved">
        <div className="alert-widget__row">
          <div>
            <strong>{dict.widgetSavedPrefix}</strong> {savedAlert.origin} → {savedAlert.destination} (
            {formatShortDate(savedAlert.departureDate, locale)}) {dict.widgetSavedUpTo}{' '}
            <strong>{formatConvertedPrice(savedAlert.targetPriceRub, 'RUB', locale)}</strong>
            {currency !== 'RUB' ? ` (${formatPrice(savedAlert.targetPriceRub, 'RUB', locale)})` : ''}. @{botUsername}{' '}
            {dict.widgetSavedBotNote}
          </div>
          <Link
            href={localizePath('/alerts', locale)}
            className="btn btn--secondary btn--sm"
            style={{ flexShrink: 0 }}
          >
            {dict.widgetMyAlerts}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="alert-widget">
      <div className="alert-widget__row">
        <div className="alert-widget__summary">
          <strong>
            {dict.widgetTrackPrefix} {origin} → {destination}
          </strong>{' '}
          <span className="alert-widget__meta">({formatShortDate(departureDate, locale)})</span>
          {bestPriceRub ? (
            <span className="alert-widget__meta">
              {' '}
              · {dict.widgetNowFrom} {formatConvertedPrice(bestPriceRub, 'RUB', locale)}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
        >
          {expanded ? dict.widgetHide : dict.widgetExpand}
        </button>
      </div>

      {expanded && (
        <form className="alert-widget__form" onSubmit={handleTmaSubmit}>
          <div className="alert-widget__input-group">
            <label htmlFor="alert-target-price" className="field__label">
              {dict.widgetInputLabel}
            </label>
            <input
              id="alert-target-price"
              type="number"
              inputMode="numeric"
              min={500}
              max={2000000}
              step={500}
              className="field__input"
              value={priceInput}
              onChange={(e) => {
                setUserEdited(true);
                setPriceInput(e.target.value);
              }}
            />
          </div>

          {hasVerifiedInitData ? (
            <>
              {!alreadyConsented && (
                <label className="alert-consent-check" style={{ gridColumn: '1 / -1' }}>
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => {
                      setConsentChecked(e.target.checked);
                      if (e.target.checked) setError('');
                    }}
                  />
                  <span>
                    {dict.consentCheckboxPrefix}{' '}
                    <Link href={localizePath('/consent', locale)}>{dict.consentCheckboxLink}</Link>{' '}
                    {dict.consentCheckboxSuffix}
                    <Link href={localizePath('/privacy', locale)}>{dict.consentPrivacyLink}</Link>)
                  </span>
                </label>
              )}
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? dict.widgetSaving : dict.widgetSaveTma}
              </button>
            </>
          ) : (
            <a
              href={botDeepLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--primary"
              onClick={() => {
                trackGoal('alert_created', {
                  origin,
                  destination,
                  targetPriceRub: parsedPrice >= 500 ? parsedPrice : suggestTargetPriceRub(bestPriceRub),
                  channel: 'web_deeplink',
                  locale,
                });
              }}
            >
              {dict.widgetSaveWebPrefix} @{botUsername} →
            </a>
          )}

          {error && (
            <p className="search-form__error" role="alert" style={{ gridColumn: '1 / -1', margin: 0 }}>
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
