import {
  ALL_CHAPTER_REFS,
  NT_CHAPTER_REFS,
  OT_CHAPTER_REFS,
  TOTAL_CHAPTERS,
  getChapterIndex,
} from '../data/bibleBooks';
import { CHRONOLOGICAL_CHAPTER_REFS } from '../data/chronologicalOrder';
import {
  CHAPTER_TO_CHARACTER_ARC,
  CHARACTER_CHAPTER_REFS,
  RESOLVED_CHARACTER_ARCS,
} from '../data/characterOrder';
import type {
  CatchUpConfig,
  ChapterProgress,
  ChapterRef,
  ReadingPlanId,
} from '../types/bible';
import { addDays, parseLocalDate, toLocalDateString, type YearlyStats } from './dateStats';

export interface ReadingPlanMeta {
  id: ReadingPlanId;
  name: string;
  shortName: string;
  description: string;
  paceLabel: string;
  durationDays?: number; // If distinct from 365/366
}

export const READING_PLANS: ReadingPlanMeta[] = [
  {
    id: 'canonical',
    name: 'Canonical (Genesis–Revelation)',
    shortName: 'Canonical',
    description:
      'Read straight through from Genesis 1 to Revelation 22 in order, evenly paced across your year.',
    paceLabel: '~3–4 chapters/day',
  },
  {
    id: 'blended',
    name: 'Blended OT + NT Daily',
    shortName: 'Blended OT + NT',
    description:
      'Balance each day with a slice of the Old Testament alongside the New Testament.',
    paceLabel: '~2–3 OT + 1 NT/day',
  },
  {
    id: 'mcheyne',
    name: "M'Cheyne Classic (4 Readings)",
    shortName: "M'Cheyne",
    description:
      'Classic 4-track daily variety combining History, Prophets, Gospels/Acts, and Poetry/Epistles.',
    paceLabel: '~3–4 tracks/day',
  },
  {
    id: 'chronological',
    name: 'Chronological Bible in a Year',
    shortName: 'Chronological',
    description:
      'Walk through Scripture in historical order — Job with Patriarchs, Psalms with David, Epistles with Acts.',
    paceLabel: '~3–4 chapters/day',
  },
  {
    id: 'characters',
    name: 'Bible in a Year by Characters',
    shortName: 'By Characters',
    description:
      'Walk through all 1,189 chapters in a year following 26 biblical lives — from Adam & Noah to Moses, David, Elijah, Jesus, Peter, Paul, and John.',
    paceLabel: '~3–4 chapters/day',
  },
  {
    id: 'nt90',
    name: 'New Testament in 90 Days',
    shortName: 'NT in 90 Days',
    description:
      'Focus on all 260 New Testament chapters over a focused 90-day sprint (~3 chapters/day).',
    paceLabel: '~3 NT chapters/day',
    durationDays: 90,
  },
  {
    id: 'psalms_proverbs',
    name: 'Psalms & Proverbs Monthly',
    shortName: 'Psalms & Proverbs',
    description:
      'Daily wisdom and worship: 1 Proverb and up to 5 Psalms matched to today’s day of the month.',
    paceLabel: '5–6 chapters/day',
    durationDays: 31,
  },
  {
    id: 'custom',
    name: 'Custom / Free Reading',
    shortName: 'Free Reading',
    description:
      'Read any book or chapter in any order. We’ll suggest your next unread chapters automatically.',
    paceLabel: 'Your own pace',
  },
];

export function getPlanMeta(plan: ReadingPlanId): ReadingPlanMeta {
  return READING_PLANS.find((p) => p.id === plan) ?? READING_PLANS[0];
}

// Pre-computed M'Cheyne 4 tracks covering all 1,189 chapters
const MCHEYNE_POETRY_IDS = new Set(['PSA', 'PRO', 'ECC', 'SNG']);
const MCHEYNE_TRACK_A = OT_CHAPTER_REFS.filter((r) => {
  const order = ALL_CHAPTER_REFS.indexOf(r);
  const idx2ChEnd = ALL_CHAPTER_REFS.findIndex((c) => c.bookId === '2CH' && c.chapter === 36);
  return order <= idx2ChEnd;
});
const MCHEYNE_TRACK_B = OT_CHAPTER_REFS.filter((r) => {
  const order = ALL_CHAPTER_REFS.indexOf(r);
  const idx2ChEnd = ALL_CHAPTER_REFS.findIndex((c) => c.bookId === '2CH' && c.chapter === 36);
  return order > idx2ChEnd && !MCHEYNE_POETRY_IDS.has(r.bookId);
});
const MCHEYNE_TRACK_C = NT_CHAPTER_REFS.filter((r) =>
  ['MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM'].includes(r.bookId)
);
const MCHEYNE_TRACK_D: ChapterRef[] = [
  ...OT_CHAPTER_REFS.filter((r) => MCHEYNE_POETRY_IDS.has(r.bookId)),
  ...NT_CHAPTER_REFS.filter((r) => !['MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM'].includes(r.bookId)),
];

