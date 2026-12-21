import { parseDate } from '@/shared/lib/date';
import { formatMoney } from '@/shared/lib/money';
import type { YearRecap } from './compute-recap';

export type RecapSlide = {
  id: string;
  emoji: string;
  /** Tailwind-классы градиента фона. */
  gradient: string;
  kicker?: string;
  /** Крупное значение: число «набегает» от нуля, строка показывается как есть. */
  value: { target: number; format: (value: number) => string } | string;
  caption?: string;
  confetti?: boolean;
};

const dayMonthFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const weekdayFormatter = new Intl.DateTimeFormat('ru-RU', { weekday: 'long' });
const dayFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric' });

const MONTHS_PREPOSITIONAL = [
  'январе',
  'феврале',
  'марте',
  'апреле',
  'мае',
  'июне',
  'июле',
  'августе',
  'сентябре',
  'октябре',
  'ноябре',
  'декабре',
];

/** Слайды «Итогов года». Тексты — для няни-женщины. Слайды без данных пропускаются. */
export function buildRecapSlides(recap: YearRecap, name: string | null, now: Date): RecapSlide[] {
  const slides: RecapSlide[] = [];
  const nextYear = recap.year + 1;
  const startedLate = parseDate(recap.firstDate).getMonth() > 0;

  slides.push({
    id: 'intro',
    emoji: '🎉',
    gradient: 'from-fuchsia-600 via-pink-500 to-orange-400',
    kicker: name ? `${name}, это` : 'Это',
    value: `твой ${recap.year} год`,
    caption: startedLate
      ? `С ${formatDayMonth(recap.firstDate)} ты вела смены в приложении. Смотри, сколько всего ты успела!`
      : 'Смотри, сколько всего ты успела за год!',
    confetti: true,
  });

  const roundedHours = Math.round(recap.hours);
  slides.push({
    id: 'hours',
    emoji: '⏰',
    gradient: 'from-violet-600 via-indigo-500 to-sky-400',
    kicker: 'Ты отработала',
    value: {
      target: roundedHours,
      format: (value) => {
        const hours = Math.round(value);

        return `${formatNumber(hours)} ${plural(hours, 'час', 'часа', 'часов')}`;
      },
    },
    caption: formatDaysEquivalent(recap.hours),
  });

  slides.push({
    id: 'earned',
    emoji: '💰',
    gradient: 'from-emerald-600 via-teal-500 to-lime-400',
    kicker: 'Ты заработала',
    value: { target: recap.earned, format: (value) => formatMoney(Math.round(value)) },
    caption: `В среднем ${formatMoney(recap.averagePerMonth)} в месяц и ${formatMoney(recap.averagePerHour)} за час`,
  });

  if (recap.topClient) {
    slides.push({
      id: 'top-client',
      emoji: '👑',
      gradient: 'from-amber-500 via-orange-500 to-rose-500',
      kicker: 'Главный клиент года',
      value: recap.topClient.name,
      caption:
        recap.clientsCount > 1
          ? `${formatMoney(recap.topClient.amount)} — это ${recap.topClient.share}% твоего заработка`
          : `${formatMoney(recap.topClient.amount)} — весь твой заработок за год. Тебя тут явно обожают 💛`,
    });
  }

  // С одним клиентом «все бьются за тебя» звучит нелепо — тогда тёплая фраза уже в подписи выше.
  if (recap.clientsCount > 1) {
    slides.push({
      id: 'loved',
      emoji: '💞',
      gradient: 'from-rose-400 via-pink-500 to-fuchsia-600',
      kicker: 'Тебе доверяют детей',
      value: {
        target: recap.clientsCount,
        format: (value) => {
          const families = Math.round(value);

          return `${families} ${plural(families, 'семья', 'семьи', 'семей')}`;
        },
      },
      caption: 'Клиенты тебя обожают и буквально бьются за твоё время и внимание',
    });
  }

  if (recap.weekendDays > 0) {
    slides.push({
      id: 'weekends',
      emoji: '🏖️',
      gradient: 'from-cyan-500 via-sky-500 to-blue-600',
      kicker: 'На работе ты провела',
      value: {
        target: recap.weekendDays,
        format: (value) => {
          const days = Math.round(value);

          return `${days} ${plural(days, 'выходной', 'выходных', 'выходных')}`;
        },
      },
      caption: `Субботы и воскресенья, когда все отдыхали. В ${nextYear} — побольше отдыха! 🌴`,
    });
  }

  slides.push({
    id: 'longest-day',
    emoji: '🌙',
    gradient: 'from-indigo-800 via-purple-700 to-fuchsia-600',
    kicker: 'Самый длинный день',
    value: {
      target: recap.longestDay.hours,
      format: (value) => formatHoursValue(value),
    },
    caption: `${formatDayWithWeekday(recap.longestDay.date)}. Настоящий марафон!`,
  });

  slides.push({
    id: 'richest-day',
    emoji: '💎',
    gradient: 'from-sky-500 via-blue-600 to-violet-700',
    kicker: 'Самый денежный день',
    value: { target: recap.richestDay.amount, format: (value) => formatMoney(Math.round(value)) },
    caption: `${formatDayWithWeekday(recap.richestDay.date)} — больше, чем в любой другой день`,
  });

  slides.push({
    id: 'sessions',
    emoji: '📅',
    gradient: 'from-rose-500 via-pink-500 to-purple-500',
    kicker: recap.year === now.getFullYear() ? 'В этом году' : `В ${recap.year} году`,
    value: {
      target: recap.sessionsCount,
      format: (value) => {
        const count = Math.round(value);

        return `${formatNumber(count)} ${plural(count, 'смена', 'смены', 'смен')}`;
      },
    },
    caption: `Больше всего — в ${MONTHS_PREPOSITIONAL[recap.busiestMonth.month]}: ${recap.busiestMonth.sessions} ${plural(recap.busiestMonth.sessions, 'смена', 'смены', 'смен')}`,
  });

  if (recap.longestStreak.days >= 3) {
    slides.push({
      id: 'streak',
      emoji: '🔥',
      gradient: 'from-orange-500 via-red-500 to-rose-600',
      kicker: 'Самая длинная серия',
      value: {
        target: recap.longestStreak.days,
        format: (value) => {
          const days = Math.round(value);

          return `${days} ${plural(days, 'день', 'дня', 'дней')} подряд`;
        },
      },
      caption: `${formatRange(recap.longestStreak.from, recap.longestStreak.to)} — без единого выходного`,
    });
  }

  const isNewYearAlready = now.getFullYear() > recap.year;
  slides.push({
    id: 'final',
    emoji: '🎄',
    gradient: 'from-emerald-700 via-green-600 to-teal-500',
    value: 'Спасибо за этот год!',
    caption: isNewYearAlready
      ? `Ты делаешь очень важное дело. С Новым ${nextYear} годом! ✨`
      : `Ты делаешь очень важное дело. С наступающим ${nextYear}! ✨`,
    confetti: true,
  });

  return slides;
}

