import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Bookmark,
  Check,
  CheckCheck,
  Compass,
  Moon,
  Sparkles,
  Sun,
  Sunrise,
  Users,
  X,
} from 'lucide-react';
import { formatReferenceRange, getBookById, parseChapterKey } from '../data/bibleBooks';
import {
  buildDailyDevotional,
  loadDevotionalProgress,
  saveDevotionalProgress,
} from '../data/apostolicDevotionals';
import type {
  AppPreferences,
  ChapterProgress,
  DevotionalProgress,
  FamilyCheerItem,
  FamilyCheerKind,
  FamilyGroup,
  FamilyMemberProgress,
  FamilyPrayerItem,
  ProfileSummary,
  VerseAnnotation,
} from '../types/bible';
import type { CloudUser } from '../services/cloudSync';
import { CharacterJourneyModal } from './CharacterJourneyModal';
import { FamilyCard } from './FamilyCard';
import type { CompletionStats, StreakStats, YearlyStats } from '../utils/dateStats';
import {
  calculateShiftedStartDate,
  getPlanMeta,
  type DailyAssignment,
  type PaceStatus,
} from '../utils/readingPlans';
import { ProgressStats } from './ProgressStats';
import { ReadingHeatmap } from './ReadingHeatmap';
import type { VerseCardTarget } from './VerseCardModal';
import { VerseOfTheDayCard } from './VerseOfTheDayCard';

interface DashboardProps {
  preferences: AppPreferences;
  yearlyStats: YearlyStats;
  completion: CompletionStats;
  streak: StreakStats;
  pace: PaceStatus;
  todayAssignment: DailyAssignment;
  chapters: Record<string, ChapterProgress>;
  annotations: Record<string, VerseAnnotation>;
  lastOpened: { bookId: string; chapter: number };
  activeProfile: ProfileSummary;
  activeProfileId: string;
  devotionalProgress?: DevotionalProgress;
  onUpdateDevotionalProgress?: (next: DevotionalProgress) => void;
  onOpenDevotional: () => void;
  onOpenChapter: (bookId: string, chapter: number, verse?: number | null) => void;
  onToggleChapter: (bookId: string, chapter: number) => void;
  onMarkMultipleComplete: (items: { bookId: string; chapter: number }[]) => void;
  onChangeStartDate: (dateStr: string) => void;
  onUpdateCatchUp: (mode: 'none' | 'rebalance') => void;
  onOpenBooks: () => void;
  onOpenVerseCard: (target: VerseCardTarget) => void;
  onToggleTheme: () => void;
  onNotify: (msg: string) => void;
  cloudUser?: CloudUser | null;
  familyGroup?: FamilyGroup | null;
  familyMembers?: FamilyMemberProgress[];
  familyPrayers?: FamilyPrayerItem[];
  familyCheers?: FamilyCheerItem[];
  onSendFamilyCheer?: (toMember: FamilyMemberProgress, kind: FamilyCheerKind, message: string) => void;
  onDeleteFamilyCheer?: (cheerId: string) => void;
  onOpenSettings?: () => void;
  onOpenFamilyPrayers?: () => void;
  onCopyFamilyInvite?: (code: string) => void;
  completedStudiesCount?: number;
  totalStudiesCount?: number;
  onOpenStudies?: () => void;
}

const STARTER_PASSAGES = [
  { bookId: 'GEN', chapter: 1, title: 'Genesis 1', subtitle: 'The Creation' },
  { bookId: 'PSA', chapter: 23, title: 'Psalm 23', subtitle: 'The Lord Is My Shepherd' },
  { bookId: 'JHN', chapter: 1, title: 'John 1', subtitle: 'The Word Became Flesh' },
];