function sliceRange(refs: ChapterRef[], day: number, totalDays: number): ChapterRef[] {
  if (refs.length === 0) return [];
  const safeDay = Math.max(1, Math.min(totalDays, day));
  const startIdx = Math.floor(((safeDay - 1) * refs.length) / totalDays);
  const endIdx = Math.floor((safeDay * refs.length) / totalDays);
  if (endIdx <= startIdx) {
    return [];
  }
  return refs.slice(startIdx, endIdx);
}

function getOrderedPoolForPlan(plan: ReadingPlanId): ChapterRef[] {
  if (plan === 'chronological') return CHRONOLOGICAL_CHAPTER_REFS;
  if (plan === 'characters') return CHARACTER_CHAPTER_REFS;
  if (plan === 'nt90') return NT_CHAPTER_REFS;
  if (plan === 'psalms_proverbs') {
    return ALL_CHAPTER_REFS.filter((r) => r.bookId === 'PSA' || r.bookId === 'PRO');
  }
  return ALL_CHAPTER_REFS;
}

export interface CharacterFocusInfo {
  id: string;
  character: string;
  subtitle: string;
  arcIndex: number;
  totalArcs: number;
  arcRead: number;
  arcTotal: number;
}

export interface DailyAssignment {
  dayNumber: number;
  chapters: ChapterRef[];
  isPreview: boolean;
  isRebalanced?: boolean;
  label: string;
  characterFocus?: CharacterFocusInfo;
}

function buildCharacterFocus(
  todaysChapters: ChapterRef[],
  allProgress: Record<string, ChapterProgress>
): CharacterFocusInfo | undefined {
  if (todaysChapters.length === 0) return undefined;
  const lead = todaysChapters.find((c) => !allProgress[c.key]?.completed) ?? todaysChapters[0];
  const arc = CHAPTER_TO_CHARACTER_ARC.get(lead.key);
  if (!arc) return undefined;
  const arcRead = arc.chapters.filter((c) => allProgress[c.key]?.completed).length;
  return {
    id: arc.id,
    character: arc.character,
    subtitle: arc.subtitle,
    arcIndex: arc.arcIndex,
    totalArcs: RESOLVED_CHARACTER_ARCS.length,
    arcRead,
    arcTotal: arc.chapters.length,
  };
}

