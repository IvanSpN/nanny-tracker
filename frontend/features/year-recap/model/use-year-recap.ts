'use client';

import * as React from 'react';
import { create } from 'zustand';
import { useWorkSessionsQuery } from '@/entities/work-session/api/work-session.queries';
import { useWorkerProfileQuery } from '@/entities/worker/api/worker.queries';
import { buildRecapSlides } from '../lib/build-slides';
import { computeYearRecap } from '../lib/compute-recap';
import { getRecapSchedule, type RecapSchedule } from '../lib/recap-window';

type YearRecapState = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
};

export const useYearRecapStore = create<YearRecapState>((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}));

let cachedSchedule: RecapSchedule | null = null;

/** Расписание показа считаем один раз за открытие приложения: «вход» — это загрузка страницы. */
function useRecapSchedule() {
  const [schedule] = React.useState(() => {
    cachedSchedule ??= getRecapSchedule();

    return cachedSchedule;
  });

  return schedule;
}

/** Данные «Итогов года» для плашки и сторис. slides = null — показывать нечего. */
export function useYearRecap() {
  const schedule = useRecapSchedule();
  const year = schedule.year;
  const sessionsQuery = useWorkSessionsQuery(
    { dateFrom: `${year ?? 0}-01-01`, dateTo: `${year ?? 0}-12-31` },
    { enabled: year !== null },
  );
  const profileQuery = useWorkerProfileQuery();
  const sessions = sessionsQuery.data;
  // Только имя: «Анна, это твой 2026 год», а не полное ФИО.
  const name = profileQuery.data?.name?.trim().split(/\s+/)[0] || null;

  const slides = React.useMemo(() => {
    if (year === null || !sessions) {
      return null;
    }

    const recap = computeYearRecap(sessions, year);

    return recap ? buildRecapSlides(recap, name, schedule.now) : null;
  }, [name, schedule.now, sessions, year]);

  return { schedule, year, slides };
}