export const Dashboard: React.FC<DashboardProps> = ({
  preferences,
  yearlyStats,
  completion,
  streak,
  pace,
  todayAssignment,
  chapters,
  annotations,
  lastOpened,
  activeProfile,
  activeProfileId,
  devotionalProgress,
  onUpdateDevotionalProgress,
  onOpenDevotional,
  onOpenChapter,
  onToggleChapter,
  onMarkMultipleComplete,
  onChangeStartDate,
  onUpdateCatchUp,
  onOpenBooks,
  onOpenVerseCard,
  onToggleTheme,
  onNotify,
  cloudUser = null,
  familyGroup = null,
  familyMembers = [],
  familyPrayers = [],
  familyCheers = [],
  onSendFamilyCheer,
  onDeleteFamilyCheer,
  onOpenSettings,
  onOpenFamilyPrayers,
  onCopyFamilyInvite,
  completedStudiesCount = 0,
  totalStudiesCount = 0,
  onOpenStudies,
}) => {
  const [showCatchUpModal, setShowCatchUpModal] = useState(false);
  const [showCharacterJourney, setShowCharacterJourney] = useState(false);
  const [localDevProgress, setLocalDevProgress] = useState<DevotionalProgress>(() =>
    loadDevotionalProgress(activeProfileId)
  );
  const activeDevProgress = devotionalProgress ?? localDevProgress;

  useEffect(() => {
    if (devotionalProgress) return;
    setLocalDevProgress(loadDevotionalProgress(activeProfileId));
  }, [activeProfileId, devotionalProgress]);

  const todayDevotional = useMemo(
    () => buildDailyDevotional(preferences.plan, todayAssignment, yearlyStats.totalDays),
    [preferences.plan, todayAssignment, yearlyStats.totalDays]
  );
  const todayDevotionalDone = Boolean(activeDevProgress.readKeys[todayDevotional.key]);

  const handleToggleTodayDevotional = () => {
    const nextRead = { ...activeDevProgress.readKeys };
    if (nextRead[todayDevotional.key]) {
      delete nextRead[todayDevotional.key];
    } else {
      nextRead[todayDevotional.key] = new Date().toISOString();
    }
    const next: DevotionalProgress = { ...activeDevProgress, readKeys: nextRead };
    saveDevotionalProgress(activeProfileId, next);
    if (onUpdateDevotionalProgress) {
      onUpdateDevotionalProgress(next);
    } else {
      setLocalDevProgress(next);
    }
    onNotify(todayDevotionalDone ? 'Devotional unmarked' : 'Daily devotional marked complete!');
  };

  const planMeta = getPlanMeta(preferences.plan);
  const assignedRefs = todayAssignment.chapters;
  const unreadRefs = assignedRefs.filter((r) => !chapters[r.key]?.completed);
  const allAssignedDone = assignedRefs.length > 0 && unreadRefs.length === 0;
  const primaryReadTarget = unreadRefs[0] ?? assignedRefs[0] ?? lastOpened;

  const recentBookmarks = Object.entries(annotations)
    .filter(([, a]) => a.bookmarked)
    .sort((a, b) => (b[1].updatedAt || '').localeCompare(a[1].updatedAt || ''))
    .slice(0, 4)
    .map(([key]) => {
      const parts = key.split(':');
      if (parts.length !== 3) return null;
      const book = getBookById(parts[0]);
      if (!book) return null;
      return {
        bookId: book.id,
        bookName: book.name,
        chapter: Number(parts[1]),
        verse: Number(parts[2]),
        key,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const recentNotes = Object.entries(chapters)
    .filter(([, c]) => c.note && c.note.trim().length > 0)
    .map(([key, c]) => {
      const parsed = parseChapterKey(key);
      if (!parsed) return null;
      const book = getBookById(parsed.bookId);
      if (!book) return null;
      return {
        key,
        bookId: book.id,
        bookName: book.name,
        chapter: parsed.chapter,
        note: c.note!.trim(),
        dateRead: c.dateRead,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .slice(0, 3);

  const lastBook = getBookById(lastOpened.bookId);

  const handleShiftStartDate = () => {
    const newStart = calculateShiftedStartDate(
      preferences.plan,
      completion.totalRead,
      chapters
    );
    onUpdateCatchUp('none');
    onChangeStartDate(newStart);
    setShowCatchUpModal(false);
    onNotify(`Start date shifted to ${newStart} — right back on track!`);
  };

  const handleEnableRebalance = () => {
    onUpdateCatchUp('rebalance');
    setShowCatchUpModal(false);
    onNotify('Catch-Up rebalance enabled across remaining days.');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">
      {/* Top greeting header */}
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {activeProfile ? `Good day, ${activeProfile.name}` : 'Daily Bible Reading'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {planMeta.name} · Reading in{' '}
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {preferences.translation}
            </span>
          </p>
        </div>

        {/* Mobile Theme Toggle */}
        <div className="flex md:hidden items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={preferences.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
          >
            {preferences.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Hero Today's Reading Card */}
      <section className="rounded-3xl bg-gradient-to-br from-emerald-500/10 via-white to-sky-500/5 dark:from-emerald-500/15 dark:via-[#1e293b] dark:to-sky-500/10 border border-emerald-500/25 p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                {todayAssignment.label}
              </div>

              {todayAssignment.isRebalanced && (
                <button
                  type="button"
                  onClick={() => onUpdateCatchUp('none')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-semibold hover:bg-sky-500/25"
                >
                  Clear Catch-Up
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-serif font-semibold text-slate-900 dark:text-slate-50 leading-snug">
              {formatReferenceRange(assignedRefs)}
            </h2>

            {yearlyStats.status === 'upcoming' && (
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
                Your plan begins in {yearlyStats.daysUntilStart} day
                {yearlyStats.daysUntilStart === 1 ? '' : 's'}. You can start reading early anytime.
              </p>
            )}

            {(todayAssignment.characterFocus || preferences.plan === 'characters') && (
              <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs">
                {todayAssignment.characterFocus && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/75 dark:bg-[#0f172a]/70 border border-slate-200/80 dark:border-slate-700/70">
                    <Users className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {todayAssignment.characterFocus.character}
                    </span>
                    <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
                      · {todayAssignment.characterFocus.subtitle}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      Arc {todayAssignment.characterFocus.arcIndex}/{todayAssignment.characterFocus.totalArcs} ·{' '}
                      {todayAssignment.characterFocus.arcRead}/{todayAssignment.characterFocus.arcTotal} ch
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowCharacterJourney(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors"
                >
                  <Compass className="w-3.5 h-3.5" />
                  26 Characters
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {assignedRefs.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenChapter(primaryReadTarget.bookId, primaryReadTarget.chapter)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold shadow-sm shadow-emerald-600/20 transition-all active:scale-[0.98]"
              >
                <BookOpen className="w-4 h-4" />
                {allAssignedDone ? 'Review Reading' : 'Read Now'}
              </button>
            )}
            {unreadRefs.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  onMarkMultipleComplete(
                    unreadRefs.map((r) => ({ bookId: r.bookId, chapter: r.chapter }))
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-slate-800/90 hover:bg-white dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors"
              >
                <CheckCheck className="w-4 h-4 text-emerald-500" />
                Mark All
              </button>
            )}
          </div>
        </div>

        {/* Assigned Chapter Checklist */}
        {assignedRefs.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {assignedRefs.map((ref) => {
              const isDone = Boolean(chapters[ref.key]?.completed);
              return (
                <div
                  key={ref.key}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border transition-all ${
                    isDone
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                      : 'bg-white/80 dark:bg-[#0f172a]/70 border-slate-200/90 dark:border-slate-700/70 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleChapter(ref.bookId, ref.chapter)}
                      aria-label={`Mark ${ref.bookName} ${ref.chapter} as ${isDone ? 'unread' : 'complete'}`}
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-all border ${
                        isDone
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'bg-transparent border-slate-300 dark:border-slate-600 hover:border-emerald-500'
                      }`}
                    >
                      {isDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenChapter(ref.bookId, ref.chapter)}
                      className="text-left min-w-0 group"
                    >
                      <div
                        className={`text-sm font-medium truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors ${
                          isDone ? 'line-through opacity-75' : ''
                        }`}
                      >
                        {ref.bookName} {ref.chapter}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {ref.testament === 'OT' ? 'Old Testament' : 'New Testament'}
                      </div>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenChapter(ref.bookId, ref.chapter)}
                    aria-label={`Open ${ref.bookName} ${ref.chapter}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-sm text-slate-600 dark:text-slate-300">
            Every chapter in this plan is marked complete!
          </div>
        )}

        {/* Daily Apostolic Devotional row at the bottom of the day */}
        <div
          className={`mt-2.5 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border transition-all ${
            todayDevotionalDone
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
              : 'bg-amber-500/8 dark:bg-amber-500/10 border-amber-500/30 text-slate-800 dark:text-slate-100 hover:border-amber-500/50'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleToggleTodayDevotional}
              aria-label={`Mark daily devotional as ${todayDevotionalDone ? 'unread' : 'complete'}`}
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-all border ${
                todayDevotionalDone
                  ? 'bg-emerald-500 border-emerald-500 text-white'
                  : 'bg-transparent border-amber-500/50 hover:border-amber-400'
              }`}
            >
              {todayDevotionalDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
            </button>
            <button
              type="button"
              onClick={onOpenDevotional}
              className="text-left min-w-0 group"
            >
              <div
                className={`text-sm font-medium truncate flex items-center gap-1.5 group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors ${
                  todayDevotionalDone ? 'line-through opacity-75' : ''
                }`}
              >
                <Sunrise className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">Daily Devotional · {todayDevotional.title}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Apostolic reflection for today&rsquo;s reading · Tap to read or listen
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenDevotional}
            aria-label="Open Daily Devotional"
            className="p-1.5 rounded-lg text-amber-600/80 dark:text-amber-400/80 hover:text-amber-500 hover:bg-amber-500/10 transition-colors shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Gentle Smart Catch-Up prompt when behind pace */}
        {pace.status === 'behind' && (
          <div className="mt-4 pt-3.5 border-t border-emerald-500/20 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              Falling behind is okay — want to gently adjust your schedule?
            </span>
            <button
              type="button"
              onClick={() => setShowCatchUpModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors"
            >
              <Compass className="w-3.5 h-3.5" />
              Smart Catch-Up
            </button>
          </div>
        )}
      </section>

      {/* Yearly & Overall Stats */}
      <ProgressStats
        yearlyStats={yearlyStats}
        completion={completion}
        streak={streak}
        pace={pace}
        onChangeStartDate={onChangeStartDate}
      />

      {/* Live Cloud Family Progress Board */}
      {familyGroup && cloudUser && (
        <FamilyCard
          variant="dashboard"
          cloudUser={cloudUser}
          familyGroup={familyGroup}
          familyMembers={familyMembers}
          familyPrayers={familyPrayers}
          familyCheers={familyCheers}
          onSendCheer={onSendFamilyCheer}
          onDeleteCheer={onDeleteFamilyCheer}
          onOpenSettings={onOpenSettings}
          onOpenFamilyPrayers={onOpenFamilyPrayers}
          onCopyInvite={onCopyFamilyInvite}
        />
      )}

      {/* Verse of the Day + Reading Consistency Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-5">
        <VerseOfTheDayCard
          translation={preferences.translation}
          apiKeys={preferences.apiKeys}
          onOpenPassage={(b, c, v) => onOpenChapter(b, c, v)}
          onOpenVerseCard={onOpenVerseCard}
        />
        <div className="lg:col-span-2">
          <ReadingHeatmap chapters={chapters} />
        </div>
      </div>

      {/* Apostolic Oneness Bible Studies Quick Access */}
      {onOpenStudies && totalStudiesCount > 0 && (
        <section className="rounded-2xl bg-gradient-to-r from-emerald-500/8 via-white to-sky-500/8 dark:from-emerald-500/12 dark:via-[#1e293b] dark:to-sky-500/12 border border-emerald-500/25 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center ring-1 ring-emerald-500/25 shrink-0">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Apostolic Bible Studies
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {completedStudiesCount} / {totalStudiesCount} lessons
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Oneness of God · Jesus’ Name Baptism · Holy Ghost · New Birth · OT→NT Titles Chart
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenStudies}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shrink-0"
          >
            Open Studies
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Quick Resume + Bookmarks / Starters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
        <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-sky-500" />
              {recentBookmarks.length > 0 ? 'Saved Bookmarks' : 'Quick Start Passages'}
            </h3>
            <button
              type="button"
              onClick={onOpenBooks}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Browse all 66 books
            </button>
          </div>

          {recentBookmarks.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {recentBookmarks.map((bm) => (
                <button
                  key={bm.key}
                  type="button"
                  onClick={() => onOpenChapter(bm.bookId, bm.chapter, bm.verse)}
                  className="text-left p-3 rounded-xl bg-slate-50 dark:bg-[#0f172a]/70 border border-slate-200/80 dark:border-slate-700/70 hover:border-sky-500/40 transition-colors"
                >
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {bm.bookName} {bm.chapter}:{bm.verse}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Tap to read verse
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {STARTER_PASSAGES.map((p) => (
                <button
                  key={`${p.bookId}:${p.chapter}`}
                  type="button"
                  onClick={() => onOpenChapter(p.bookId, p.chapter)}
                  className="text-left p-3 rounded-xl bg-slate-50 dark:bg-[#0f172a]/70 border border-slate-200/80 dark:border-slate-700/70 hover:border-emerald-500/40 transition-colors"
                >
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {p.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {p.subtitle}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {recentNotes.length > 0 ? 'Recent Reflections' : 'Continue Reading'}
            </h3>
            {lastBook && (
              <button
                type="button"
                onClick={() => onOpenChapter(lastBook.id, lastOpened.chapter)}
                className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Open {lastBook.shortName} {lastOpened.chapter}
              </button>
            )}
          </div>

          {recentNotes.length > 0 ? (
            <div className="space-y-2.5">
              {recentNotes.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onOpenChapter(item.bookId, item.chapter)}
                  className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-[#0f172a]/70 border border-slate-200/80 dark:border-slate-700/70 hover:border-emerald-500/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {item.bookName} {item.chapter}
                    </span>
                    {item.dateRead && (
                      <span className="text-[11px] text-slate-400 tabular-nums">{item.dateRead}</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                    {item.note}
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0f172a]/70 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {lastBook?.name ?? 'Genesis'} {lastOpened.chapter}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pick up right where you left off. Listen with Read-Aloud audio or save reflections as you read.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenChapter(lastOpened.bookId, lastOpened.chapter)}
                className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 transition-colors"
                aria-label="Resume reading"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Smart Catch-Up Modal */}
      {showCatchUpModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          onClick={() => setShowCatchUpModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Smart Catch-Up
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Pick whichever rhythm feels encouraging and sustainable for you.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCatchUpModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleShiftStartDate}
                className="w-full text-left p-4 rounded-2xl bg-slate-50 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 hover:border-emerald-500/50 transition-colors"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Shift Start Date Forward
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Keep your gentle ~3 chapters/day pace by adjusting your start date to match today’s progress.
                </p>
              </button>

              <button
                type="button"
                onClick={handleEnableRebalance}
                className="w-full text-left p-4 rounded-2xl bg-slate-50 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 hover:border-sky-500/50 transition-colors"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Rebalance Remaining Days
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Keep your target finish date and spread your remaining unread chapters evenly across the rest of the year.
                </p>
              </button>
            </div>
          </div>
        </div>
      )}
      {showCharacterJourney && (
        <CharacterJourneyModal
          chapters={chapters}
          totalDays={yearlyStats.totalDays}
          activeArcId={todayAssignment.characterFocus?.id ?? null}
          onOpenChapter={onOpenChapter}
          onClose={() => setShowCharacterJourney(false)}
        />
      )}
    </div>
  );
};
