import {
  BIBLE_BOOKS,
  NT_CHAPTERS,
  OT_CHAPTERS,
  TOTAL_CHAPTERS,
  chapterKey,
} from '../data/bibleBooks';
import type { ChapterProgress } from '../types/bible';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Formats a Date as YYYY-MM-DD in the user's LOCAL timezone.
 * Avoids UTC off-by-one shifts late at night.
 */
export function toLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses YYYY-MM-DD safely into a local Date at midnight.
 * Falls back to Jan 1 of the current year if invalid.
 */
export function parseLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) {
    return new Date(new Date().getFullYear(), 0, 1);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  if (Number.isNaN(d.getTime())) {
    return new Date(new Date().getFullYear(), 0, 1);
  }
  return d;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getJan1OfYear(year: number = new Date().getFullYear()): string {
  return `${year}-01-01`;
}

/**
 * Exact difference in whole calendar days (b - a), immune to DST transitions.
 */
export function diffCalendarDays(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / MS_PER_DAY);
}

/**
 * Returns one year after the given local date (handles Feb 29 -> Feb 28 cleanly).
 */
export function addOneYear(date: Date): Date {
  const nextYear = date.getFullYear() + 1;
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 1 && day === 29 && !isLeapYear(nextYear)) {
    return new Date(nextYear, 1, 28);
  }
  return new Date(nextYear, month, day);
}

export function addDays(dateStr: string, offset: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + offset);
  return toLocalDateString(d);
}

export function formatDisplayDate(dateStr: string, options?: Intl.DateTimeFormatOptions): string {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString(
    undefined,
    options ?? { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }
  );
}

export interface YearlyStats {
  startDate: string;
  endDate: string;
  today: string;
  totalDays: number; // 365 or 366 accurately
  dayNumber: number; // 0 if upcoming, 1..totalDays if active, totalDays if past year
  daysLeft: number; // always >= 0
  percentOfYear: number; // always 0..100
  status: 'upcoming' | 'active' | 'completed_year';
  daysUntilStart: number;
  daysPastEnd: number;
  containsLeapDay: boolean;
}

export function calculateYearlyStats(startDateStr: string, todayDate: Date = new Date()): YearlyStats {
  const start = parseLocalDate(startDateStr);
  const normalizedStart = toLocalDateString(start);
  const today = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());
  const normalizedToday = toLocalDateString(today);

  const anniversary = addOneYear(start);
  const totalDays = Math.max(365, diffCalendarDays(start, anniversary));
  const endDateObj = new Date(start.getFullYear(), start.getMonth(), start.getDate() + totalDays - 1);
  const endDate = toLocalDateString(endDateObj);
  const elapsed = diffCalendarDays(start, today); // 0 on start date

  const containsLeapDay = totalDays === 366;

  if (elapsed < 0) {
    return {
      startDate: normalizedStart,
      endDate,
      today: normalizedToday,
      totalDays,
      dayNumber: 0,
      daysLeft: totalDays,
      percentOfYear: 0,
      status: 'upcoming',
      daysUntilStart: Math.abs(elapsed),
      daysPastEnd: 0,
      containsLeapDay,
    };
  }

  if (elapsed >= totalDays) {
    return {
      startDate: normalizedStart,
      endDate,
      today: normalizedToday,
      totalDays,
      dayNumber: totalDays,
      daysLeft: 0,
      percentOfYear: 100,
      status: 'completed_year',
      daysUntilStart: 0,
      daysPastEnd: elapsed - totalDays + 1,
      containsLeapDay,
    };
  }

  const dayNumber = elapsed + 1;
  const daysLeft = Math.max(0, totalDays - dayNumber);
  const percentOfYear = Math.min(100, Math.max(0, (dayNumber / totalDays) * 100));

  return {
    startDate: normalizedStart,
    endDate,
    today: normalizedToday,
    totalDays,
    dayNumber,
    daysLeft,
    percentOfYear,
    status: 'active',
    daysUntilStart: 0,
    daysPastEnd: 0,
    containsLeapDay,
  };
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  readToday: boolean;
  uniqueDaysRead: number;
}

export function calculateReadingStreak(
  chapters: Record<string, ChapterProgress>,
  todayDate: Date = new Date()
): StreakStats {
  const uniqueDatesSet = new Set<string>();
  for (const progress of Object.values(chapters)) {
    if (progress?.completed && progress.dateRead && /^\d{4}-\d{2}-\d{2}$/.test(progress.dateRead)) {
      uniqueDatesSet.add(progress.dateRead);
    }
  }

  if (uniqueDatesSet.size === 0) {
    return { currentStreak: 0, longestStreak: 0, readToday: false, uniqueDaysRead: 0 };
  }

  const sortedDates = Array.from(uniqueDatesSet).sort();
  const todayStr = toLocalDateString(todayDate);
  const yesterdayStr = addDays(todayStr, -1);
  const readToday = uniqueDatesSet.has(todayStr);

  // Longest streak
  let longestStreak = 1;
  let run = 1;
  for (let i = 1; i < sortedDates.length; i++) {
    const gap = diffCalendarDays(parseLocalDate(sortedDates[i - 1]), parseLocalDate(sortedDates[i]));
    if (gap === 1) {
      run += 1;
      if (run > longestStreak) longestStreak = run;
    } else if (gap > 1) {
      run = 1;
    }
  }

  // Current streak (stays alive if user read yesterday even before reading today)
  let currentStreak = 0;
  let cursor: string | null = readToday ? todayStr : uniqueDatesSet.has(yesterdayStr) ? yesterdayStr : null;
  while (cursor && uniqueDatesSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  return {
    currentStreak,
    longestStreak,
    readToday,
    uniqueDaysRead: uniqueDatesSet.size,
  };
}

export interface CompletionStats {
  totalRead: number;
  totalChapters: number;
  percentComplete: number;
  otRead: number;
  otTotal: number;
  otPercent: number;
  ntRead: number;
  ntTotal: number;
  ntPercent: number;
  booksCompleted: number;
  booksInProgress: number;
  booksNotStarted: number;
}

export function calculateCompletionStats(chapters: Record<string, ChapterProgress>): CompletionStats {
  let otRead = 0;
  let ntRead = 0;
  let booksCompleted = 0;
  let booksInProgress = 0;
  let booksNotStarted = 0;

  for (const book of BIBLE_BOOKS) {
    let bookRead = 0;
    for (let ch = 1; ch <= book.chapters; ch++) {
      if (chapters[chapterKey(book.id, ch)]?.completed) {
        bookRead += 1;
      }
    }
    if (book.testament === 'OT') otRead += bookRead;
    else ntRead += bookRead;

    if (bookRead === book.chapters) booksCompleted += 1;
    else if (bookRead > 0) booksInProgress += 1;
    else booksNotStarted += 1;
  }

  const totalRead = otRead + ntRead;
  return {
    totalRead,
    totalChapters: TOTAL_CHAPTERS,
    percentComplete: (totalRead / TOTAL_CHAPTERS) * 100,
    otRead,
    otTotal: OT_CHAPTERS,
    otPercent: (otRead / OT_CHAPTERS) * 100,
    ntRead,
    ntTotal: NT_CHAPTERS,
    ntPercent: (ntRead / NT_CHAPTERS) * 100,
    booksCompleted,
    booksInProgress,
    booksNotStarted,
  };
}
