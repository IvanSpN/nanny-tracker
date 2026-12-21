/**
 * Когда показываем «Итоги года».
 *
 * Прод: с 31 декабря 10:00 до 10 января включительно, по времени телефона.
 * Сами открываются один раз при входе в приложение в этот период, дальше — по плашке.
 *
 * Локально (next dev) для предпросмотра:
 *  - без параметров плашка видна всегда, итоги — за текущий год;
 *  - `?itogi` — открыть сторис сразу при входе;
 *  - `?now=2026-12-31T10:00` — подменить «сейчас» и проверить настоящие правила по дате.
 * В прод-сборке эти параметры не работают.
 */

const START_MONTH = 11; // декабрь (месяцы с нуля)
const START_DAY = 31;
const START_HOUR = 10;
const END_JANUARY_DAY = 10;

export const IS_RECAP_PREVIEW_BUILD = process.env.NODE_ENV === 'development';

/** Год, итоги которого показываем в эту минуту, или null — вне периода показа. */
export function getRecapYearInWindow(now: Date): number | null {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  if (month === START_MONTH && day === START_DAY && now.getHours() >= START_HOUR) {
    return year;
  }

  if (month === 0 && day <= END_JANUARY_DAY) {
    return year - 1;
  }

  return null;
}

export type RecapSchedule = {
  /** Год итогов; null — сейчас не показываем. */
  year: number | null;
  /** Предпросмотр в dev: плашка видна вне периода, автопоказ только по `?itogi`. */
  isPreview: boolean;
  /** dev: `?itogi` — открыть сторис сразу. */
  forceOpen: boolean;
  now: Date;
};

export function getRecapSchedule(): RecapSchedule {
  const params = IS_RECAP_PREVIEW_BUILD && typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search)
    : null;
  const nowOverride = params?.get('now');
  const parsedNow = nowOverride ? new Date(nowOverride) : null;
  const now = parsedNow && !Number.isNaN(parsedNow.getTime()) ? parsedNow : new Date();
  const forceOpen = params?.has('itogi') ?? false;

  // С подменённым временем в dev проверяем настоящие правила, без предпросмотра.
  if (IS_RECAP_PREVIEW_BUILD && !parsedNow) {
    return {
      year: getRecapYearInWindow(now) ?? (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()),
      isPreview: true,
      forceOpen,
      now,
    };
  }

  return { year: getRecapYearInWindow(now), isPreview: false, forceOpen, now };
}

/** Итоги уже открывались сами у этой няни за этот год — второй раз не навязываем. */
export function wasRecapAutoShown(userId: string, year: number) {
  try {
    return window.localStorage.getItem(getSeenKey(userId, year)) === '1';
  } catch {
    return false;
  }
}

export function markRecapAutoShown(userId: string, year: number) {
  try {
    window.localStorage.setItem(getSeenKey(userId, year), '1');
  } catch {
    // Приватный режим Safari без localStorage — покажем ещё раз, не страшно.
  }
}

function getSeenKey(userId: string, year: number) {
  return `nanny-tracker:year-recap-shown:${userId}:${year}`;
}
