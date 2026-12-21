'use client';

import * as React from 'react';
import { ChevronRight } from 'lucide-react';
import { useSessionStore } from '@/entities/session/model/use-session-store';
import { markRecapAutoShown, wasRecapAutoShown } from '../lib/recap-window';
import { useYearRecap, useYearRecapStore } from '../model/use-year-recap';
import { YearRecapStories } from './year-recap-stories';

/**
 * Монтируется в оболочке приложения няни: один раз сам открывает итоги при входе
 * в период показа и рисует сторис, когда они открыты.
 */
export function YearRecapHost() {
  const userId = useSessionStore((state) => state.user?.id ?? null);
  const { schedule, year, slides } = useYearRecap();
  const isOpen = useYearRecapStore((state) => state.isOpen);
  const open = useYearRecapStore((state) => state.open);
  const close = useYearRecapStore((state) => state.close);
  const autoOpenChecked = React.useRef(false);

  React.useEffect(() => {
    if (autoOpenChecked.current || !slides || !userId || year === null) {
      return;
    }

    autoOpenChecked.current = true;

    if (schedule.forceOpen) {
      open();
      return;
    }

    if (schedule.isPreview || wasRecapAutoShown(userId, year)) {
      return;
    }

    markRecapAutoShown(userId, year);
    open();
  }, [open, schedule.forceOpen, schedule.isPreview, slides, userId, year]);

  if (!isOpen || !slides || year === null) {
    return null;
  }

  return <YearRecapStories year={year} slides={slides} onClose={close} />;
}

/** Плашка «Итоги года» вверху расписания — видна весь период показа. */
export function YearRecapBanner() {
  const { schedule, year, slides } = useYearRecap();
  const open = useYearRecapStore((state) => state.open);

  if (!slides || year === null) {
    return null;
  }

  return (
    <button
      type="button"
      className="mb-4 flex min-h-16 w-full items-center gap-3 rounded-lg bg-linear-to-r from-fuchsia-600 via-pink-500 to-orange-400 px-4 py-3 text-left text-white shadow-sm active:scale-[0.99]"
      onClick={open}
    >
      <span className="text-3xl leading-none" aria-hidden>
        🎉
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">Итоги {year} года</span>
        <span className="block text-sm text-white/85">
          {schedule.isPreview
            ? 'Предпросмотр: на проде — с 31 декабря 10:00'
            : 'Посмотри, каким был твой год'}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0" />
    </button>
  );
}