function formatDaysEquivalent(hours: number) {
  const days = hours / 24;

  if (days < 1) {
    return 'Каждый час — забота о ком-то маленьком 💛';
  }

  const whole = Math.floor(days);

  return days - whole >= 0.5
    ? `Это почти ${Math.ceil(days)} суток без перерыва`
    : `Это больше ${whole} суток без перерыва`;
}

function formatHoursValue(value: number) {
  const rounded = Math.round(value * 10) / 10;
  const text = rounded.toLocaleString('ru-RU', { maximumFractionDigits: 1 });

  // Дробное число — «часа»: «11,5 часа».
  return Number.isInteger(rounded)
    ? `${text} ${plural(rounded, 'час', 'часа', 'часов')}`
    : `${text} часа`;
}

function formatDayMonth(date: string) {
  return dayMonthFormatter.format(parseDate(date));
}

function formatDayWithWeekday(date: string) {
  const value = parseDate(date);

  return `${dayMonthFormatter.format(value)}, ${weekdayFormatter.format(value)}`;
}

/** «с 5 по 13 октября», «с 28 сентября по 3 октября». */
function formatRange(from: string, to: string) {
  const start = parseDate(from);
  const end = parseDate(to);
  const startText =
    start.getMonth() === end.getMonth() ? dayFormatter.format(start) : dayMonthFormatter.format(start);

  return `С ${startText} по ${dayMonthFormatter.format(end)}`;
}

function formatNumber(value: number) {
  return value.toLocaleString('ru-RU');
}

function plural(value: number, one: string, few: string, many: string) {
  const mod10 = value % 10;
  const mod100 = value % 100;

  if (mod10 === 1 && mod100 !== 11) {
    return one;
  }

  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  }

  return many;
}
