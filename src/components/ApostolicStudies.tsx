import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Eye,
  Flame,
  Heart,
  HelpCircle,
  Languages,
  Lightbulb,
  Link2,
  Loader2,
  MessageSquare,
  Presentation,
  Search,
  Sparkles,
  Table2,
} from 'lucide-react';
import {
  APOSTOLIC_STUDY_SERIES,
  JESUS_TITLES_COMPARISON,
  SCRIPTURE_CHAIN_TOPICS,
  TOTAL_APOSTOLIC_LESSONS,
  loadApostolicStudyProgress,
  saveApostolicStudyProgress,
} from '../data/apostolicStudies';
import { fetchChapter } from '../services/bibleApi';
import type {
  ApostolicStudyAccent,
  ApostolicStudyProgress,
  AppPreferences,
  BibleVerse,
  StudyVerseRef,
} from '../types/bible';

type StudiesSubView = 'series' | 'chart' | 'chain';

interface ApostolicStudiesProps {
  preferences: AppPreferences;
  activeProfileId: string;
  studyProgress?: ApostolicStudyProgress;
  onUpdateStudyProgress?: (next: ApostolicStudyProgress) => void;
  onOpenPassage: (bookId: string, chapter: number, verse?: number) => void;
  onLookupStrongs: (code: string) => void;
  onProgressChange?: (completedCount: number) => void;
  onNotify: (msg: string) => void;
}

const ACCENT_STYLES: Record<
  ApostolicStudyAccent,
  { badge: string; bar: string; iconBg: string; border: string }
> = {
  emerald: {
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    bar: 'bg-emerald-500',
    iconBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    border: 'hover:border-emerald-500/40',
  },
  sky: {
    badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    bar: 'bg-sky-500',
    iconBg: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
    border: 'hover:border-sky-500/40',
  },
  amber: {
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    bar: 'bg-amber-500',
    iconBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    border: 'hover:border-amber-500/40',
  },
  rose: {
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    bar: 'bg-rose-500',
    iconBg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
    border: 'hover:border-rose-500/40',
  },
  indigo: {
    badge: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    bar: 'bg-indigo-500',
    iconBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
    border: 'hover:border-indigo-500/40',
  },
};

function renderVerseText(v: BibleVerse, redLettersOn: boolean) {
  if (redLettersOn && v.segments && v.segments.length > 0) {
    return v.segments.map((seg, i) =>
      seg.wordsOfJesus ? (
        <span key={i} className="text-red-700 dark:text-rose-400">
          {seg.text}
        </span>
      ) : (
        <React.Fragment key={i}>{seg.text}</React.Fragment>
      )
    );
  }
  return v.text;
}

interface VersePreviewPillProps {
  verseRef: StudyVerseRef;
  preferences: AppPreferences;
  teachingMode?: boolean;
  defaultOpen?: boolean;
  forceExpandState?: { open: boolean; nonce: number } | null;
  onOpenPassage: (bookId: string, chapter: number, verse?: number) => void;
}

