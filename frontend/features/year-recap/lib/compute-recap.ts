import type { WorkSession } from '@/entities/work-session/model/types';
import { addDays, isWeekend, parseDate, toDateKey } from '@/shared/lib/date';

/** Меньше смен — итоги не показываем: слайды выйдут пустыми. */
export const MIN_RECAP_SESSIONS = 10;

export type YearRecap = {
  year: number;
  firstDate: string;
  lastDate: string;
  sessionsCount: number;
  hours: number;
  /** Заработок за работу, без доп. трат: траты — возмещение, а не доход. */
  earned: number;
  averagePerMonth: number;
  averagePerHour: number;
  clientsCount: number;
  topClient: { name: string; amount: number; share: number } | null;
  weekendDays: number;
  longestDay: { date: string; hours: number };
  richestDay: { date: string; amount: number };
  busiestMonth: { month: number; sessions: number };
  longestStreak: { days: number; from: string; to: string };
};

/** Итоги по отработанным сменам за год. null — если смен слишком мало. */
export function computeYearRecap(sessions: WorkSession[], year: number): YearRecap | null {
  const confirmed = sessions.filter(
    (session) => session.status === 'confirmed' && session.workDate.startsWith(`${year}-`),
  );

  if (confirmed.length < MIN_RECAP_SESSIONS) {
    return null;
  }

  const days = new Map<string, { hours: number; amount: number }>();
  const clients = new Map<string, { name: string; amount: number }>();
  const months = new Map<number, number>();

  for (const session of confirmed) {
    const day = days.get(session.workDate) ?? { hours: 0, amount: 0 };
    day.hours += session.hours;
    day.amount += session.amount;
    days.set(session.workDate, day);

    const client = clients.get(session.clientId) ?? { name: session.client.name, amount: 0 };
    client.amount += session.amount;
    clients.set(session.clientId, client);

    const month = parseDate(session.workDate).getMonth();
    months.set(month, (months.get(month) ?? 0) + 1);
  }

  const dates = [...days.keys()].sort();
  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];
  const hours = sum(confirmed.map((session) => session.hours));
  const earned = sum(confirmed.map((session) => session.amount));
  const spanDays = (parseDate(lastDate).getTime() - parseDate(firstDate).getTime()) / 86_400_000 + 1;
  const spanMonths = Math.max(1, spanDays / 30.44);

  const [topClient] = [...clients.values()].sort((first, second) => second.amount - first.amount);
  const [longestDate, longestValue] = maxBy([...days.entries()], ([, value]) => value.hours);
  const [richestDate, richestValue] = maxBy([...days.entries()], ([, value]) => value.amount);
  const [busiestMonth, busiestCount] = maxBy([...months.entries()], ([, count]) => count);

  return {
    year,
    firstDate,
    lastDate,
    sessionsCount: confirmed.length,
    hours,
    earned,
    averagePerMonth: roundTo(earned / spanMonths, 1000),
    averagePerHour: hours > 0 ? roundTo(earned / hours, 10) : 0,
    clientsCount: clients.size,
    topClient: topClient
      ? {
          name: topClient.name,
          amount: topClient.amount,
          share: earned > 0 ? Math.round((topClient.amount / earned) * 100) : 0,
        }
      : null,
    weekendDays: dates.filter((date) => isWeekend(parseDate(date))).length,
    longestDay: { date: longestDate, hours: longestValue.hours },
    richestDay: { date: richestDate, amount: richestValue.amount },
    busiestMonth: { month: busiestMonth, sessions: busiestCount },
    longestStreak: getLongestStreak(dates),
  };
}

/** Самая длинная серия дней подряд со сменами. Даты — отсортированные YYYY-MM-DD. */
function getLongestStreak(dates: string[]) {
  let best = { days: 1, from: dates[0], to: dates[0] };
  let current = { days: 1, from: dates[0], to: dates[0] };

  for (let index = 1; index < dates.length; index += 1) {
    const expected = toDateKey(addDays(parseDate(dates[index - 1]), 1));

    current =
      dates[index] === expected
        ? { days: current.days + 1, from: current.from, to: dates[index] }
        : { days: 1, from: dates[index], to: dates[index] };

    if (current.days > best.days) {
      best = current;
    }
  }

  return best;
}

function maxBy<T>(items: T[], getValue: (item: T) => number): T {
  return items.reduce((best, item) => (getValue(item) > getValue(best) ? item : best));
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function roundTo(value: number, step: number) {
  return Math.round(value / step) * step;
}
