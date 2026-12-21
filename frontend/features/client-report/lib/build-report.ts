import type { WorkSession } from '@/entities/work-session/model/types';
import { getStartOfWeek, parseDate, toDateKey } from '@/shared/lib/date';
import { formatHours, formatMoney } from '@/shared/lib/money';

export type ReportRange = {
  /** YYYY-MM-DD, включительно. */
  dateFrom: string;
  dateTo: string;
};

export type ReportSummary = {
  sessions: WorkSession[];
  hours: number;
  workAmount: number;
  expensesAmount: number;
  totalAmount: number;
};

const dayMonthFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const dayFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric' });
const shortWeekdayFormatter = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });

/** «14–27 декабря», «28 ноября – 4 декабря», через год — с годами. */
export function formatReportRange({ dateFrom, dateTo }: ReportRange) {
  const from = parseDate(dateFrom);
  const to = parseDate(dateTo);

  if (dateFrom === dateTo) {
    return dayMonthFormatter.format(from);
  }

  if (from.getFullYear() !== to.getFullYear()) {
    return `${dayMonthFormatter.format(from)} ${from.getFullYear()} – ${dayMonthFormatter.format(to)} ${to.getFullYear()}`;
  }

  if (from.getMonth() === to.getMonth()) {
    return `${dayFormatter.format(from)}–${dayMonthFormatter.format(to)}`;
  }

  return `${dayMonthFormatter.format(from)} – ${dayMonthFormatter.format(to)}`;
}

/** В отчёт идут только отработанные смены клиента за период, по порядку. */
export function summarizeReport(
  sessions: WorkSession[],
  clientId: string,
  range: ReportRange,
): ReportSummary & { pendingCount: number } {
  const inRange = sessions.filter(
    (session) =>
      session.clientId === clientId &&
      session.workDate >= range.dateFrom &&
      session.workDate <= range.dateTo,
  );
  const confirmed = inRange
    .filter((session) => session.status === 'confirmed')
    .sort((first, second) =>
      `${first.workDate} ${first.startTime}`.localeCompare(`${second.workDate} ${second.startTime}`),
    );

  return {
    sessions: confirmed,
    hours: sum(confirmed.map((session) => session.hours)),
    workAmount: sum(confirmed.map((session) => session.amount)),
    expensesAmount: sum(confirmed.map((session) => session.expensesAmount)),
    totalAmount: sum(confirmed.map((session) => session.totalAmount)),
    pendingCount: inRange.filter((session) => session.status === 'pending').length,
  };
}

/**
 * Текст отчёта для мессенджера. Без комментариев няни, имени клиента и ссылок.
 * Между неделями — пустая строка, чтобы отчёт за 2 недели читался по неделям.
 */
export function buildReportText(range: ReportRange, summary: ReportSummary) {
  const lines = [`Отчёт за ${formatReportRange(range)}`, ''];
  let currentWeek: string | null = null;

  for (const session of summary.sessions) {
    const date = parseDate(session.workDate);
    const week = toDateKey(getStartOfWeek(date));

    if (currentWeek !== null && week !== currentWeek) {
      lines.push('');
    }

    currentWeek = week;

    const weekday = capitalize(shortWeekdayFormatter.format(date).replace('.', ''));
    lines.push(
      `${weekday}, ${dayMonthFormatter.format(date)} — ${session.startTime}–${session.endTime}, ${formatHours(session.hours)} — ${formatMoney(session.amount)}`,
    );

    for (const expense of session.expenses) {
      lines.push(`   + ${expense.description} — ${formatMoney(expense.amount)}`);
    }
  }

  lines.push(
    '',
    `Часы: ${formatHours(summary.hours)}`,
    `Работа: ${formatMoney(summary.workAmount)}`,
    `Доп. траты: ${formatMoney(summary.expensesAmount)}`,
    `К оплате: ${formatMoney(summary.totalAmount)}`,
  );

  return lines.join('\n');
}

/** Ссылка «Поделиться» Telegram: открывает выбор чата с готовым текстом. Работает и без HTTPS. */
export function getTelegramShareUrl(text: string) {
  return `https://t.me/share/url?url=${encodeURIComponent(text)}`;
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
