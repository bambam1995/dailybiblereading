import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Heart,
  Link2,
  Loader2,
  Pause,
  Play,
  Sparkles,
  Square,
  Sunrise,
  Volume2,
} from 'lucide-react';
import {
  buildDailyDevotional,
  loadDevotionalProgress,
  saveDevotionalProgress,
  type DevotionalProgress,
} from '../data/apostolicDevotionals';
import {
  addNativePlaybackListeners,
  clearWebMediaSession,
  EDGE_VOICES,
  getNativePlaybackState,
  getSavedEdgeVoice,
  isNativePlaybackServiceAvailable,
  pauseNativePlayback,
  pickBestBrowserVoice,
  prefetchEdgeAudio,
  resumeNativePlayback,
  startNativePlayback,
  stopNativePlayback,
  synthesizeEdgeAudioUrl,
  updateWebMediaSession,
} from '../services/edgeTts';
import type { CatchUpConfig, ChapterProgress, PrayerItem, ReadingPlanId } from '../types/bible';
import type { YearlyStats } from '../utils/dateStats';
import { getReadingForDay, getReadingForSpecificDay } from '../utils/readingPlans';

interface DailyDevotionalCardProps {
  variant: 'dashboard' | 'full';
  plan: ReadingPlanId;
  yearlyStats: YearlyStats;
  chapters: Record<string, ChapterProgress>;
  lastOpened: { bookId: string; chapter: number };
  catchUp?: CatchUpConfig;
  activeProfileId: string;
  devotionalProgress?: DevotionalProgress;
  onUpdateDevotionalProgress?: (next: DevotionalProgress) => void;
  onOpenPassage: (bookId: string, chapter: number, verse?: number) => void;
  onAddPrayer: (prayer: Omit<PrayerItem, 'id' | 'createdAt' | 'status'>) => void;
  onOpenFullDevotional?: () => void;
  onNotify: (msg: string) => void;
}

