'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatPrice, formatShortDate } from '../lib/formatters.js';
import { buildAlertsCabinetBotLink } from '../lib/alertsHelper.js';
import { useTelegram } from './TelegramProvider.jsx';

export default function AlertsCabinetClient() {
  const { hasVerifiedInitData, initData, botUsername } = useTelegram();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editPrice, setEditPrice] = useState('');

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
        setError(data.error || 'Не удалось загрузить список подписок.');
        setAlerts([]);
      } else {
        setAlerts(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      setError('Ошибка сети при загрузке подписок. Попробуйте обновить.');
    } finally {
      setLoading(false);
    }
  }, [hasVerifiedInitData, initData]);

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
        setError(data.error || 'Не удалось удалить подписку.');
      } else {
        setAlerts((prev) => prev.filter((item) => item.id !== alertId));
      }
    } catch {
      setError('Ошибка сети при удалении подписки.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (alert) => {
    const nextPrice = Math.round(Number(String(editPrice).replace(/[^\d]/g, '')) || 0);
    if (!Number.isFinite(nextPrice) || nextPrice < 500 || nextPrice > 2_000_000) {
      setError('Укажите целевую цену в рублях (от 500 до 2 000 000 ₽).');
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
        setError(data.error || 'Не удалось обновить целевую цену.');
      } else if (data.alert) {
        setAlerts((prev) =>
          prev.map((item) => (item.id === alert.id ? data.alert : item))
        );
        setEditingId(null);
      }
    } catch {
      setError('Ошибка сети при обновлении подписки.');
    } finally {
      setBusyId(null);
    }
  };

  // Обычный браузер (вне Telegram Mini App) — перенаправляем в бота с сохранением контекста
  if (!hasVerifiedInitData) {
    const botLink = buildAlertsCabinetBotLink(botUsername);
    return (
      <div className="card prose">
        <h2 style={{ marginTop: 0 }}>Уведомления о снижении цен работают через Telegram</h2>
        <p>
          Личный кабинет подписок синхронизирован с нашим Telegram-ботом{' '}
          <strong>@{botUsername}</strong>: как только цена билета по выбранному маршруту опустится
          ниже указанного порога, бот сразу пришлёт сообщение в чат.
        </p>
        <p>
          Откройте кабинет подписок напрямую в Telegram или запустите Mini App из меню бота — все
          подписки синхронизируются автоматически.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '18px' }}>
          <a
            href={botLink}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--primary"
          >
            🔔 Открыть подписки в @{botUsername} →
          </a>
          <Link href="/" className="btn btn--secondary">
            Перейти к поиску билетов
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="results-toolbar">
        <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
          Активных подписок: <strong>{alerts.length}</strong> (общая база с ботом @{botUsername})
        </p>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={loading}
            onClick={loadAlerts}
          >
            {loading ? 'Обновляем...' : '↻ Обновить'}
          </button>
          <Link href="/" className="btn btn--primary btn--sm">
            + Новый поиск
          </Link>
        </div>
      </div>

      {error && (
        <div className="card" style={{ borderColor: 'var(--accent-red)', color: 'var(--accent-red)', marginBottom: '14px' }}>
          {error}
        </div>
      )}

      {loading && alerts.length === 0 ? (
        <div className="flight-list">
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      ) : alerts.length === 0 ? (
        <div className="card">
          <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>Пока нет активных подписок</h2>
          <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: '14px' }}>
            Выполните поиск по любому направлению и нажмите «Отслеживать цену» — бот @{botUsername}{' '}
            будет регулярно проверять тарифы и сообщит о снижении цены.
          </p>
          <Link href="/" className="btn btn--primary">
            Найти авиабилеты →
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
                      {formatShortDate(alert.departureDate)} ({alert.departureDate})
                    </span>
                  </div>

                  <div className="alert-card__prices">
                    <span>
                      🎯 Цель: до <strong>{formatPrice(alert.targetPriceRub, 'RUB')}</strong>
                    </span>
                    {alert.lastPriceRub ? (
                      <span style={{ color: 'var(--text-secondary)' }}>
                        · последняя проверка: <strong>{formatPrice(alert.lastPriceRub, 'RUB')}</strong>
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>· ожидает первой проверки</span>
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
                        aria-label="Новая целевая цена в рублях"
                      />
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={isBusy}
                        onClick={() => handleSaveEdit(alert)}
                      >
                        Сохранить
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={isBusy}
                        onClick={() => setEditingId(null)}
                      >
                        Отмена
                      </button>
                    </div>
                  )}
                </div>

                <div className="alert-card__actions">
                  <Link
                    href={`/search?origin=${alert.origin}&destination=${alert.destination}&departureDate=${alert.departureDate}&adults=1`}
                    className="btn btn--secondary btn--sm"
                  >
                    🔎 Билеты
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
                    ✏️ Цена
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={isBusy}
                    onClick={() => handleDelete(alert.id)}
                  >
                    🗑 Удалить
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
