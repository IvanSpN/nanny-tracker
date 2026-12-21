'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { RecapSlide } from '../lib/build-slides';

const SLIDE_DURATION_MS = 6000;
/** Дольше — это удержание пальцем (пауза), а не нажатие. */
const HOLD_DELAY_MS = 220;
const SWIPE_CLOSE_PX = 90;

type PointerState = {
  x: number;
  y: number;
  held: boolean;
  timer: number | null;
};

/**
 * Сторис на весь экран: нажатие справа — дальше, слева — назад, удержание — пауза,
 * свайп вниз или крестик — закрыть. Слайды листаются сами каждые 6 секунд.
 */
export function YearRecapStories({
  year,
  slides,
  onClose,
}: {
  year: number;
  slides: RecapSlide[];
  onClose: () => void;
}) {
  const [index, setIndex] = React.useState(0);
  const [isPaused, setIsPaused] = React.useState(false);
  const pointer = React.useRef<PointerState | null>(null);
  const slide = slides[index];
  const isLast = index === slides.length - 1;
  const reduceMotion = usePrefersReducedMotion();

  const goNext = React.useCallback(
    () => setIndex((current) => Math.min(current + 1, slides.length - 1)),
    [slides.length],
  );
  const goPrev = React.useCallback(() => setIndex((current) => Math.max(current - 1, 0)), []);

  // Страница под сторис не прокручивается.
  React.useEffect(() => {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';

    return () => {
      root.style.overflow = previousOverflow;
    };
  }, []);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowRight') {
        goNext();
      } else if (event.key === 'ArrowLeft') {
        goPrev();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, onClose]);

  const clearHoldTimer = () => {
    if (pointer.current?.timer) {
      window.clearTimeout(pointer.current.timer);
    }
  };

  const isOnButton = (target: EventTarget) =>
    target instanceof Element && target.closest('button') !== null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Итоги ${year} года`}
      className={cn(
        'fixed inset-0 z-[70] flex touch-none flex-col overflow-hidden bg-linear-to-br text-white select-none [-webkit-touch-callout:none]',
        slide.gradient,
      )}
      onPointerDown={(event) => {
        if (isOnButton(event.target)) {
          return;
        }

        const state: PointerState = { x: event.clientX, y: event.clientY, held: false, timer: null };
        state.timer = window.setTimeout(() => {
          state.held = true;
          setIsPaused(true);
        }, HOLD_DELAY_MS);
        pointer.current = state;
      }}
      onPointerUp={(event) => {
        const state = pointer.current;
        pointer.current = null;

        if (!state) {
          return;
        }

        if (state.timer) {
          window.clearTimeout(state.timer);
        }

        setIsPaused(false);

        if (event.clientY - state.y > SWIPE_CLOSE_PX) {
          onClose();
          return;
        }

        if (state.held) {
          return;
        }

        if (event.clientX < window.innerWidth / 3) {
          goPrev();
        } else {
          goNext();
        }
      }}
      onPointerCancel={() => {
        clearHoldTimer();
        pointer.current = null;
        setIsPaused(false);
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {slide.confetti && !reduceMotion && <Confetti key={slide.id} />}

      <div className="relative z-10 px-3 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <div className="flex gap-1" aria-hidden>
          {slides.map((item, itemIndex) => (
            <div key={item.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              {itemIndex < index && <div className="h-full w-full bg-white" />}
              {itemIndex === index && (
                <div
                  key={index}
                  className="recap-progress h-full bg-white"
                  style={{
                    animationDuration: `${SLIDE_DURATION_MS}ms`,
                    animationPlayState: isPaused ? 'paused' : 'running',
                  }}
                  onAnimationEnd={() => {
                    if (!isLast) {
                      goNext();
                    }
                  }}
                />
              )}
            </div>
          ))}
        </div>
        <div className="mt-1 flex items-center justify-between">
          <p className="pl-1 text-sm font-semibold text-white/90">Итоги {year}</p>
          <button
            type="button"
            className="-mr-1 flex size-11 items-center justify-center rounded-full text-white/90 active:bg-white/15"
            aria-label="Закрыть итоги"
            onClick={onClose}
          >
            <X className="size-6" />
          </button>
        </div>
      </div>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 pb-6 text-center">
        <div key={slide.id} className="recap-slide-in flex w-full flex-col items-center">
          <div className="recap-float text-[88px] leading-none drop-shadow-lg" aria-hidden>
            {slide.emoji}
          </div>
          {slide.kicker && (
            <p className="mt-7 text-xl font-medium text-white/85">{slide.kicker}</p>
          )}
          <p className="mt-2 w-full text-[clamp(2.25rem,11vw,3.25rem)] leading-[1.1] font-bold text-balance break-words tabular-nums">
            {typeof slide.value === 'string' ? (
              slide.value
            ) : (
              <CountUp
                target={slide.value.target}
                format={slide.value.format}
                animate={!reduceMotion}
              />
            )}
          </p>
          {slide.caption && (
            <p className="mt-5 max-w-sm text-lg leading-snug text-white/90">{slide.caption}</p>
          )}
        </div>
      </div>

      <div className="relative z-10 px-6 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        {isLast ? (
          <button
            type="button"
            className="h-12 w-full rounded-full bg-white text-base font-semibold text-emerald-700 shadow-lg active:scale-[0.98]"
            onClick={onClose}
          >
            Закрыть
          </button>
        ) : (
          // На первом слайде пусто: как листать сторис, и так понятно. Высота та же — слайд не прыгает.
          <p className="min-h-5 text-center text-sm text-white/70">
            {index > 0 && `${index + 1} из ${slides.length}`}
          </p>
        )}
      </div>
    </div>
  );
}

function CountUp({
  target,
  format,
  animate,
}: {
  target: number;
  format: (value: number) => string;
  animate: boolean;
}) {
  const [progress, setProgress] = React.useState(animate ? 0 : 1);

  React.useEffect(() => {
    if (!animate) {
      return;
    }

    let frame = 0;
    const start = performance.now();
    const tick = (time: number) => {
      const next = Math.min(1, (time - start) / 1100);
      setProgress(next);

      if (next < 1) {
        frame = window.requestAnimationFrame(tick);
      }
    };

    frame = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(frame);
  }, [animate]);

  const eased = 1 - (1 - progress) ** 3;

  return <>{format(target * eased)}</>;
}

const CONFETTI_COLORS = ['#fde047', '#f9a8d4', '#a5f3fc', '#ffffff', '#fdba74', '#c4b5fd'];

/** Конфетти без библиотек: позиции детерминированы, чтобы не прыгали между рендерами. */
function Confetti() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 28 }, (_, index) => (
        <span
          key={index}
          className="recap-confetti-piece"
          style={{
            left: `${(index * 37) % 100}%`,
            backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
            animationDelay: `${((index * 0.37) % 3).toFixed(2)}s`,
            animationDuration: `${(3 + (index % 5) * 0.45).toFixed(2)}s`,
            transform: `rotate(${(index * 47) % 360}deg)`,
          }}
        />
      ))}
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
