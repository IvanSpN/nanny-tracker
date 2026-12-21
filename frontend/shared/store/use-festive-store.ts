'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type FestiveState = {
  /** Новогоднее оформление включено (по умолчанию да, выключается в профиле). */
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
};

export const useFestiveStore = create<FestiveState>()(
  persist(
    (set) => ({
      enabled: true,
      setEnabled: (enabled) => set({ enabled }),
    }),
    { name: 'nanny-tracker-festive' },
  ),
);
