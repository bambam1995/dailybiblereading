import { formatReferenceRange } from './bibleBooks';
import { OT_LAW_AND_HISTORY_DEVOTIONALS } from './devotionals/otLawAndHistory';
import { OT_POETRY_AND_PROPHETS_DEVOTIONALS } from './devotionals/otPoetryAndProphets';
import { NT_GOSPELS_AND_ACTS_DEVOTIONALS } from './devotionals/ntGospelsAndActs';
import { NT_EPISTLES_AND_REVELATION_DEVOTIONALS } from './devotionals/ntEpistlesAndRevelation';
import type { DevotionalAnchorRef, DevotionalSegment } from './devotionals/types';
import type { ChapterRef, ReadingPlanId } from '../types/bible';
import type { DailyAssignment } from '../utils/readingPlans';

export type { DevotionalAnchorRef, DevotionalSegment };

export const ALL_DEVOTIONAL_SEGMENTS: DevotionalSegment[] = [
  ...OT_LAW_AND_HISTORY_DEVOTIONALS,
  ...OT_POETRY_AND_PROPHETS_DEVOTIONALS,
  ...NT_GOSPELS_AND_ACTS_DEVOTIONALS,
  ...NT_EPISTLES_AND_REVELATION_DEVOTIONALS,
];

export interface DevotionalConnectingThread {
  heading: string;
  body: string;
  secondaryRef: DevotionalAnchorRef;
  secondaryLabel: string;
}

export interface DailyDevotional {
  key: string; // stable tracking key e.g. "canonical:day-1"
  plan: ReadingPlanId;
  dayNumber: number;
  totalDays: number;
  label: string;
  readingSummary: string;
  assignedChapters: ChapterRef[];
  title: string;
  theme: string;
  planLensIntro: string;
  anchorRef: DevotionalAnchorRef;
  anchorQuote: string;
  narrative: [string, string];
  connectingThread?: DevotionalConnectingThread;
  apostolicTakeaway: string;
  reflectionQuestion: string;
  prayer: string;
  speechChunks: string[];
}

export interface DevotionalProgress {
  readKeys: Record<string, string>; // key -> ISO timestamp
  notes: Record<string, string>; // key -> personal reflection note
}

const DEVOTIONAL_STORAGE_PREFIX = 'dbr_devotional_log_v1:';

function devotionalStorageKey(profileId: string): string {
  return `${DEVOTIONAL_STORAGE_PREFIX}${profileId || 'default'}`;
}

export function loadDevotionalProgress(profileId: string = 'default'): DevotionalProgress {
  try {
    const raw = localStorage.getItem(devotionalStorageKey(profileId));
    if (!raw) return { readKeys: {}, notes: {} };
    const parsed = JSON.parse(raw) as Partial<DevotionalProgress>;
    return {
      readKeys: parsed.readKeys && typeof parsed.readKeys === 'object' ? parsed.readKeys : {},
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
    };
  } catch {
    return { readKeys: {}, notes: {} };
  }
}