const VersePreviewPill: React.FC<VersePreviewPillProps> = ({
  verseRef,
  preferences,
  teachingMode = false,
  defaultOpen = false,
  forceExpandState = null,
  onOpenPassage,
}) => {
  const [expanded, setExpanded] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);
  const [verses, setVerses] = useState<BibleVerse[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!forceExpandState) return;
    setExpanded(forceExpandState.open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceExpandState?.nonce]);

  const redLettersOn = preferences.redLettersEnabled !== false;

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchChapter(preferences.translation, verseRef.bookId, verseRef.chapter, preferences.apiKeys)
      .then((content) => {
        if (!active) return;
        const end = verseRef.endVerse ?? verseRef.verse;
        const sliced = content.verses.filter((v) => v.verse >= verseRef.verse && v.verse <= end);
        if (sliced.length === 0) {
          setError('Open in Reader to view this passage.');
          setVerses(null);
        } else {
          setVerses(sliced);
        }
      })
      .catch(() => {
        if (active) setError('Unable to load verse right now. Tap Open in Reader.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [expanded, preferences.translation, preferences.apiKeys, verseRef.bookId, verseRef.chapter, verseRef.verse, verseRef.endVerse]);

  return (
    <div className="rounded-xl bg-slate-50 dark:bg-[#0f172a]/80 border border-slate-200/80 dark:border-slate-700/70 overflow-hidden">
      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="flex items-center gap-2 text-left min-w-0 flex-1 group"
        >
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold shrink-0">
            {verseRef.label}
          </span>
          <span
            className={`${teachingMode ? 'text-sm' : 'text-xs'} text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-slate-100 truncate`}
          >
            {verseRef.takeaway}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500/40"
          >
            <Eye className="w-3 h-3" />
            {expanded ? 'Hide' : 'Read'}
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => onOpenPassage(verseRef.bookId, verseRef.chapter, verseRef.verse)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
          >
            <BookOpen className="w-3 h-3" />
            Reader
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-4 py-3 border-t border-slate-200/70 dark:border-slate-700/60 bg-white/70 dark:bg-[#0b0f19]/60">
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
              Loading {verseRef.label} ({preferences.translation})…
            </div>
          ) : error ? (
            <div className="text-xs text-slate-500 dark:text-slate-400">{error}</div>
          ) : verses ? (
            <div className="space-y-1.5">
              <p
                className={`font-serif text-slate-800 dark:text-slate-100 leading-relaxed ${
                  teachingMode ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'
                }`}
              >
                {verses.map((v) => (
                  <span key={v.verse} className="mr-1.5">
                    <sup className="font-sans text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mr-1">
                      {v.verse}
                    </sup>
                    {renderVerseText(v, redLettersOn)}
                  </span>
                ))}
              </p>
              <div className="text-[11px] text-slate-400 font-sans">
                {verseRef.label} · {preferences.translation}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

export const ApostolicStudies: React.FC<ApostolicStudiesProps> = ({
  preferences,
  activeProfileId,
  studyProgress,
  onUpdateStudyProgress,
  onOpenPassage,
  onLookupStrongs,
  onProgressChange,
  onNotify,
}) => {
  const [subView, setSubView] = useState<StudiesSubView>('series');
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [teachingMode, setTeachingMode] = useState(false);
  const [expandAllVerses, setExpandAllVerses] = useState<{ open: boolean; nonce: number } | null>(
    null
  );

  useEffect(() => {
    setExpandAllVerses(null);
  }, [selectedLessonId]);

  // Scripture Chain filters
  const [chainTopicId, setChainTopicId] = useState<string>('all');
  const [chainQuery, setChainQuery] = useState('');

  // Per-profile lesson progress & notes (synced through AppState when provided)
  const [localProgress, setLocalProgress] = useState<ApostolicStudyProgress>(() =>
    loadApostolicStudyProgress(activeProfileId)
  );
  const progress = studyProgress ?? localProgress;

  useEffect(() => {
    if (studyProgress) return;
    const loaded = loadApostolicStudyProgress(activeProfileId);
    setLocalProgress(loaded);
    onProgressChange?.(Object.keys(loaded.completedLessons).length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfileId, studyProgress]);

  const updateProgress = (updater: (prev: ApostolicStudyProgress) => ApostolicStudyProgress) => {
    const next = updater(progress);
    saveApostolicStudyProgress(activeProfileId, next);
    if (onUpdateStudyProgress) {
      onUpdateStudyProgress(next);
    } else {
      setLocalProgress(next);
    }
    onProgressChange?.(Object.keys(next.completedLessons).length);
  };

  const totalCompleted = Object.keys(progress.completedLessons).length;
  const overallPercent =
    TOTAL_APOSTOLIC_LESSONS > 0 ? (totalCompleted / TOTAL_APOSTOLIC_LESSONS) * 100 : 0;

  const selectedSeries = useMemo(
    () => APOSTOLIC_STUDY_SERIES.find((s) => s.id === selectedSeriesId) ?? null,
    [selectedSeriesId]
  );

  const selectedLessonIdx = useMemo(() => {
    if (!selectedSeries || !selectedLessonId) return -1;
    return selectedSeries.lessons.findIndex((l) => l.id === selectedLessonId);
  }, [selectedSeries, selectedLessonId]);

  const selectedLesson =
    selectedSeries && selectedLessonIdx >= 0 ? selectedSeries.lessons[selectedLessonIdx] : null;

  const toggleLessonComplete = (lessonId: string) => {
    const wasDone = Boolean(progress.completedLessons[lessonId]);
    updateProgress((prev) => {
      const nextDone = { ...prev.completedLessons };
      if (wasDone) delete nextDone[lessonId];
      else nextDone[lessonId] = new Date().toISOString().slice(0, 10);
      return { ...prev, completedLessons: nextDone };
    });
    onNotify(wasDone ? 'Lesson marked incomplete' : 'Lesson completed!');
  };

  const filteredChainTopics = useMemo(() => {
    const q = chainQuery.trim().toLowerCase();
    return SCRIPTURE_CHAIN_TOPICS.filter((t) => chainTopicId === 'all' || t.id === chainTopicId)
      .map((topic) => {
        if (!q) return topic;
        const topicMatch =
          topic.title.toLowerCase().includes(q) || topic.description.toLowerCase().includes(q);
        if (topicMatch) return topic;
        return {
          ...topic,
          refs: topic.refs.filter(
            (r) =>
              r.label.toLowerCase().includes(q) || r.takeaway.toLowerCase().includes(q)
          ),
        };
      })
      .filter((t) => t.refs.length > 0);
  }, [chainTopicId, chainQuery]);

  // =========================================================================
  // LESSON READER VIEW
  // =========================================================================
  if (subView === 'series' && selectedSeries && selectedLesson) {
    const acc = ACCENT_STYLES[selectedSeries.accent];
    const isDone = Boolean(progress.completedLessons[selectedLesson.id]);
    const prevLesson =
      selectedLessonIdx > 0 ? selectedSeries.lessons[selectedLessonIdx - 1] : null;
    const nextLesson =
      selectedLessonIdx < selectedSeries.lessons.length - 1
        ? selectedSeries.lessons[selectedLessonIdx + 1]
        : null;

    return (
      <div className="space-y-5">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedLessonId(null)}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {selectedSeries.shortTitle}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setExpandAllVerses((prev) => ({
                  open: !prev?.open,
                  nonce: Date.now(),
                }))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500/40 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              {expandAllVerses?.open ? 'Collapse Verses' : 'Expand All Verses'}
            </button>

            <button
              type="button"
              onClick={() => setTeachingMode((m) => !m)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                teachingMode
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                  : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Presentation className="w-3.5 h-3.5" />
              {teachingMode ? 'Teaching Mode: On' : 'Teaching Mode'}
            </button>

            <button
              type="button"
              onClick={() => toggleLessonComplete(selectedLesson.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                isDone
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/35'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              {isDone ? 'Completed' : 'Mark Complete'}
            </button>
          </div>
        </div>

        {/* Lesson Header & Key Verse */}
        <article className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-7 space-y-5 shadow-sm">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${acc.badge}`}>
                Lesson {selectedLesson.number} of {selectedSeries.lessons.length}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {selectedSeries.title}
              </span>
            </div>
            <h2
              className={`font-serif font-bold text-slate-900 dark:text-slate-50 leading-tight ${
                teachingMode ? 'text-2xl sm:text-4xl' : 'text-xl sm:text-2xl'
              }`}
            >
              {selectedLesson.title}
            </h2>
            <p className={`${teachingMode ? 'text-base' : 'text-sm'} text-slate-500 dark:text-slate-400`}>
              {selectedLesson.subtitle}
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Anchor Scripture
            </div>
            <VersePreviewPill
              verseRef={selectedLesson.keyVerse}
              preferences={preferences}
              teachingMode={teachingMode}
              defaultOpen
              onOpenPassage={onOpenPassage}
            />
          </div>

          <div className="space-y-3">
            {selectedLesson.overview
              .split(/\n\n+/)
              .map((p) => p.trim())
              .filter(Boolean)
              .map((paragraph, pIdx) => (
                <p
                  key={pIdx}
                  className={`text-slate-700 dark:text-slate-200 leading-relaxed ${
                    teachingMode ? 'text-base sm:text-lg' : 'text-sm sm:text-[15px]'
                  }`}
                >
                  {paragraph}
                </p>
              ))}
          </div>

          {/* Teaching Points */}
          <div className="space-y-6 pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
            {selectedLesson.points.map((pt, idx) => (
              <div key={idx} className="space-y-3">
                <h3
                  className={`font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 ${
                    teachingMode ? 'text-lg sm:text-xl' : 'text-base'
                  }`}
                >
                  <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  {pt.heading}
                </h3>
                <div className="space-y-2.5">
                  {pt.explanation
                    .split(/\n\n+/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((paragraph, pIdx) => (
                      <p
                        key={pIdx}
                        className={`text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line ${
                          teachingMode ? 'text-base sm:text-lg' : 'text-sm sm:text-[15px]'
                        }`}
                      >
                        {paragraph}
                      </p>
                    ))}
                </div>
                {pt.keyInsight && (
                  <div className="p-3.5 rounded-xl bg-amber-500/8 border-l-4 border-amber-500/80 border-y border-r border-amber-500/20 flex items-start gap-2.5">
                    <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        Key Insight
                      </div>
                      <p
                        className={`${
                          teachingMode ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                        } text-slate-700 dark:text-slate-200 leading-relaxed`}
                      >
                        {pt.keyInsight}
                      </p>
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  {pt.verses.map((vr, vIdx) => (
                    <VersePreviewPill
                      key={vIdx}
                      verseRef={vr}
                      preferences={preferences}
                      teachingMode={teachingMode}
                      forceExpandState={expandAllVerses}
                      onOpenPassage={onOpenPassage}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Common Question & Biblical Answer */}
          {selectedLesson.commonQuestion && (
            <div className="p-4 sm:p-5 rounded-2xl bg-indigo-500/8 border border-indigo-500/25 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4" />
                Common Question
              </div>
              <h4
                className={`font-semibold text-slate-900 dark:text-slate-100 ${
                  teachingMode ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
                }`}
              >
                “{selectedLesson.commonQuestion.question}”
              </h4>
              <p
                className={`text-slate-700 dark:text-slate-200 leading-relaxed ${
                  teachingMode ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                }`}
              >
                {selectedLesson.commonQuestion.answer}
              </p>
            </div>
          )}

          {/* Life Application */}
          {selectedLesson.lifeApplication && (
            <div className="p-4 sm:p-5 rounded-2xl bg-sky-500/8 border border-sky-500/25 space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                <Compass className="w-4 h-4" />
                Living It Out This Week
              </div>
              <p
                className={`text-slate-700 dark:text-slate-200 leading-relaxed ${
                  teachingMode ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                }`}
              >
                {selectedLesson.lifeApplication}
              </p>
            </div>
          )}

          {/* Strong's Original-Language Word Study Chips */}
          {selectedLesson.strongsWords.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t border-slate-200/70 dark:border-slate-700/60">
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <Languages className="w-3.5 h-3.5" />
                Key Hebrew &amp; Greek Words (Tap for Lexicon)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selectedLesson.strongsWords.map((sw) => {
                  const isHeb = sw.code.startsWith('H');
                  return (
                    <button
                      key={sw.code}
                      type="button"
                      onClick={() => onLookupStrongs(sw.code)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        isHeb
                          ? 'bg-amber-500/8 border-amber-500/30 hover:bg-amber-500/15'
                          : 'bg-sky-500/8 border-sky-500/30 hover:bg-sky-500/15'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold ${
                            isHeb
                              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                              : 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {sw.code}
                        </span>
                        <span className="text-sm font-semibold italic text-slate-900 dark:text-slate-100">
                          {sw.word}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                        {sw.note}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Discussion Questions & Prayer Focus */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200/70 dark:border-slate-700/60">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0f172a]/70 border border-slate-200/80 dark:border-slate-700/60 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                Reflection &amp; Discussion
              </div>
              <ul className="space-y-1.5 list-disc list-inside text-slate-700 dark:text-slate-200">
                {selectedLesson.reflectionQuestions.map((q, i) => (
                  <li key={i} className={`${teachingMode ? 'text-sm sm:text-base' : 'text-xs'} leading-relaxed`}>
                    {q}
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-emerald-500/8 border border-emerald-500/25 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5" />
                Prayer Focus
              </div>
              <p className={`${teachingMode ? 'text-sm sm:text-base' : 'text-xs'} text-slate-700 dark:text-slate-200 leading-relaxed`}>
                {selectedLesson.prayerFocus}
              </p>
            </div>
          </div>

          {/* Personal Teaching Notes (hidden in Teaching Mode) */}
          {!teachingMode && (
            <div className="space-y-2 pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
              <label
                htmlFor="lesson-notes"
                className="text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Personal Study / Teaching Notes (saved privately on this device)
              </label>
              <textarea
                id="lesson-notes"
                rows={3}
                value={progress.notes[selectedLesson.id] ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  updateProgress((prev) => ({
                    ...prev,
                    notes: { ...prev.notes, [selectedLesson.id]: val },
                  }));
                }}
                placeholder="Write illustrations, questions from your study group, or personal takeaways…"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
          )}

          {/* Previous / Next Lesson Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
            {prevLesson ? (
              <button
                type="button"
                onClick={() => setSelectedLessonId(prevLesson.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Lesson {prevLesson.number}
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={() => {
                if (!isDone) toggleLessonComplete(selectedLesson.id);
                if (nextLesson) setSelectedLessonId(nextLesson.id);
                else setSelectedLessonId(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              {nextLesson ? (
                <>
                  {isDone ? `Next: Lesson ${nextLesson.number}` : `Complete & Next`}
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  {isDone ? 'Back to Series' : 'Complete Series'}
                </>
              )}
            </button>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-view switcher + overall progress */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/70">
          {[
            { id: 'series' as const, label: `Bible Studies (${APOSTOLIC_STUDY_SERIES.length})`, icon: BookOpenCheck },
            { id: 'chart' as const, label: 'OT → NT Jesus Chart', icon: Table2 },
            { id: 'chain' as const, label: 'Scripture Chain', icon: Link2 },
          ].map(({ id, label, icon: Icon }) => {
            const active = subView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSubView(id);
                  if (id !== 'series') {
                    setSelectedLessonId(null);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-white dark:bg-emerald-600 text-emerald-700 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums font-medium">
            {totalCompleted} / {TOTAL_APOSTOLIC_LESSONS} lessons done
          </span>
          <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${Math.min(100, overallPercent)}%` }}
            />
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SUB-VIEW 1: SERIES GRID OR SELECTED SERIES LESSONS                 */}
      {/* ================================================================= */}
      {subView === 'series' && !selectedSeries && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {APOSTOLIC_STUDY_SERIES.map((series) => {
            const acc = ACCENT_STYLES[series.accent];
            const doneCount = series.lessons.filter((l) =>
              Boolean(progress.completedLessons[l.id])
            ).length;
            const pct = (doneCount / series.lessons.length) * 100;
            return (
              <button
                key={series.id}
                type="button"
                onClick={() => setSelectedSeriesId(series.id)}
                className={`text-left rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 ${acc.border} p-5 space-y-3 shadow-sm transition-all flex flex-col justify-between group`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${acc.badge}`}>
                      {series.badge}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <Clock className="w-3 h-3" />
                      ~{series.estimatedMinutes} min
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                    {series.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {series.description}
                  </p>
                </div>

                <div className="space-y-2 pt-2">
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${acc.bar}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {doneCount} / {series.lessons.length} lessons completed
                    </span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      {doneCount > 0 && doneCount < series.lessons.length ? 'Continue' : 'Start'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {subView === 'series' && selectedSeries && !selectedLesson && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelectedSeriesId(null)}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400"
          >
            <ArrowLeft className="w-4 h-4" />
            All Study Series
          </button>

          <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 space-y-2">
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${ACCENT_STYLES[selectedSeries.accent].badge}`}>
              {selectedSeries.badge}
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              {selectedSeries.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {selectedSeries.description}
            </p>
          </div>

          <div className="space-y-2.5">
            {selectedSeries.lessons.map((lesson) => {
              const isDone = Boolean(progress.completedLessons[lesson.id]);
              return (
                <div
                  key={lesson.id}
                  className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 transition-all ${
                    isDone
                      ? 'bg-emerald-500/8 border-emerald-500/30'
                      : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700/70 hover:border-emerald-500/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedLessonId(lesson.id)}
                    className="flex items-start gap-3 text-left flex-1 min-w-[200px]"
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        isDone
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isDone ? <Check className="w-4 h-4 stroke-[2.5]" /> : lesson.number}
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                        {lesson.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {lesson.subtitle} · Anchor: {lesson.keyVerse.label}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleLessonComplete(lesson.id)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      {isDone ? 'Unmark' : 'Check Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedLessonId(lesson.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
                    >
                      Open
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW 2: OT -> NT TITLES OF JESUS CHART                         */}
      {/* ================================================================= */}
      {subView === 'chart' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-gradient-to-br from-emerald-500/10 via-white to-sky-500/5 dark:from-emerald-500/12 dark:via-[#1e293b] dark:to-sky-500/10 border border-emerald-500/25 p-5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              Side-by-Side Comparison
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              Old Testament Titles of God Fulfilled in Jesus
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              Tap <strong>Read</strong> to expand any verse right here in {preferences.translation}, or <strong>Reader</strong> to open the full chapter.
            </p>
          </div>

          <div className="space-y-3">
            {JESUS_TITLES_COMPARISON.map((row) => (
              <div
                key={row.title}
                className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-4 sm:p-5 space-y-3 shadow-sm"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Flame className="w-4 h-4 text-amber-500" />
                    {row.title}
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {row.summary}
                  </span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Old Testament (YHWH)
                    </div>
                    <VersePreviewPill
                      verseRef={row.otRef}
                      preferences={preferences}
                      onOpenPassage={onOpenPassage}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      New Testament (Jesus Christ)
                    </div>
                    <VersePreviewPill
                      verseRef={row.ntRef}
                      preferences={preferences}
                      onOpenPassage={onOpenPassage}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW 3: QUICK SCRIPTURE CHAIN REFERENCE                        */}
      {/* ================================================================= */}
      {subView === 'chain' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={chainQuery}
              onChange={(e) => setChainQuery(e.target.value)}
              placeholder='Search topics or verses (e.g., "tongues", "Acts 2:38", "Shema")…'
              className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setChainTopicId('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                chainTopicId === 'all'
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              All Topics
            </button>
            {SCRIPTURE_CHAIN_TOPICS.map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => setChainTopicId(topic.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  chainTopicId === topic.id
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {topic.title}
              </button>
            ))}
          </div>

          {filteredChainTopics.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No Scripture chain entries match "{chainQuery}".
            </div>
          ) : (
            <div className="space-y-4">
              {filteredChainTopics.map((topic) => (
                <section
                  key={topic.id}
                  className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-4 sm:p-5 space-y-3 shadow-sm"
                >
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {topic.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {topic.description}
                    </p>
                  </div>
                  <div className="space-y-2">
                    {topic.refs.map((vr, i) => (
                      <VersePreviewPill
                        key={i}
                        verseRef={vr}
                        preferences={preferences}
                        onOpenPassage={onOpenPassage}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