export function getReadingForDay(
  plan: ReadingPlanId,
  yearlyStats: YearlyStats,
  chapters: Record<string, ChapterProgress>,
  lastOpened: { bookId: string; chapter: number },
  catchUp?: CatchUpConfig
): DailyAssignment {
  const isPreview = yearlyStats.status === 'upcoming';
  const effectiveDay = isPreview
    ? 1
    : Math.max(1, Math.min(yearlyStats.totalDays, yearlyStats.dayNumber));

  // Custom / Free Reading
  if (plan === 'custom') {
    const startIdx = Math.max(0, getChapterIndex(lastOpened.bookId, lastOpened.chapter));
    const suggested: ChapterRef[] = [];
    for (let offset = 0; offset < ALL_CHAPTER_REFS.length && suggested.length < 3; offset++) {
      const candidate = ALL_CHAPTER_REFS[(startIdx + offset) % ALL_CHAPTER_REFS.length];
      if (!chapters[candidate.key]?.completed) {
        suggested.push(candidate);
      }
    }
    return {
      dayNumber: effectiveDay,
      chapters: suggested,
      isPreview,
      label: suggested.length > 0 ? 'Suggested Next' : 'Bible Completed',
    };
  }

  // Psalms & Proverbs Monthly Rhythm (no rebalance needed)
  if (plan === 'psalms_proverbs') {
    const todayDate = parseLocalDate(yearlyStats.today);
    const dayOfMonth = todayDate.getDate(); // 1..31
    const refs: ChapterRef[] = [];
    const proRef = ALL_CHAPTER_REFS.find((r) => r.bookId === 'PRO' && r.chapter === dayOfMonth);
    if (proRef) refs.push(proRef);
    for (let mult = 0; mult < 5; mult++) {
      const psalmNum = dayOfMonth + mult * 30;
      if (psalmNum <= 150) {
        const psaRef = ALL_CHAPTER_REFS.find((r) => r.bookId === 'PSA' && r.chapter === psalmNum);
        if (psaRef) refs.push(psaRef);
      }
    }
    return {
      dayNumber: dayOfMonth,
      chapters: refs,
      isPreview: false,
      label: `Day ${dayOfMonth} · Psalms & Proverbs`,
    };
  }

  // Rebalanced Smart Catch-Up Mode
  if (catchUp?.mode === 'rebalance' && !isPreview && plan !== 'blended' && plan !== 'mcheyne') {
    const pool = getOrderedPoolForPlan(plan);
    const unread = pool.filter((r) => !chapters[r.key]?.completed);
    const targetDuration = plan === 'nt90' ? 90 : yearlyStats.totalDays;
    const remainingDays = Math.max(1, targetDuration - effectiveDay + 1);
    const dailyCount = Math.max(1, Math.min(unread.length, Math.ceil(unread.length / remainingDays)));
    const picks = unread.slice(0, dailyCount);
    const characterFocus = plan === 'characters' ? buildCharacterFocus(picks, chapters) : undefined;
    return {
      dayNumber: effectiveDay,
      chapters: picks,
      isPreview: false,
      isRebalanced: true,
      label:
        unread.length > 0
          ? `Catch-Up Plan · ${dailyCount} chapter${dailyCount === 1 ? '' : 's'} today`
          : 'Plan Completed',
      characterFocus,
    };
  }

  if (catchUp?.mode === 'rebalance' && !isPreview && (plan === 'blended' || plan === 'mcheyne')) {
    const unread = ALL_CHAPTER_REFS.filter((r) => !chapters[r.key]?.completed);
    const remainingDays = Math.max(1, yearlyStats.totalDays - effectiveDay + 1);
    const dailyCount = Math.max(1, Math.min(unread.length, Math.ceil(unread.length / remainingDays)));
    // Mix OT + NT in rebalance
    const unreadOt = unread.filter((r) => r.testament === 'OT');
    const unreadNt = unread.filter((r) => r.testament === 'NT');
    const ntPick = Math.min(unreadNt.length, Math.max(1, Math.round(dailyCount * 0.25)));
    const otPick = Math.min(unreadOt.length, Math.max(0, dailyCount - ntPick));
    const picks = [...unreadOt.slice(0, otPick), ...unreadNt.slice(0, ntPick)];
    return {
      dayNumber: effectiveDay,
      chapters: picks,
      isPreview: false,
      isRebalanced: true,
      label:
        unread.length > 0
          ? `Catch-Up Plan · ${picks.length} chapter${picks.length === 1 ? '' : 's'} today`
          : 'Plan Completed',
    };
  }

  // NT in 90 Days
  if (plan === 'nt90') {
    const ntDay = Math.min(90, effectiveDay);
    return {
      dayNumber: ntDay,
      chapters: sliceRange(NT_CHAPTER_REFS, ntDay, 90),
      isPreview,
      label: isPreview ? 'Day 1 Preview (NT 90)' : `Day ${ntDay} of 90 (NT)`,
    };
  }

  // Chronological
  if (plan === 'chronological') {
    return {
      dayNumber: effectiveDay,
      chapters: sliceRange(CHRONOLOGICAL_CHAPTER_REFS, effectiveDay, yearlyStats.totalDays),
      isPreview,
      label: isPreview ? 'Day 1 Preview (Chronological)' : `Day ${effectiveDay} Chronological`,
    };
  }

  // By Characters (26 biblical character arcs)
  if (plan === 'characters') {
    const todays = sliceRange(CHARACTER_CHAPTER_REFS, effectiveDay, yearlyStats.totalDays);
    const characterFocus = buildCharacterFocus(todays, chapters);
    return {
      dayNumber: effectiveDay,
      chapters: todays,
      isPreview,
      label: characterFocus
        ? isPreview
          ? `Day 1 Preview · ${characterFocus.character}`
          : `Day ${effectiveDay} · ${characterFocus.character}`
        : isPreview
          ? 'Day 1 Preview (By Characters)'
          : `Day ${effectiveDay} · By Characters`,
      characterFocus,
    };
  }

  // M'Cheyne 4-Track
  if (plan === 'mcheyne') {
    const combined = [
      ...sliceRange(MCHEYNE_TRACK_A, effectiveDay, yearlyStats.totalDays),
      ...sliceRange(MCHEYNE_TRACK_B, effectiveDay, yearlyStats.totalDays),
      ...sliceRange(MCHEYNE_TRACK_C, effectiveDay, yearlyStats.totalDays),
      ...sliceRange(MCHEYNE_TRACK_D, effectiveDay, yearlyStats.totalDays),
    ];
    return {
      dayNumber: effectiveDay,
      chapters: combined,
      isPreview,
      label: isPreview ? "Day 1 Preview (M'Cheyne)" : `Day ${effectiveDay} · M'Cheyne`,
    };
  }

  // Blended OT + NT
  if (plan === 'blended') {
    const ot = sliceRange(OT_CHAPTER_REFS, effectiveDay, yearlyStats.totalDays);
    const nt = sliceRange(NT_CHAPTER_REFS, effectiveDay, yearlyStats.totalDays);
    return {
      dayNumber: effectiveDay,
      chapters: [...ot, ...nt],
      isPreview,
      label: isPreview ? 'Day 1 Preview (OT + NT)' : `Day ${effectiveDay} Reading`,
    };
  }

  // Canonical
  return {
    dayNumber: effectiveDay,
    chapters: sliceRange(ALL_CHAPTER_REFS, effectiveDay, yearlyStats.totalDays),
    isPreview,
    label: isPreview ? 'Day 1 Preview' : `Day ${effectiveDay} Reading`,
  };
}