export const DailyDevotionalCard: React.FC<DailyDevotionalCardProps> = ({
  variant,
  plan,
  yearlyStats,
  chapters,
  lastOpened,
  catchUp,
  activeProfileId,
  devotionalProgress,
  onUpdateDevotionalProgress,
  onOpenPassage,
  onAddPrayer,
  onOpenFullDevotional,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState(variant === 'full');
  const [dayOffset, setDayOffset] = useState(0);
  const [localProgress, setLocalProgress] = useState<DevotionalProgress>(() =>
    loadDevotionalProgress(activeProfileId)
  );
  const progress = devotionalProgress ?? localProgress;

  // Audio playback state
  const [audioStatus, setAudioStatus] = useState<'idle' | 'loading' | 'playing' | 'paused'>('idle');
  const [chunkIndex, setChunkIndex] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const playRunIdRef = useRef(0);
  const usingBrowserTtsRef = useRef(false);

  useEffect(() => {
    if (devotionalProgress) return;
    setLocalProgress(loadDevotionalProgress(activeProfileId));
  }, [activeProfileId, devotionalProgress]);

  const planMaxDays =
    plan === 'nt90'
      ? 90
      : plan === 'psalms_proverbs'
        ? 31
        : Math.max(1, yearlyStats.totalDays);

  const baseDay =
    yearlyStats.status === 'upcoming'
      ? 1
      : Math.max(1, Math.min(planMaxDays, yearlyStats.dayNumber));

  const targetDay = Math.max(1, Math.min(planMaxDays, baseDay + dayOffset));

  const assignment = useMemo(() => {
    if (dayOffset === 0) {
      return getReadingForDay(plan, yearlyStats, chapters, lastOpened, catchUp);
    }
    return getReadingForSpecificDay(
      plan,
      targetDay,
      yearlyStats.totalDays,
      chapters,
      lastOpened,
      catchUp,
      yearlyStats.today
    );
  }, [plan, yearlyStats, chapters, lastOpened, catchUp, dayOffset, targetDay]);

  const devotional = useMemo(
    () => buildDailyDevotional(plan, assignment, yearlyStats.totalDays),
    [plan, assignment, yearlyStats.totalDays]
  );

  const useNativeAndroidService = isNativePlaybackServiceAvailable();
  const devQueueId = `devotional:${devotional.key}`;
  const devQueueIdRef = useRef(devQueueId);
  const nativeDevActiveRef = useRef(false);
  devQueueIdRef.current = devQueueId;

  const isRead = Boolean(progress.readKeys[devotional.key]);
  const readCount = Object.keys(progress.readKeys).length;
  const currentNote = progress.notes[devotional.key] ?? '';

  const stopAudio = (stopNative = true) => {
    playRunIdRef.current += 1;
    usingBrowserTtsRef.current = false;
    clearWebMediaSession();
    if (useNativeAndroidService && stopNative && nativeDevActiveRef.current) {
      nativeDevActiveRef.current = false;
      stopNativePlayback();
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      audioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setAudioStatus('idle');
    setChunkIndex(0);
    setAudioError(null);
  };

  // Subscribe to native Android Foreground Service for devotional playback
  useEffect(() => {
    if (!useNativeAndroidService) return;
    let active = true;
    let removeListeners: (() => void) | null = null;

    addNativePlaybackListeners({
      onState: (s) => {
        if (!active) return;
        if (s.queueId === devQueueIdRef.current) {
          nativeDevActiveRef.current = s.status !== 'idle';
          setChunkIndex(Math.max(0, s.index));
          if (s.status === 'loading') {
            setAudioStatus('loading');
            setAudioError(null);
          } else if (s.status === 'playing') {
            setAudioStatus('playing');
            setAudioError(null);
          } else if (s.status === 'paused') {
            setAudioStatus('paused');
            setAudioError(null);
          } else if (s.status === 'error') {
            setAudioStatus('idle');
            setAudioError(s.error || 'Audio playback paused. Tap Listen to resume.');
          } else {
            setAudioStatus('idle');
            setAudioError(null);
          }
        } else if (nativeDevActiveRef.current) {
          nativeDevActiveRef.current = false;
          setAudioStatus('idle');
        }
      },
      onCompleted: (doneId) => {
        if (!active || doneId !== devQueueIdRef.current) return;
        nativeDevActiveRef.current = false;
        setAudioStatus('idle');
        setChunkIndex(0);
      },
    }).then((fn) => {
      if (active) removeListeners = fn;
      else fn();
    });

    getNativePlaybackState().then((s) => {
      if (!active || !s) return;
      if (s.queueId === devQueueIdRef.current && s.status !== 'idle') {
        nativeDevActiveRef.current = true;
        setChunkIndex(Math.max(0, s.index));
        setAudioStatus(s.status === 'error' ? 'idle' : s.status);
      }
    });

    return () => {
      active = false;
      if (removeListeners) removeListeners();
    };
  }, [useNativeAndroidService]);

  // Tear down audio when switching day/plan (keep Android background audio alive on unmount)
  const prevDevKeyRef = useRef(devotional.key);
  useEffect(() => {
    if (prevDevKeyRef.current !== devotional.key) {
      prevDevKeyRef.current = devotional.key;
      stopAudio(true);
    }
    return () => {
      if (!useNativeAndroidService) {
        stopAudio(false);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devotional.key]);

  const speakChunkWithBrowser = (runId: number, idx: number, chunks: string[]) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (playRunIdRef.current === runId) {
        setAudioStatus('idle');
        setAudioError(
          typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'Offline — reconnect to the internet for Edge voices.'
            : 'Voice server hiccup. Tap Listen to retry.'
        );
      }
      return;
    }
    usingBrowserTtsRef.current = true;
    const utter = new SpeechSynthesisUtterance(chunks[idx]);
    const voice = pickBestBrowserVoice();
    if (voice) utter.voice = voice;
    utter.rate = 0.96;
    utter.onstart = () => {
      if (playRunIdRef.current === runId) setAudioStatus('playing');
    };
    utter.onend = () => {
      if (playRunIdRef.current !== runId) return;
      if (idx + 1 < chunks.length) {
        setChunkIndex(idx + 1);
        speakChunkWithBrowser(runId, idx + 1, chunks);
      } else {
        setAudioStatus('idle');
        setChunkIndex(0);
        clearWebMediaSession();
      }
    };
    utter.onerror = () => {
      if (playRunIdRef.current === runId) {
        setAudioStatus('idle');
        setAudioError('Audio playback stopped.');
      }
    };
    window.speechSynthesis.speak(utter);
  };

  const playFromChunk = async (idx: number) => {
    const chunks = devotional.speechChunks;
    if (idx >= chunks.length) {
      stopAudio(true);
      return;
    }

    const chosenVoice = getSavedEdgeVoice();
    const voiceMeta = EDGE_VOICES.find((v) => v.id === chosenVoice) ?? EDGE_VOICES[0];

    if (useNativeAndroidService) {
      setAudioError(null);
      setChunkIndex(idx);
      setAudioStatus('loading');
      nativeDevActiveRef.current = true;
      try {
        await startNativePlayback({
          queueId: devQueueIdRef.current,
          title: devotional.title,
          subtitle: `Apostolic Devotional · ${voiceMeta.label}`,
          voice: chosenVoice,
          speed: 0.98,
          startIndex: idx,
          items: chunks.map((text, i) => ({ text, verse: i + 1 })),
        });
      } catch {
        nativeDevActiveRef.current = false;
        setAudioStatus('idle');
        setAudioError('Unable to start background devotional audio.');
      }
      return;
    }

    const runId = ++playRunIdRef.current;
    setAudioError(null);
    setChunkIndex(idx);
    setAudioStatus('loading');

    updateWebMediaSession({
      title: devotional.title,
      artist: `Apostolic Devotional · ${voiceMeta.label}`,
      playbackState: 'playing',
      onPlay: () => {
        if (audioElRef.current) {
          audioElRef.current.play().catch(() => {});
          setAudioStatus('playing');
        }
      },
      onPause: () => {
        audioElRef.current?.pause();
        setAudioStatus('paused');
      },
      onStop: () => stopAudio(true),
    });

    let url: string | null = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      if (playRunIdRef.current !== runId) return;
      try {
        url = await synthesizeEdgeAudioUrl(chunks[idx], chosenVoice);
        break;
      } catch {
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 800));
        }
      }
    }

    if (playRunIdRef.current !== runId) return;
    if (!url) {
      speakChunkWithBrowser(runId, idx, chunks);
      return;
    }

    try {
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      const el = new Audio(url);
      audioElRef.current = el;
      usingBrowserTtsRef.current = false;

      el.onended = () => {
        if (playRunIdRef.current !== runId) return;
        if (idx + 1 < chunks.length) {
          playFromChunk(idx + 1);
        } else {
          setAudioStatus('idle');
          setChunkIndex(0);
          clearWebMediaSession();
        }
      };
      el.onerror = () => {
        if (playRunIdRef.current !== runId) return;
        speakChunkWithBrowser(runId, idx, chunks);
      };

      await el.play();
      if (playRunIdRef.current === runId) {
        setAudioStatus('playing');
        // Best-effort prefetch of the next chunk ONLY after current starts playing
        if (idx + 1 < chunks.length) {
          prefetchEdgeAudio(chunks[idx + 1], chosenVoice);
        }
      }
    } catch {
      if (playRunIdRef.current !== runId) return;
      speakChunkWithBrowser(runId, idx, chunks);
    }
  };

  const handleTogglePlay = () => {
    if (useNativeAndroidService) {
      if (audioStatus === 'playing' || audioStatus === 'loading') {
        pauseNativePlayback();
        setAudioStatus('paused');
        return;
      }
      if (audioStatus === 'paused' && nativeDevActiveRef.current) {
        resumeNativePlayback();
        setAudioStatus('playing');
        return;
      }
      playFromChunk(0);
      return;
    }

    if (audioStatus === 'playing') {
      if (usingBrowserTtsRef.current && 'speechSynthesis' in window) {
        window.speechSynthesis.pause();
      } else {
        audioElRef.current?.pause();
      }
      setAudioStatus('paused');
      return;
    }
    if (audioStatus === 'paused') {
      if (usingBrowserTtsRef.current && 'speechSynthesis' in window) {
        window.speechSynthesis.resume();
        setAudioStatus('playing');
      } else if (audioElRef.current) {
        audioElRef.current.play().catch(() => {});
        setAudioStatus('playing');
      }
      return;
    }
    playFromChunk(0);
  };

  const handleToggleRead = () => {
    const nextRead = { ...progress.readKeys };
    if (nextRead[devotional.key]) {
      delete nextRead[devotional.key];
    } else {
      nextRead[devotional.key] = new Date().toISOString();
    }
    const next: DevotionalProgress = { ...progress, readKeys: nextRead };
    saveDevotionalProgress(activeProfileId, next);
    if (onUpdateDevotionalProgress) {
      onUpdateDevotionalProgress(next);
    } else {
      setLocalProgress(next);
    }
    onNotify(isRead ? 'Devotional unmarked' : 'Daily devotional marked complete!');
  };

  const handleNoteChange = (value: string) => {
    const nextNotes = { ...progress.notes };
    if (value.trim()) nextNotes[devotional.key] = value;
    else delete nextNotes[devotional.key];
    const next: DevotionalProgress = { ...progress, notes: nextNotes };
    saveDevotionalProgress(activeProfileId, next);
    if (onUpdateDevotionalProgress) {
      onUpdateDevotionalProgress(next);
    } else {
      setLocalProgress(next);
    }
  };

  const handleSavePrayer = () => {
    onAddPrayer({
      title: `Devotional Prayer: ${devotional.title}`,
      body: devotional.prayer,
      reference: {
        bookId: devotional.anchorRef.bookId,
        chapter: devotional.anchorRef.chapter,
        verse: devotional.anchorRef.verse,
      },
    });
    onNotify('Saved devotional prayer to Prayer Journal');
  };

  const canGoPrev = plan !== 'custom' && targetDay > 1;
  const canGoNext = plan !== 'custom' && targetDay < planMaxDays;

  return (
    <section
      className={`rounded-3xl bg-gradient-to-br from-amber-500/8 via-white to-indigo-500/6 dark:from-amber-500/10 dark:via-[#1e293b] dark:to-indigo-500/10 border border-amber-500/25 shadow-sm overflow-hidden ${
        variant === 'full' ? 'p-5 sm:p-7 space-y-5' : 'p-5 sm:p-6 space-y-4'
      }`}
    >
      {/* Top Badge & Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
              <Sunrise className="w-3.5 h-3.5" />
              Apostolic Devotional
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {dayOffset === 0 ? 'Today' : `Day ${targetDay}`} · {devotional.readingSummary}
            </span>
            {isRead && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                <Check className="w-3 h-3 stroke-[3]" />
                Read
              </span>
            )}
            {variant === 'full' && readCount > 0 && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                ({readCount} completed)
              </span>
            )}
          </div>

          <h2
            className={`font-serif font-semibold text-slate-900 dark:text-slate-50 leading-snug ${
              variant === 'full' ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'
            }`}
          >
            {devotional.title}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {devotional.planLensIntro}
          </p>
        </div>

        {/* Audio & Day Nav */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleTogglePlay}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              audioStatus === 'playing' || audioStatus === 'loading'
                ? 'bg-sky-500/20 border-sky-500/40 text-sky-700 dark:text-sky-300'
                : 'bg-white/80 dark:bg-[#0f172a]/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-500/40'
            }`}
          >
            {audioStatus === 'loading' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : audioStatus === 'playing' ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {audioStatus === 'loading'
              ? 'Loading…'
              : audioStatus === 'playing'
                ? 'Pause'
                : audioStatus === 'paused'
                  ? 'Resume'
                  : 'Listen'}
          </button>

          {audioStatus !== 'idle' && (
            <button
              type="button"
              onClick={() => stopAudio(true)}
              aria-label="Stop devotional audio"
              className="p-1.5 rounded-xl bg-white/80 dark:bg-[#0f172a]/80 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500 transition-colors"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Playing Status Strip */}
      {(audioStatus === 'playing' || audioStatus === 'paused' || audioError) && (
        <div className="px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-500/25 flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300 font-medium">
            <Volume2 className="w-3.5 h-3.5 shrink-0" />
            {audioError
              ? audioError
              : `Reading section ${chunkIndex + 1} of ${devotional.speechChunks.length}`}
          </span>
        </div>
      )}

      {/* Day Switcher (Full view & expanded Dashboard) */}
      {plan !== 'custom' && (variant === 'full' || expanded) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canGoPrev}
              onClick={() => setDayOffset((d) => d - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-medium bg-white/80 dark:bg-[#0f172a]/70 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 hover:border-amber-500/40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            {dayOffset !== 0 && (
              <button
                type="button"
                onClick={() => setDayOffset(0)}
                className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300"
              >
                Today
              </button>
            )}
            <button
              type="button"
              disabled={!canGoNext}
              onClick={() => setDayOffset((d) => d + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-medium bg-white/80 dark:bg-[#0f172a]/70 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 hover:border-amber-500/40"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Theme: {devotional.theme}
          </span>
        </div>
      )}

      {/* Anchor Scripture Quote */}
      <button
        type="button"
        onClick={() =>
          onOpenPassage(
            devotional.anchorRef.bookId,
            devotional.anchorRef.chapter,
            devotional.anchorRef.verse
          )
        }
        className="w-full text-left p-4 rounded-2xl bg-white/75 dark:bg-[#0f172a]/75 border border-amber-500/25 hover:border-amber-500/50 transition-colors group"
      >
        <p className="font-serif italic text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-relaxed">
          &ldquo;{devotional.anchorQuote}&rdquo;
        </p>
        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-amber-700 dark:text-amber-300">
            {devotional.anchorRef.label}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400 group-hover:text-emerald-500 transition-colors">
            Open verse <ArrowRight className="w-3 h-3" />
          </span>
        </div>
      </button>

      {/* Today's Assigned Chapter Quick Links (Full view) */}
      {variant === 'full' && devotional.assignedChapters.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
            Today&rsquo;s Reading:
          </span>
          {devotional.assignedChapters.map((ref) => {
            const done = Boolean(chapters[ref.key]?.completed);
            return (
              <button
                key={ref.key}
                type="button"
                onClick={() => onOpenPassage(ref.bookId, ref.chapter)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                  done
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white/80 dark:bg-[#0f172a]/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
                }`}
              >
                {done ? <Check className="w-3 h-3 stroke-[3]" /> : <BookOpen className="w-3 h-3 text-slate-400" />}
                {ref.bookName} {ref.chapter}
              </button>
            );
          })}
        </div>
      )}

      {/* Narrative Body */}
      <div className="space-y-3 text-sm sm:text-[15px] leading-relaxed text-slate-700 dark:text-slate-200">
        <p className={!expanded && variant === 'dashboard' ? 'line-clamp-3' : undefined}>
          {devotional.narrative[0]}
        </p>

        {expanded && (
          <>
            <p>{devotional.narrative[1]}</p>

            {/* Connecting Passages Thread (Blended OT+NT / M'Cheyne / Multi-book) */}
            {devotional.connectingThread && (
              <div className="p-4 rounded-2xl bg-indigo-500/8 border border-indigo-500/25 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    <Link2 className="w-3.5 h-3.5" />
                    {devotional.connectingThread.heading}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPassage(
                        devotional.connectingThread!.secondaryRef.bookId,
                        devotional.connectingThread!.secondaryRef.chapter,
                        devotional.connectingThread!.secondaryRef.verse
                      )
                    }
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Open {devotional.connectingThread.secondaryLabel} →
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {devotional.connectingThread.body}
                </p>
              </div>
            )}

            {/* Apostolic Takeaway Callout */}
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <Sparkles className="w-3.5 h-3.5" />
                Apostolic Takeaway
              </div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                {devotional.apostolicTakeaway}
              </p>
            </div>

            {/* Reflection Question + Prayer */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="p-4 rounded-2xl bg-white/70 dark:bg-[#0f172a]/70 border border-slate-200/80 dark:border-slate-700/70 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  Reflect &amp; Apply
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {devotional.reflectionQuestion}
                </p>
                {variant === 'full' && (
                  <textarea
                    rows={3}
                    value={currentNote}
                    onChange={(e) => handleNoteChange(e.target.value)}
                    placeholder="Jot down what the Lord spoke to you today..."
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 resize-none"
                  />
                )}
              </div>

              <div className="p-4 rounded-2xl bg-white/70 dark:bg-[#0f172a]/70 border border-rose-500/25 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    Daily Prayer
                  </div>
                  <p className="text-xs sm:text-sm italic text-slate-700 dark:text-slate-200 leading-relaxed">
                    {devotional.prayer}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSavePrayer}
                  className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/12 border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-colors"
                >
                  <Heart className="w-3.5 h-3.5" />
                  Save to Prayer Journal
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Action Footer */}
      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {variant === 'dashboard' && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/80 dark:bg-[#0f172a]/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-500/40 transition-colors"
            >
              {expanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Collapse
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Read Full Devotional
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleRead}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              isRead
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            {isRead ? 'Completed' : 'Mark Read'}
          </button>
        </div>

        {variant === 'dashboard' && onOpenFullDevotional && (
          <button
            type="button"
            onClick={onOpenFullDevotional}
            className="text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline inline-flex items-center gap-1"
          >
            Open Devotional View
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </section>
  );
};
