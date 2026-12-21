'use client';

import * as React from 'react';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/shared/lib/utils';
import { useFestiveStore } from '@/shared/store/use-festive-store';

/**
 * Новогоднее оформление: гирлянда сверху, снег первые секунды после входа, шапка на логотипе,
 * ёлочки в пустых состояниях. Работает с 15 декабря по 10 января (время телефона),
 * выключается в профиле. При «Уменьшении движения» в iOS снега нет, гирлянда не мигает.
 *
 * Локально (next dev) `?now=2027-01-11T00:00` подменяет «сейчас» — проверить границы сезона.
 */

const SNOW_DURATION_MS = 16_000;

export function isFestiveSeason(now: Date) {
  const month = now.getMonth();
  const day = now.getDate();

  return (month === 11 && day >= 15) || (month === 0 && day <= 10);
}

let cachedNow: Date | null = null;

function getNow() {
  if (cachedNow) {
    return cachedNow;
  }

  const override =
    process.env.NODE_ENV === 'development' && typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('now')
      : null;
  const parsed = override ? new Date(override) : null;
  cachedNow = parsed && !Number.isNaN(parsed.getTime()) ? parsed : new Date();

  return cachedNow;
}

/** Сейчас новогодний сезон (независимо от переключателя). */
export function useIsFestiveSeason() {
  const [inSeason] = React.useState(() => isFestiveSeason(getNow()));

  return inSeason;
}

/** Оформление показываем: сезон и не выключено в профиле. */
export function useFestive() {
  const inSeason = useIsFestiveSeason();
  const enabled = useFestiveStore((state) => state.enabled);

  return inSeason && enabled;
}

const BULB_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899'];
const BULB_STEP_PX = 28;
const BULB_COUNT = 48; // хватает на 1300 px, лишнее обрезается

/** Гирлянда — полоска 22 px вверху экрана; провод провисает между лампочками. */
export function FestiveGarland({ className }: { className?: string }) {
  const festive = useFestive();
  const patternId = React.useId();

  if (!festive) {
    return null;
  }

  return (
    <div
      className={cn('pointer-events-none relative h-[22px] overflow-hidden', className)}
      aria-hidden
    >
      <svg className="absolute inset-x-0 top-0 h-3 w-full text-foreground/30" aria-hidden>
        <defs>
          <pattern id={patternId} width={BULB_STEP_PX} height="12" patternUnits="userSpaceOnUse">
            <path d="M0 1.5 Q14 11 28 1.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </pattern>
        </defs>
        <rect width="100%" height="12" fill={`url(#${patternId})`} />
      </svg>
      {Array.from({ length: BULB_COUNT }, (_, index) => (
        <span
          key={index}
          className="festive-bulb absolute top-[5px] flex -translate-x-1/2 flex-col items-center"
          style={{
            left: BULB_STEP_PX / 2 + index * BULB_STEP_PX,
            animationDelay: `${(index % 3) * 0.8}s`,
            ['--bulb' as string]: BULB_COLORS[index % BULB_COLORS.length],
          }}
        >
          <span className="h-[3px] w-[4px] rounded-[1px] bg-foreground/45" />
          <span className="festive-bulb-glass h-[11px] w-[7px] rounded-full" />
        </span>
      ))}
    </div>
  );
}

const SNOWFLAKES = Array.from({ length: 22 }, (_, index) => ({
  left: (index * 41 + 7) % 100,
  size: 10 + ((index * 7) % 11),
  delay: ((index * 0.53) % 4).toFixed(2),
  duration: (7 + ((index * 1.3) % 4)).toFixed(2),
  drift: ((index % 2 === 0 ? 1 : -1) * (12 + ((index * 5) % 24))).toFixed(0),
  char: index % 3 === 0 ? '❅' : '❄',
}));

/** Снег: идёт ~16 секунд после входа в приложение и стихает. Сквозь него можно нажимать. */
export function FestiveSnow() {
  const festive = useFestive();
  const reduceMotion = usePrefersReducedMotion();
  const [isFalling, setIsFalling] = React.useState(true);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setIsFalling(false), SNOW_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, []);

  if (!festive || reduceMotion || !isFalling) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[45] overflow-hidden" aria-hidden>
      {SNOWFLAKES.map((flake, index) => (
        <span
          key={index}
          className="festive-snowflake"
          style={{
            left: `${flake.left}%`,
            fontSize: flake.size,
            animationDelay: `${flake.delay}s`,
            animationDuration: `${flake.duration}s`,
            ['--drift' as string]: `${flake.drift}px`,
          }}
        >
          {flake.char}
        </span>
      ))}
    </div>
  );
}

/** Шапка Деда Мороза на логотип. Родитель логотипа должен быть `relative`. */
export function FestiveHat({ className }: { className?: string }) {
  const festive = useFestive();

  if (!festive) {
    return null;
  }

  return (
    <svg
      viewBox="0 0 32 26"
      className={cn('pointer-events-none absolute -top-3 -right-2.5 w-7 rotate-[18deg] drop-shadow-sm', className)}
      aria-hidden
    >
      <path d="M4 20 C8 8 16 2 26 6 C22 9 21 14 22 20 Z" fill="#dc2626" />
      <rect x="2" y="18" width="23" height="6" rx="3" fill="#ffffff" />
      <circle cx="27" cy="7" r="3.6" fill="#ffffff" />
    </svg>
  );
}

/** « 🎄» к тексту пустого состояния — только в сезон. */
export function FestiveEmoji({ emoji = '🎄' }: { emoji?: string }) {
  const festive = useFestive();

  return festive ? <span aria-hidden> {emoji}</span> : null;
}

/** Строка с переключателем для профиля; вне сезона не показывается. */
export function FestiveToggle({ className }: { className?: string }) {
  const inSeason = useIsFestiveSeason();
  const enabled = useFestiveStore((state) => state.enabled);
  const setEnabled = useFestiveStore((state) => state.setEnabled);
  const switchId = React.useId();

  if (!inSeason) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex min-h-14 items-center justify-between gap-3 rounded-md bg-muted px-3 py-2',
        className,
      )}
    >
      <label htmlFor={switchId} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-sm font-medium">🎄 Новогоднее оформление</span>
        <span className="block text-xs text-muted-foreground">Гирлянда и снег до 10 января</span>
      </label>
      {/* Обёртка 44×44 — чтобы попадать пальцем, сам переключатель маленький. */}
      <span className="flex size-11 shrink-0 items-center justify-center">
        <Switch id={switchId} checked={enabled} onCheckedChange={setEnabled} />
      </span>
    </div>
  );
}

function usePrefersReducedMotion() {
  return React.useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      query.addEventListener('change', onChange);

      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  );
}