export interface PaceStatus {
  status: 'ahead' | 'on_track' | 'behind' | 'upcoming' | 'complete';
  expectedChapters: number;
  delta: number;
  label: string;
  detail: string;
}

export function calculatePace(
  plan: ReadingPlanId,
  yearlyStats: YearlyStats,
  totalRead: number,
  chapters?: Record<string, ChapterProgress>,
  catchUp?: CatchUpConfig
): PaceStatus {
  if (plan === 'nt90' && chapters) {
    const ntRead = NT_CHAPTER_REFS.filter((r) => chapters[r.key]?.completed).length;
    if (ntRead >= NT_CHAPTER_REFS.length) {
      return {
        status: 'complete',
        expectedChapters: NT_CHAPTER_REFS.length,
        delta: 0,
        label: 'Complete',
        detail: 'All 260 New Testament chapters finished!',
      };
    }
    if (yearlyStats.status === 'upcoming') {
      return {
        status: 'upcoming',
        expectedChapters: 0,
        delta: ntRead,
        label: `Starts in ${yearlyStats.daysUntilStart}d`,
        detail: 'Ready for your 90-day NT journey',
      };
    }
    const dayClamped = Math.min(90, yearlyStats.dayNumber);
    const expectedNt = Math.round((dayClamped / 90) * NT_CHAPTER_REFS.length);
    const delta = ntRead - expectedNt;
    if (delta >= 3) {
      return {
        status: 'ahead',
        expectedChapters: expectedNt,
        delta,
        label: 'Ahead',
        detail: `${delta} NT chapter${delta === 1 ? '' : 's'} ahead of 90-day pace`,
      };
    }
    if (delta <= -3) {
      return {
        status: 'behind',
        expectedChapters: expectedNt,
        delta,
        label: 'Behind',
        detail: `${Math.abs(delta)} NT chapter${Math.abs(delta) === 1 ? '' : 's'} behind · keep going`,
      };
    }
    return {
      status: 'on_track',
      expectedChapters: expectedNt,
      delta,
      label: 'On Track',
      detail: 'Right on pace for your 90-day NT plan',
    };
  }

  if (totalRead >= TOTAL_CHAPTERS) {
    return {
      status: 'complete',
      expectedChapters: TOTAL_CHAPTERS,
      delta: totalRead - TOTAL_CHAPTERS,
      label: 'Complete',
      detail: 'All 1,189 chapters finished!',
    };
  }

  if (yearlyStats.status === 'upcoming') {
    return {
      status: 'upcoming',
      expectedChapters: 0,
      delta: totalRead,
      label: `Starts in ${yearlyStats.daysUntilStart}d`,
      detail:
        totalRead > 0
          ? `${totalRead} chapter${totalRead === 1 ? '' : 's'} read ahead of start date`
          : 'Ready when you are',
    };
  }

  if (catchUp?.mode === 'rebalance') {
    const remaining = TOTAL_CHAPTERS - totalRead;
    const daysLeft = Math.max(1, yearlyStats.daysLeft + 1);
    const perDay = Math.ceil(remaining / daysLeft);
    return {
      status: 'on_track',
      expectedChapters: totalRead,
      delta: 0,
      label: 'Rebalanced',
      detail: `${perDay} ch/day spreads remaining ${remaining} chapters cleanly`,
    };
  }

  if (plan === 'psalms_proverbs') {
    return {
      status: 'on_track',
      expectedChapters: totalRead,
      delta: 0,
      label: 'Monthly Rhythm',
      detail: 'Enjoy daily Psalms & Proverbs at your own pace',
    };
  }

  const expectedChapters = Math.round((yearlyStats.dayNumber / yearlyStats.totalDays) * TOTAL_CHAPTERS);
  const delta = totalRead - expectedChapters;

  if (delta >= 3) {
    return {
      status: 'ahead',
      expectedChapters,
      delta,
      label: 'Ahead',
      detail: `${delta} chapter${delta === 1 ? '' : 's'} ahead of schedule`,
    };
  }

  if (delta <= -3) {
    const behind = Math.abs(delta);
    return {
      status: 'behind',
      expectedChapters,
      delta,
      label: 'Behind',
      detail: `${behind} chapter${behind === 1 ? '' : 's'} behind · take it one day at a time`,
    };
  }

  return {
    status: 'on_track',
    expectedChapters,
    delta,
    label: 'On Track',
    detail:
      delta === 0
        ? 'Right on pace with your start date'
        : delta > 0
          ? `${delta} chapter${delta === 1 ? '' : 's'} ahead of pace`
          : `${Math.abs(delta)} chapter${Math.abs(delta) === 1 ? '' : 's'} to catch up`,
  };
}

