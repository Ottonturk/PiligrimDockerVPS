'use client';

/**
 * Лёгкий новогодний эффект падающего снега (100% чистый CSS, 0 внешних скриптов и библиотек).
 * Не перехватывает клики (pointer-events: none), автоматически отключается при prefers-reduced-motion
 * и управляется флагом ENABLE_NEW_YEAR_THEME в .env без пересборки Docker.
 */

const SNOWFLAKES = [
  { left: '3%', size: 6, duration: '11s', delay: '-2s', drift: '18px', opacity: 0.55 },
  { left: '8%', size: 4, duration: '15s', delay: '-7s', drift: '-14px', opacity: 0.42 },
  { left: '13%', size: 7, duration: '13s', delay: '-4s', drift: '22px', opacity: 0.6 },
  { left: '18%', size: 5, duration: '17s', delay: '-11s', drift: '-18px', opacity: 0.45 },
  { left: '23%', size: 6, duration: '12s', delay: '-1s', drift: '15px', opacity: 0.52 },
  { left: '28%', size: 4, duration: '16s', delay: '-9s', drift: '-20px', opacity: 0.4 },
  { left: '33%', size: 7, duration: '14s', delay: '-5s', drift: '24px', opacity: 0.58 },
  { left: '38%', size: 5, duration: '12.5s', delay: '-8s', drift: '-12px', opacity: 0.48 },
  { left: '43%', size: 6, duration: '15.5s', delay: '-3s', drift: '20px', opacity: 0.54 },
  { left: '48%', size: 4, duration: '18s', delay: '-13s', drift: '-16px', opacity: 0.38 },
  { left: '53%', size: 7, duration: '11.5s', delay: '-6s', drift: '19px', opacity: 0.62 },
  { left: '58%', size: 5, duration: '14.5s', delay: '-10s', drift: '-22px', opacity: 0.46 },
  { left: '63%', size: 6, duration: '13.5s', delay: '-2.5s', drift: '16px', opacity: 0.5 },
  { left: '68%', size: 4, duration: '16.5s', delay: '-12s', drift: '-14px', opacity: 0.42 },
  { left: '73%', size: 7, duration: '12s', delay: '-4.5s', drift: '21px', opacity: 0.58 },
  { left: '78%', size: 5, duration: '15s', delay: '-8.5s', drift: '-19px', opacity: 0.45 },
  { left: '83%', size: 6, duration: '13s', delay: '-1.5s', drift: '14px', opacity: 0.54 },
  { left: '88%', size: 4, duration: '17.5s', delay: '-14s', drift: '-15px', opacity: 0.4 },
  { left: '93%', size: 6, duration: '11.8s', delay: '-5.5s', drift: '17px', opacity: 0.56 },
  { left: '97%', size: 5, duration: '14.2s', delay: '-9.5s', drift: '-12px', opacity: 0.46 },
];

export default function NewYearSnow({ enabled = true }) {
  if (!enabled) return null;

  return (
    <div className="ny-snow-layer" aria-hidden="true">
      {SNOWFLAKES.map((flake, idx) => (
        <span
          key={idx}
          className="ny-snowflake"
          style={{
            left: flake.left,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            animationDuration: flake.duration,
            animationDelay: flake.delay,
            '--ny-drift': flake.drift,
            '--ny-opacity': flake.opacity,
          }}
        />
      ))}
    </div>
  );
}
