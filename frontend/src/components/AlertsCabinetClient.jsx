'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { formatPrice, formatShortDate } from '../lib/formatters.js';
import { buildAlertsCabinetBotLink } from '../lib/alertsHelper.js';
import { useTelegram } from './TelegramProvider.jsx';
import { useCurrency } from './CurrencyProvider.jsx';
import { getLocaleFromPathname, localizePath } from '../lib/i18n/config.js';
import { getDictionary } from '../lib/i18n/dictionaries.js';

export default function AlertsCabinetClient({ locale: localeProp }) {
  const pathname = usePathname() || '/';
  const locale = localeProp || getLocaleFromPathname(pathname);
  const dict = getDictionary(locale).alerts;

  const { hasVerifiedInitData, initData, botUsername, canShowTelegramUi } = useTelegram();
  const { currency, formatConvertedPrice } = useCurrency();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editPrice, setEditPrice] = useState('');
  const [confirmErase, setConfirmErase] = useState(false);
  const [erasingData, setErasingData] = useState(false);
  const [erasedNotice, setErasedNotice] = useState('');

  const loadAlerts = useCallback(async () => {
    if (!hasVerifiedInitData || !initData) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/v1/alerts', {
        headers: { 'X-Telegram-Init-Data': initData },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || dict.errLoad);
        setAlerts([]);
      } else {
        setAlerts(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      setError(dict.errLoad);
    } finally {
      setLoading(false);
    }
  }, [hasVerifiedInitData, initData, dict.errLoad]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleDelete = async (alertId) => {
    if (!initData) return;
    setBusyId(alertId);
    setError('');
    try {
      const res = await fetch(`/api/v1/alerts/${encodeURIComponent(alertId)}`, {
        method: 'DELETE',
        headers: { 'X-Telegram-Init-Data': initData },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || dict.errDelete);
      } else {
        setAlerts((prev) => prev.filter((item) => item.id !== alertId));
      }
    } catch {
      setError(dict.errDelete);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (alert) => {
    const nextPrice = Math.round(Number(String(editPrice).replace(/[^\d]/g, '')) || 0);
    if (!Number.isFinite(nextPrice) || nextPrice < 500 || nextPrice > 2_000_000) {
      setError(dict.errInvalidPrice);
      return;
    }

    setBusyId(alert.id);
    setError('');
    try {
      const res = await fetch('/api/v1/alerts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Init-Data': initData,
        },
        body: JSON.stringify({
          origin: alert.origin,
          destination: alert.destination,
          departureDate: alert.departureDate,
          targetPriceRub: nextPrice,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || dict.errUpdate);
      } else if (data.alert) {
        setAlerts((prev) => prev.map((item) => (item.id === alert.id ? data.alert : item)));
        setEditingId(null);
      }
    } catch {
      setError(dict.errUpdate);
    } finally {
      setBusyId(null);
    }
  };

  const handleEraseAllData = async () => {
    if (!initData) return;
    setErasingData(true);
    setError('');
    setErasedNotice('');
    try {
      const res = await fetch('/api/v1/users/me', {
        method: 'DELETE',
        headers: { 'X-Telegram-Init-Data': initData },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || dict.errDeleteData);
      } else {
        setAlerts([]);
        setConfirmErase(false);
        setErasedNotice(dict.deleteDataDone);
      }
    } catch {
      setError(dict.errDeleteData);
    } finally {
      setErasingData(false);
    }
  };

  if (!hasVerifiedInitData) {
    if (!canShowTelegramUi(locale)) {
      const isEn = locale === 'en';
      return (
        <div className="card prose">
          <h2 style={{ marginTop: 0 }}>
            {isEn ? 'Price drop alerts' : 'Подписки на снижение цен'}
          </h2>
          <p>
            {isEn
              ? 'External messenger notifications are currently disabled for this regional version of the website. You can still compare live fares and low-fare calendars directly on the site.'
              : 'Уведомления через внешние мессенджеры отключены для данной региональной версии сайта. Вы по-прежнему можете сравнивать актуальные тарифы и графики низких цен прямо на сайте.'}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '18px' }}>
            <Link href={localizePath('/explore', locale)} className="btn btn--primary">
              {isEn ? 'Where to fly →' : 'Куда улететь →'}
            </Link>
            <Link href={localizePath('/', locale)} className="btn btn--secondary">
              {dict.webToSearch}
            </Link>
          </div>
        </div>
      );
    }

    const botLink = buildAlertsCabinetBotLink(botUsername);
    return (
      <div className="card prose">
        <h2 style={{ marginTop: 0 }}>{dict.webTitle}</h2>
        <p>
          {dict.webText1Prefix} <strong>@{botUsername}</strong>
          {dict.webText1Suffix}
        </p>
        <p>{dict.webText2}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '18px' }}>
          <a
            href={botLink}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--primary"
          >
            {dict.webOpenBot} @{botUsername} →
          </a>
          <Link href={localizePath('/', locale)} className="btn btn--secondary">
            {dict.webToSearch}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="results-toolbar">
        <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
          {dict.activeCount} <strong>{alerts.length}</strong> ({dict.sharedBase} @{botUsername})
        </p>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={loading}
            onClick={loadAlerts}
          >
            {loading ? dict.refreshing : dict.refresh}
          </button>
          <Link href={localizePath('/', locale)} className="btn btn--primary btn--sm">
            {dict.newSearch}
          </Link>
        </div>
      </div>

      {error && (
        <div
          className="card"
          style={{ borderColor: 'var(--accent-red)', color: 'var(--accent-red)', marginBottom: '14px' }}
        >
          {error}
        </div>
      )}

      {erasedNotice && (
        <div
          className="card"
          style={{
            borderColor: 'var(--accent-green)',
            background: 'var(--accent-green-bg)',
            color: 'var(--accent-green)',
            marginBottom: '14px',
          }}
        >
          {erasedNotice}
        </div>
      )}

      {loading && alerts.length === 0 ? (
        <div className="flight-list">
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      ) : alerts.length === 0 ? (
        <div className="card">
          <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>{dict.emptyTitle}</h2>
          <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: '14px' }}>
            {dict.emptyTextPrefix} @{botUsername} {dict.emptyTextSuffix}
          </p>
          <Link href={localizePath('/', locale)} className="btn btn--primary">
            {dict.findFlightsCta}
          </Link>
        </div>
      ) : (
        <div className="flight-list">
          {alerts.map((alert) => {
            const isEditing = editingId === alert.id;
            const isBusy = busyId === alert.id;
            return (
              <article key={alert.id} className="card alert-card">
                <div className="alert-card__main">
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                    <span className="badge badge--blue">
                      {alert.origin} → {alert.destination}
                    </span>
                    <span className="badge badge--neutral">
                      {formatShortDate(alert.departureDate, locale)} ({alert.departureDate})
                    </span>
                  </div>

                  <div className="alert-card__prices">
                    <span>
                      {dict.targetLabel}{' '}
                      <strong>{formatConvertedPrice(alert.targetPriceRub, 'RUB', locale)}</strong>
                      {currency !== 'RUB' ? ` (${formatPrice(alert.targetPriceRub, 'RUB', locale)})` : ''}
                    </span>
                    {alert.lastPriceRub ? (
                      <span style={{ color: 'var(--text-secondary)' }}>
                        · {dict.lastCheckLabel}{' '}
                        <strong>{formatConvertedPrice(alert.lastPriceRub, 'RUB', locale)}</strong>
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>· {dict.pendingCheck}</span>
                    )}
                  </div>

                  {isEditing && (
                    <div className="alert-card__edit-row">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={500}
                        max={2000000}
                        step={500}
                        className="field__input"
                        style={{ maxWidth: '180px' }}
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        aria-label={dict.widgetInputLabel}
                      />
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={isBusy}
                        onClick={() => handleSaveEdit(alert)}
                      >
                        {dict.saveBtn}
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={isBusy}
                        onClick={() => setEditingId(null)}
                      >
                        {dict.cancelBtn}
                      </button>
                    </div>
                  )}
                </div>

                <div className="alert-card__actions">
                  <Link
                    href={`${localizePath('/search', locale)}?origin=${alert.origin}&destination=${alert.destination}&departureDate=${alert.departureDate}&adults=1`}
                    className="btn btn--secondary btn--sm"
                  >
                    {dict.ticketsBtn}
                  </Link>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={isBusy}
                    onClick={() => {
                      setEditingId(alert.id);
                      setEditPrice(String(alert.targetPriceRub));
                    }}
                  >
                    {dict.editPriceBtn}
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={isBusy}
                    onClick={() => handleDelete(alert.id)}
                  >
                    {dict.deleteBtn}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="card privacy-erase-card">
        <h3 style={{ margin: '0 0 6px', fontSize: '15px' }}>{dict.dataCardTitle}</h3>
        <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
          {dict.dataCardText}{' '}
          <Link href={localizePath('/consent', locale)}>{dict.consentCheckboxLink}</Link>
          {' · '}
          <Link href={localizePath('/privacy', locale)}>{dict.consentPrivacyLink}</Link>
        </p>

        {!confirmErase ? (
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setConfirmErase(true)}
            disabled={erasingData}
          >
            {dict.deleteDataBtn}
          </button>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--accent-red)' }}>
              {dict.deleteDataConfirmPrompt}
            </span>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              style={{ background: 'var(--accent-red)', borderColor: 'var(--accent-red)' }}
              disabled={erasingData}
              onClick={handleEraseAllData}
            >
              {erasingData ? dict.deleteDataBusy : dict.deleteDataConfirmBtn}
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={erasingData}
              onClick={() => setConfirmErase(false)}
            >
              {dict.cancelBtn}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