export function saveDevotionalProgress(
  profileId: string = 'default',
  progress: DevotionalProgress
): void {
  try {
    localStorage.setItem(devotionalStorageKey(profileId), JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function countReadDevotionals(profileId: string = 'default'): number {
  return Object.keys(loadDevotionalProgress(profileId).readKeys).length;
}

export function findDevotionalSegment(bookId: string, chapter: number): DevotionalSegment {
  const exact = ALL_DEVOTIONAL_SEGMENTS.find(
    (seg) => seg.bookId === bookId && chapter >= seg.startChapter && chapter <= seg.endChapter
  );
  if (exact) return exact;
  const bookFallback = ALL_DEVOTIONAL_SEGMENTS.find((seg) => seg.bookId === bookId);
  if (bookFallback) return bookFallback;
  return ALL_DEVOTIONAL_SEGMENTS[0];
}

function buildPlanLensIntro(
  plan: ReadingPlanId,
  assignment: DailyAssignment,
  readingSummary: string,
  primary: DevotionalSegment,
  secondaries: DevotionalSegment[]
): string {
  if (assignment.isRebalanced) {
    return `Catch-up reflection aligned directly to today’s reading (${readingSummary}). Even when catching up, let the Spirit speak one clear truth into your heart.`;
  }

  switch (plan) {
    case 'canonical':
      return `Canonical Journey · Day ${assignment.dayNumber}: Follow the unfolding story of the One True God from Genesis to Revelation through today’s passage (${readingSummary}).`;
    case 'blended':
      if (secondaries.length > 0) {
        return `Blended OT + NT · Day ${assignment.dayNumber}: Today’s reading pairs Old Testament revelation with New Testament fulfillment — watch how the shadow in ${primary.anchorRef.label} meets Jesus in ${secondaries[0].anchorRef.label}.`;
      }
      return `Blended OT + NT · Day ${assignment.dayNumber}: Meditate on today’s assigned passage (${readingSummary}) through the lens of Christ fulfilling the whole counsel of God.`;
    case 'mcheyne':
      return `M’Cheyne 4-Track · Day ${assignment.dayNumber}: Four streams of Scripture flow together today (${readingSummary}), uniting under one Apostolic thread centered in Jesus Christ.`;
    case 'chronological':
      return `Chronological Timeline · Day ${assignment.dayNumber}: Step into the historical moment of ${readingSummary} and see how the Almighty faithfully steered history toward Calvary and Pentecost.`;
    case 'characters':
      if (assignment.characterFocus) {
        return `Character Journey · Arc ${assignment.characterFocus.arcIndex} of ${assignment.characterFocus.totalArcs} — ${assignment.characterFocus.character} (${assignment.characterFocus.subtitle}). Today’s reading (${readingSummary}) shows how God works through surrendered lives.`;
      }
      return `Character Journey · Day ${assignment.dayNumber}: Walk through ${readingSummary} watching how the One True God meets, shapes, and sends ordinary people.`;
    case 'nt90':
      return `NT in 90 Days · Day ${assignment.dayNumber} of 90: Stay immersed in the life, death, resurrection, and Apostolic church of Jesus Christ through ${readingSummary}.`;
    case 'psalms_proverbs':
      return `Psalms & Proverbs · Day ${assignment.dayNumber}: Daily worship and wisdom drawn from today’s reading (${readingSummary}) — training both heart and lips in the Spirit.`;
    default:
      return `Personal Reading Reflection: Grounded directly in your current passage (${readingSummary}) as you walk with Jesus today.`;
  }
}

function buildConnectingThread(
  plan: ReadingPlanId,
  primary: DevotionalSegment,
  secondaries: DevotionalSegment[]
): DevotionalConnectingThread | undefined {
  if (secondaries.length === 0) return undefined;

  const secondary = secondaries[0];
  const others = secondaries.slice(1);
  const extraLine =
    others.length > 0
      ? ` Along with ${others.map((s) => `${s.anchorRef.label} (“${s.title}”)`).join(' and ')}, all of today’s streams point to the exact same truth:`
      : '';

  const heading =
    plan === 'blended'
      ? 'Connecting Old & New Testaments'
      : plan === 'mcheyne'
        ? 'Connecting Today’s 4 Tracks'
        : 'Connecting Today’s Passages';

  const body = `Notice how today’s reading bridges “${primary.title}” (${primary.anchorRef.label}) with “${secondary.title}” (${secondary.anchorRef.label}): “${secondary.anchorQuote}”${extraLine} ${secondary.apostolicTakeaway}`;

  return {
    heading,
    body,
    secondaryRef: secondary.anchorRef,
    secondaryLabel: secondary.anchorRef.label,
  };
}

export function buildDailyDevotional(
  plan: ReadingPlanId,
  assignment: DailyAssignment,
  totalDays: number
): DailyDevotional {
  const assignedChapters = assignment.chapters;
  const readingSummary =
    assignedChapters.length > 0
      ? formatReferenceRange(assignedChapters)
      : 'Your Completed Reading Plan';

  const firstRef = assignedChapters[0] ?? {
    bookId: 'REV',
    bookName: 'Revelation',
    chapter: 22,
    testament: 'NT' as const,
    key: 'REV:22',
  };

  // Deduplicate distinct devotional segments represented in today's chapters
  const seenSegIds = new Set<string>();
  const matchedSegments: DevotionalSegment[] = [];
  for (const ref of assignedChapters) {
    const seg = findDevotionalSegment(ref.bookId, ref.chapter);
    const segId = `${seg.bookId}:${seg.startChapter}-${seg.endChapter}`;
    if (!seenSegIds.has(segId)) {
      seenSegIds.add(segId);
      matchedSegments.push(seg);
    }
  }

  const primary = matchedSegments[0] ?? findDevotionalSegment(firstRef.bookId, firstRef.chapter);
  const secondaries = matchedSegments.slice(1);
  const planLensIntro = buildPlanLensIntro(plan, assignment, readingSummary, primary, secondaries);
  const connectingThread = buildConnectingThread(plan, primary, secondaries);

  const planMaxDays =
    plan === 'nt90' ? 90 : plan === 'psalms_proverbs' ? 31 : Math.max(1, totalDays);
  const dayKey = `${plan}:day-${assignment.dayNumber}`;

  const speechChunks: string[] = [
    `${primary.title}. Today’s reading: ${readingSummary}.`,
    `${primary.anchorRef.label}. ${primary.anchorQuote}`,
    primary.narrative[0],
    primary.narrative[1],
    ...(connectingThread ? [`${connectingThread.heading}. ${connectingThread.body}`] : []),
    `Apostolic Takeaway. ${primary.apostolicTakeaway}`,
    `Let us pray. ${primary.prayer}`,
  ];

  return {
    key: dayKey,
    plan,
    dayNumber: assignment.dayNumber,
    totalDays: planMaxDays,
    label: assignment.label,
    readingSummary,
    assignedChapters,
    title: primary.title,
    theme: primary.theme,
    planLensIntro,
    anchorRef: primary.anchorRef,
    anchorQuote: primary.anchorQuote,
    narrative: primary.narrative,
    connectingThread,
    apostolicTakeaway: primary.apostolicTakeaway,
    reflectionQuestion: primary.reflectionQuestion,
    prayer: primary.prayer,
    speechChunks,
  };
}