/**
 * Computes a new startDate so the user's current completed chapter count
 * aligns right on track with today.
 */
export function calculateShiftedStartDate(
  plan: ReadingPlanId,
  totalRead: number,
  chapters: Record<string, ChapterProgress>,
  todayDate: Date = new Date()
): string {
  const todayStr = toLocalDateString(todayDate);
  if (plan === 'nt90') {
    const ntRead = NT_CHAPTER_REFS.filter((r) => chapters[r.key]?.completed).length;
    const daysCovered = Math.max(0, Math.round((ntRead / NT_CHAPTER_REFS.length) * 90));
    return addDays(todayStr, -Math.max(0, daysCovered - 1));
  }
  const daysCovered = Math.max(0, Math.round((totalRead / TOTAL_CHAPTERS) * 365));
  return addDays(todayStr, -Math.max(0, daysCovered - 1));
}

/**
 * Resolves the exact reading assignment for a specific 1-based plan day,
 * powering Prev/Today/Next navigation in the Daily Apostolic Devotional.
 */
export function getReadingForSpecificDay(
  plan: ReadingPlanId,
  dayNumber: number,
  totalDays: number,
  chapters: Record<string, ChapterProgress>,
  lastOpened: { bookId: string; chapter: number },
  catchUp?: CatchUpConfig,
  referenceDateStr?: string
): DailyAssignment {
  const planMaxDays = plan === 'nt90' ? 90 : plan === 'psalms_proverbs' ? 31 : Math.max(1, totalDays);
  const clampedDay = Math.max(1, Math.min(planMaxDays, Math.round(dayNumber)));
  const dateStr = referenceDateStr || toLocalDateString();
  const shimStats: YearlyStats = {
    today: plan === 'psalms_proverbs' ? `${dateStr.slice(0, 8)}${String(clampedDay).padStart(2, '0')}` : dateStr,
    startDate: dateStr,
    endDate: dateStr,
    totalDays: Math.max(1, totalDays),
    dayNumber: clampedDay,
    daysLeft: Math.max(0, totalDays - clampedDay),
    daysUntilStart: 0,
    daysPastEnd: 0,
    containsLeapDay: totalDays === 366,
    percentOfYear: (clampedDay / Math.max(1, totalDays)) * 100,
    status: 'active',
  };
  return getReadingForDay(plan, shimStats, chapters, lastOpened, catchUp);
}
