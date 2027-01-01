import React, { useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Loader2,
  Pause,
  Play,
  SkipForward,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { getEsvAudioUrl } from '../services/bibleApi';
import {
  addNativePlaybackListeners,
  clearWebMediaSession,
  EDGE_VOICES,
  getNativePlaybackState,
  getSavedEdgeVoice,
  hasCachedEdgeAudio,
  isNativePlaybackServiceAvailable,
  pauseNativePlayback,
  pickBestBrowserVoice,
  prefetchEdgeAudioQueue,
  resumeNativePlayback,
  seekNativePlayback,
  setNativePlaybackSpeed,
  setNativePlaybackVoice,
  setSavedEdgeVoice,
  startNativePlayback,
  startNativeUrlPlayback,
  stopNativePlayback,
  synthesizeEdgeAudioUrl,
  updateWebMediaSession,
  type NativePlaybackState,
} from '../services/edgeTts';
import type { BibleVerse, TranslationCode } from '../types/bible';

interface AudioPlayerBarProps {
  bookId: string;
  bookName: string;
  chapter: number;
  translation: TranslationCode;
  verses: BibleVerse[];
  hasNextChapter: boolean;
  onChapterEnded: () => void;
  onActiveVerseChange: (verse: number | null) => void;
  onSwitchToEsv: () => void;
  canUseEsvAudio?: boolean;
  onClose: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75];

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  bookId,
  bookName,
  chapter,
  translation,
  verses,
  hasNextChapter,
  onChapterEnded,
  onActiveVerseChange,
  onSwitchToEsv,
  canUseEsvAudio = false,
  onClose,
}) => {
  const isEsvStudio = translation === 'ESV' && canUseEsvAudio;
  const useNativeAndroidService = isNativePlaybackServiceAvailable();
  const useNativeAndroidEsv = isEsvStudio && useNativeAndroidService;
  const queueId = isEsvStudio
    ? `esv:${bookId}:${chapter}`
    : `chapter:${bookId}:${chapter}:${translation}`;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPausedEdge, setIsPausedEdge] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [selectedVoice, setSelectedVoice] = useState<string>(() => getSavedEdgeVoice());
  const [engineMode, setEngineMode] = useState<'edge' | 'browser'>('edge');

  // TTS state & concurrency guards
  const [ttsVerseIndex, setTtsVerseIndex] = useState(0);
  const ttsPlayingRef = useRef(false);
  const playSessionRef = useRef(0);
  const ttsRateRef = useRef(1);
  const autoAdvanceRef = useRef(true);
  const selectedVoiceRef = useRef(selectedVoice);
  const versesRef = useRef(verses);
  const hasNextChapterRef = useRef(hasNextChapter);
  const onChapterEndedRef = useRef(onChapterEnded);
  const onActiveVerseChangeRef = useRef(onActiveVerseChange);
  const queueIdRef = useRef(queueId);
  const pendingAutoStartRef = useRef(false);
  const prevQueueIdRef = useRef(queueId);
  const nativeActiveRef = useRef(false);

  ttsRateRef.current = speed;
  autoAdvanceRef.current = autoAdvance;
  selectedVoiceRef.current = selectedVoice;
  versesRef.current = verses;
  hasNextChapterRef.current = hasNextChapter;
  onChapterEndedRef.current = onChapterEnded;
  onActiveVerseChangeRef.current = onActiveVerseChange;
  queueIdRef.current = queueId;

  const releaseWakeLock = () => {
    const wl = wakeLockRef.current;
    wakeLockRef.current = null;
    if (wl) {
      wl.release().catch(() => {});
    }
  };

  const requestWakeLock = () => {
    if (useNativeAndroidService) return; // Native Foreground Service holds PARTIAL_WAKE_LOCK
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !wakeLockRef.current) {
        nav.wakeLock
          .request('screen')
          .then((sentinel) => {
            wakeLockRef.current = sentinel;
          })
          .catch(() => {});
      }
    } catch {
      // Unsupported browser
    }
  };

  const applyNativeState = (s: NativePlaybackState) => {
    const active = s.status === 'playing' || s.status === 'loading';
    nativeActiveRef.current = active || s.status === 'paused';
    ttsPlayingRef.current = active;
    setIsPlaying(active);
    setLoadingAudio(s.status === 'loading');
    setIsPausedEdge(s.status === 'paused');

    if (s.engine === 'url') {
      if (typeof s.currentTimeSec === 'number' && Number.isFinite(s.currentTimeSec)) {
        setCurrentTime(s.currentTimeSec);
      }
      if (typeof s.durationSec === 'number' && Number.isFinite(s.durationSec) && s.durationSec > 0) {
        setDuration(s.durationSec);
      }
      setAudioError(
        s.status === 'error'
          ? s.error || 'Unable to stream ESV studio audio. Tap Play to retry.'
          : null
      );
      onActiveVerseChangeRef.current(null);
      return;
    }

    setEngineMode(s.engine === 'device' ? 'browser' : 'edge');
    setTtsVerseIndex(Math.max(0, s.index));
    if (s.status === 'error') {
      setAudioError(s.error || `Audio paused at v${Math.max(1, s.verse)}. Tap Play to resume.`);
    } else {
      setAudioError(null);
    }
    if (s.status === 'playing' || s.status === 'loading' || s.status === 'paused') {
      onActiveVerseChangeRef.current(s.verse > 0 ? s.verse : null);
    } else {
      onActiveVerseChangeRef.current(null);
    }
  };

  const buildVerseText = (idx: number): string => {
    const v = versesRef.current[idx];
    if (!v) return '';
    return idx === 0 ? `${bookName} chapter ${chapter}. ${v.text}` : v.text;
  };

  const stopAllTts = (stopNative = true) => {
    playSessionRef.current += 1;
    ttsPlayingRef.current = false;
    setIsPausedEdge(false);
    setLoadingAudio(false);
    releaseWakeLock();
    clearWebMediaSession();
    if (useNativeAndroidService && stopNative) {
      nativeActiveRef.current = false;
      stopNativePlayback();
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.onended = null;
      ttsAudioRef.current.onerror = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    onActiveVerseChangeRef.current(null);
  };

  // Subscribe to Android Foreground Service playback events & sync on screen wake
  useEffect(() => {
    if (!useNativeAndroidService) return;
    let active = true;
    let removeListeners: (() => void) | null = null;

    addNativePlaybackListeners({
      onState: (s) => {
        if (!active) return;
        if (s.queueId === queueIdRef.current) {
          applyNativeState(s);
        } else if (nativeActiveRef.current) {
          nativeActiveRef.current = false;
          ttsPlayingRef.current = false;
          setIsPlaying(false);
          setLoadingAudio(false);
          setIsPausedEdge(false);
          onActiveVerseChangeRef.current(null);
        }
      },
      onCompleted: (doneId) => {
        if (!active || doneId !== queueIdRef.current) return;
        nativeActiveRef.current = false;
        ttsPlayingRef.current = false;
        setIsPlaying(false);
        setLoadingAudio(false);
        setIsPausedEdge(false);
        onActiveVerseChangeRef.current(null);
        if (autoAdvanceRef.current && hasNextChapterRef.current) {
          pendingAutoStartRef.current = true;
          onChapterEndedRef.current();
        }
      },
    }).then((fn) => {
      if (active) removeListeners = fn;
      else fn();
    });

    const syncState = () => {
      getNativePlaybackState().then((s) => {
        if (!active || !s) return;
        if (s.queueId === queueIdRef.current && s.status !== 'idle') {
          applyNativeState(s);
        }
      });
    };
    syncState();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncState();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      if (removeListeners) removeListeners();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useNativeAndroidService]);

  // Handle chapter/translation switches
  useEffect(() => {
    const queueChanged = prevQueueIdRef.current !== queueId;
    prevQueueIdRef.current = queueId;

    if (pendingAutoStartRef.current && queueChanged) {
      // Wait for new chapter verses to arrive, then auto-start playback cleanly
      setAudioError(null);
      setCurrentTime(0);
      setDuration(0);
      setTtsVerseIndex(0);
      setEngineMode('edge');
      return;
    }

    if (useNativeAndroidService && !queueChanged) {
      // Initial mount on Android: don't interrupt already-playing chapter from background
      return;
    }

    stopAllTts(queueChanged || !useNativeAndroidService);
    setIsPlaying(false);
    setAudioError(null);
    setCurrentTime(0);
    setDuration(0);
    setTtsVerseIndex(0);
    setEngineMode('edge');
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.removeAttribute('src');
      ttsAudioRef.current.load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, chapter, translation]);

  // Tear down web playback & wake lock on unmount (keep Android foreground service alive if playing)
  useEffect(() => {
    return () => {
      releaseWakeLock();
      clearWebMediaSession();
      if (!useNativeAndroidService) {
        stopAllTts(false);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useNativeAndroidService]);

  // Apply playback speed live to active engine
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.playbackRate = speed;
    }
    if (useNativeAndroidService && (isPlaying || isPausedEdge)) {
      setNativePlaybackSpeed(speed);
    }
  }, [speed, useNativeAndroidService, isPlaying, isPausedEdge]);

  // Update web MediaSession controls on non-native platforms
  useEffect(() => {
    if (useNativeAndroidService) return;
    if (!isPlaying && !isPausedEdge) return;
    const voiceMeta = EDGE_VOICES.find((v) => v.id === selectedVoice) ?? EDGE_VOICES[0];
    updateWebMediaSession({
      title: `${bookName} ${chapter}`,
      artist: isEsvStudio ? 'ESV Studio Audio' : `${translation} · ${voiceMeta.label}`,
      playbackState: isPlaying ? 'playing' : 'paused',
      onPlay: () => {
        if (!isPlaying) handleTogglePlay();
      },
      onPause: () => {
        if (isPlaying) handleTogglePlay();
      },
      onStop: handleStop,
      onNext: isEsvStudio
        ? undefined
        : () => {
            if (ttsVerseIndex + 1 < versesRef.current.length) {
              playEdgeFromIndex(ttsVerseIndex + 1);
            }
          },
      onPrev: isEsvStudio
        ? undefined
        : () => {
            if (ttsVerseIndex > 0) {
              playEdgeFromIndex(ttsVerseIndex - 1);
            }
          },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useNativeAndroidService, isEsvStudio, isPlaying, isPausedEdge, bookName, chapter, translation, selectedVoice, ttsVerseIndex]);

  const speakBrowserFromIndex = (startIdx: number, sessionId: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      const curVerse = versesRef.current[startIdx]?.verse ?? startIdx + 1;
      setLoadingAudio(false);
      setIsPlaying(false);
      ttsPlayingRef.current = false;
      releaseWakeLock();
      setTtsVerseIndex(startIdx);
      setAudioError(
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'Offline — reconnect to the internet for Edge voices.'
          : `Voice server hiccup at v${curVerse}. Tap Play to resume.`
      );
      onActiveVerseChangeRef.current(curVerse);
      return;
    }

    setEngineMode('browser');
    setLoadingAudio(false);
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }

    const speakOne = (idx: number) => {
      if (playSessionRef.current !== sessionId || !ttsPlayingRef.current) return;
      const list = versesRef.current;
      if (idx >= list.length) {
        ttsPlayingRef.current = false;
        setIsPlaying(false);
        setIsPausedEdge(false);
        releaseWakeLock();
        clearWebMediaSession();
        onActiveVerseChangeRef.current(null);
        if (autoAdvanceRef.current && hasNextChapterRef.current) {
          pendingAutoStartRef.current = true;
          onChapterEndedRef.current();
        }
        return;
      }
      setTtsVerseIndex(idx);
      const v = list[idx];
      onActiveVerseChangeRef.current(v.verse);

      const utter = new SpeechSynthesisUtterance(buildVerseText(idx));
      const bestVoice = pickBestBrowserVoice();
      if (bestVoice) utter.voice = bestVoice;
      utter.rate = ttsRateRef.current;
      utter.onend = () => {
        if (playSessionRef.current === sessionId && ttsPlayingRef.current) {
          speakOne(idx + 1);
        }
      };
      utter.onerror = (ev) => {
        if (ev.error === 'interrupted' || ev.error === 'canceled') return;
        if (playSessionRef.current !== sessionId) return;
        ttsPlayingRef.current = false;
        setIsPlaying(false);
        releaseWakeLock();
        onActiveVerseChangeRef.current(null);
        setAudioError('Read-aloud paused. Tap Play to retry.');
      };
      window.speechSynthesis.speak(utter);
    };

    speakOne(startIdx);
  };

  const playEdgeFromIndex = async (startIdx: number, voiceOverride?: string) => {
    const list = versesRef.current;
    if (list.length === 0 || startIdx >= list.length) {
      setIsPlaying(false);
      setIsPausedEdge(false);
      ttsPlayingRef.current = false;
      releaseWakeLock();
      onActiveVerseChangeRef.current(null);
      return;
    }

    const voice = voiceOverride || selectedVoiceRef.current;
    const voiceMeta = EDGE_VOICES.find((v) => v.id === voice) ?? EDGE_VOICES[0];

    // Android Foreground Service path: keeps playing seamlessly with screen locked & auto-falls back offline
    if (useNativeAndroidService) {
      const items = list.map((v, i) => ({
        text: buildVerseText(i),
        verse: v.verse,
      }));
      setAudioError(null);
      setLoadingAudio(true);
      setIsPlaying(true);
      setIsPausedEdge(false);
      setTtsVerseIndex(startIdx);
      setEngineMode('edge');
      nativeActiveRef.current = true;
      ttsPlayingRef.current = true;
      onActiveVerseChangeRef.current(list[startIdx]?.verse ?? null);
      try {
        const snap = await startNativePlayback({
          queueId: queueIdRef.current,
          title: `${bookName} ${chapter}`,
          subtitle: `${translation} · ${voiceMeta.label}`,
          voice,
          speed: ttsRateRef.current,
          startIndex: startIdx,
          items,
        });
        applyNativeState(snap);
      } catch {
        setLoadingAudio(false);
        setIsPlaying(false);
        ttsPlayingRef.current = false;
        nativeActiveRef.current = false;
        setAudioError('Unable to start background audio. Tap Play to retry.');
      }
      return;
    }

    const sessionId = ++playSessionRef.current;
    ttsPlayingRef.current = true;
    setIsPlaying(true);
    setIsPausedEdge(false);
    setAudioError(null);
    setEngineMode('edge');
    requestWakeLock();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }

    const playOne = async (idx: number, hasRetriedElError = false) => {
      if (playSessionRef.current !== sessionId || !ttsPlayingRef.current) return;
      const curList = versesRef.current;
      if (idx >= curList.length) {
        ttsPlayingRef.current = false;
        setIsPlaying(false);
        setIsPausedEdge(false);
        releaseWakeLock();
        clearWebMediaSession();
        onActiveVerseChangeRef.current(null);
        if (autoAdvanceRef.current && hasNextChapterRef.current) {
          pendingAutoStartRef.current = true;
          onChapterEndedRef.current();
        }
        return;
      }

      setTtsVerseIndex(idx);
      const v = curList[idx];
      onActiveVerseChangeRef.current(v.verse);
      const verseText = buildVerseText(idx);
      if (!hasCachedEdgeAudio(verseText, voice)) {
        setLoadingAudio(true);
      }

      let url: string | null = null;
      let lastErr: unknown = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        if (playSessionRef.current !== sessionId || !ttsPlayingRef.current) return;
        try {
          url = await synthesizeEdgeAudioUrl(verseText, voice);
          break;
        } catch (err) {
          lastErr = err;
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 900));
          }
        }
      }

      if (!url) {
        if (playSessionRef.current !== sessionId || !ttsPlayingRef.current) return;
        console.warn('Edge TTS unavailable, falling back:', lastErr);
        speakBrowserFromIndex(idx, sessionId);
        return;
      }

      if (playSessionRef.current !== sessionId || !ttsPlayingRef.current) return;

      const el = ttsAudioRef.current;
      if (!el) {
        setLoadingAudio(false);
        setIsPlaying(false);
        releaseWakeLock();
        return;
      }

      el.src = url;
      el.playbackRate = ttsRateRef.current;
      el.onended = () => {
        if (playSessionRef.current === sessionId && ttsPlayingRef.current) {
          playOne(idx + 1);
        }
      };
      el.onerror = () => {
        if (playSessionRef.current !== sessionId || !ttsPlayingRef.current) return;
        if (!hasRetriedElError) {
          window.setTimeout(() => {
            if (playSessionRef.current === sessionId && ttsPlayingRef.current) {
              playOne(idx, true);
            }
          }, 500);
        } else {
          speakBrowserFromIndex(idx, sessionId);
        }
      };

      try {
        await el.play();
        if (playSessionRef.current === sessionId) {
          setLoadingAudio(false);
          // Warm up the next 2-3 verses sequentially ONLY after current verse starts playing
          const lookaheadTexts: string[] = [];
          for (let j = idx + 1; j < Math.min(curList.length, idx + 3); j++) {
            lookaheadTexts.push(buildVerseText(j));
          }
          if (lookaheadTexts.length > 0) {
            prefetchEdgeAudioQueue(lookaheadTexts, voice);
          }
        }
      } catch (err) {
        if (playSessionRef.current !== sessionId) return;
        console.warn('Edge audio element play failed:', err);
        setLoadingAudio(false);
        setIsPlaying(false);
        ttsPlayingRef.current = false;
        releaseWakeLock();
        setAudioError('Tap Play again to start audio.');
      }
    };

    playOne(startIdx);
  };

  const startNativeEsvStream = async () => {
    setAudioError(null);
    setLoadingAudio(true);
    setIsPlaying(true);
    setIsPausedEdge(false);
    setCurrentTime(0);
    setDuration(0);
    nativeActiveRef.current = true;
    ttsPlayingRef.current = true;
    try {
      const snap = await startNativeUrlPlayback({
        queueId: queueIdRef.current,
        title: `${bookName} ${chapter}`,
        subtitle: 'ESV Studio Audio',
        url: getEsvAudioUrl(bookId, chapter),
        speed: ttsRateRef.current,
      });
      applyNativeState(snap);
    } catch {
      setLoadingAudio(false);
      setIsPlaying(false);
      ttsPlayingRef.current = false;
      nativeActiveRef.current = false;
      setAudioError('Unable to stream ESV studio audio. Tap Play to retry.');
    }
  };

  // Automatically start playback on the new chapter after auto-advance completes loading verses
  useEffect(() => {
    if (!pendingAutoStartRef.current) return;
    if (useNativeAndroidEsv) {
      pendingAutoStartRef.current = false;
      startNativeEsvStream();
      return;
    }
    if (verses.length > 0 && !isEsvStudio) {
      pendingAutoStartRef.current = false;
      playEdgeFromIndex(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verses, bookId, chapter, translation, isEsvStudio, useNativeAndroidEsv]);

  const handleTogglePlay = () => {
    if (useNativeAndroidEsv) {
      if (isPlaying) {
        pauseNativePlayback();
        setIsPlaying(false);
        setIsPausedEdge(true);
        setLoadingAudio(false);
        ttsPlayingRef.current = false;
      } else if (isPausedEdge && nativeActiveRef.current) {
        resumeNativePlayback();
        setIsPlaying(true);
        setIsPausedEdge(false);
        setAudioError(null);
        ttsPlayingRef.current = true;
      } else {
        startNativeEsvStream();
      }
      return;
    }

    if (isEsvStudio) {
      const el = audioRef.current;
      if (!el) return;
      if (isPlaying) {
        el.pause();
        setIsPlaying(false);
        setIsPausedEdge(true);
        releaseWakeLock();
      } else {
        setAudioError(null);
        setLoadingAudio(true);
        el.playbackRate = speed;
        el.play()
          .then(() => {
            setLoadingAudio(false);
            setIsPlaying(true);
            setIsPausedEdge(false);
            requestWakeLock();
          })
          .catch(() => {
            setLoadingAudio(false);
            setIsPlaying(false);
            setAudioError('Unable to stream ESV audio. Try again in a moment.');
          });
      }
      return;
    }

    if (useNativeAndroidService) {
      if (isPlaying) {
        pauseNativePlayback();
        setIsPlaying(false);
        setIsPausedEdge(true);
        setLoadingAudio(false);
        ttsPlayingRef.current = false;
      } else if (isPausedEdge && nativeActiveRef.current) {
        resumeNativePlayback();
        setIsPlaying(true);
        setIsPausedEdge(false);
        setAudioError(null);
        ttsPlayingRef.current = true;
      } else {
        playEdgeFromIndex(ttsVerseIndex >= verses.length ? 0 : ttsVerseIndex);
      }
      return;
    }

    // Pause active playback cleanly
    if (isPlaying) {
      if (engineMode === 'edge' && ttsAudioRef.current && ttsAudioRef.current.src) {
        ttsAudioRef.current.pause();
        ttsPlayingRef.current = false;
        setIsPlaying(false);
        setIsPausedEdge(true);
        setLoadingAudio(false);
        releaseWakeLock();
      } else {
        stopAllTts(false);
        setIsPlaying(false);
      }
      return;
    }

    // Resume paused Edge verse right where it left off
    if (
      isPausedEdge &&
      engineMode === 'edge' &&
      ttsAudioRef.current &&
      ttsAudioRef.current.src &&
      !ttsAudioRef.current.ended
    ) {
      ttsPlayingRef.current = true;
      setIsPlaying(true);
      setIsPausedEdge(false);
      setAudioError(null);
      requestWakeLock();
      ttsAudioRef.current.playbackRate = speed;
      ttsAudioRef.current.play().catch(() => {
        playEdgeFromIndex(ttsVerseIndex >= verses.length ? 0 : ttsVerseIndex);
      });
      return;
    }

    // Fresh start from current verse
    playEdgeFromIndex(ttsVerseIndex >= verses.length ? 0 : ttsVerseIndex);
  };

  const handleStop = () => {
    pendingAutoStartRef.current = false;
    if (useNativeAndroidEsv) {
      nativeActiveRef.current = false;
      ttsPlayingRef.current = false;
      stopNativePlayback();
      setCurrentTime(0);
      setDuration(0);
      setIsPausedEdge(false);
      setLoadingAudio(false);
    } else if (isEsvStudio && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      setIsPausedEdge(false);
      releaseWakeLock();
      clearWebMediaSession();
    } else {
      stopAllTts(true);
      if (ttsAudioRef.current) {
        ttsAudioRef.current.currentTime = 0;
        ttsAudioRef.current.removeAttribute('src');
        ttsAudioRef.current.load();
      }
      setTtsVerseIndex(0);
    }
    setIsPlaying(false);
    setAudioError(null);
  };

  const handleVoiceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextVoice = e.target.value;
    setSelectedVoice(nextVoice);
    setSavedEdgeVoice(nextVoice);
    setIsPausedEdge(false);
    if (useNativeAndroidService && isPlaying && !isEsvStudio) {
      setNativePlaybackVoice(nextVoice);
      return;
    }
    if (isPlaying && !isEsvStudio) {
      playEdgeFromIndex(ttsVerseIndex >= verses.length ? 0 : ttsVerseIndex, nextVoice);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (useNativeAndroidEsv) {
      setCurrentTime(val);
      seekNativePlayback(val);
      return;
    }
    if (audioRef.current) {
      audioRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(speed);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setSpeed(next);
  };

  const activeVoiceMeta = EDGE_VOICES.find((v) => v.id === selectedVoice) ?? EDGE_VOICES[0];

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-2 pb-1">
      <div className="rounded-2xl bg-slate-100 dark:bg-[#1e293b] border border-emerald-500/30 px-3.5 py-2.5 flex flex-wrap items-center gap-3 shadow-sm">
        {/* Hidden HTML5 audio element for Microsoft Edge Neural TTS */}
        <audio ref={ttsAudioRef} playsInline preload="auto" />

        {/* Hidden HTML5 audio element for ESV Studio Audio (non-native platforms) */}
        {isEsvStudio && !useNativeAndroidEsv && (
          <audio
            ref={audioRef}
            playsInline
            src={getEsvAudioUrl(bookId, chapter)}
            preload="metadata"
            onLoadStart={() => setLoadingAudio(true)}
            onCanPlay={() => setLoadingAudio(false)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              setDuration(e.currentTarget.duration || 0);
              setLoadingAudio(false);
            }}
            onEnded={() => {
              setIsPlaying(false);
              if (autoAdvance && hasNextChapter) {
                onChapterEnded();
              }
            }}
            onError={() => {
              setLoadingAudio(false);
              setIsPlaying(false);
              setAudioError('ESV audio stream unavailable for this passage.');
            }}
          />
        )}

        {/* Play / Pause */}
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
          className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shrink-0 transition-colors"
        >
          {loadingAudio ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" />
          )}
        </button>

        {/* Stop */}
        <button
          type="button"
          onClick={handleStop}
          aria-label="Stop audio"
          className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shrink-0"
        >
          <Square className="w-3.5 h-3.5" />
        </button>

        {/* Info & Scrubber */}
        <div className="flex-1 min-w-[160px] space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 truncate">
              {isEsvStudio ? (
                <Headphones className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              )}
              <span className="truncate">
                {bookName} {chapter} ·{' '}
                {isEsvStudio
                  ? 'ESV Studio Audio'
                  : engineMode === 'browser' && isPlaying
                    ? useNativeAndroidService
                      ? `${translation} · Offline Voice (auto-reconnecting)`
                      : `${translation} Device Voice`
                    : `${translation} · ${activeVoiceMeta.label}`}
              </span>
            </span>

            {isEsvStudio && duration > 0 ? (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                {formatSeconds(currentTime)} / {formatSeconds(duration)}
              </span>
            ) : !isEsvStudio && verses.length > 0 ? (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                v{verses[ttsVerseIndex]?.verse ?? 1} / {verses[verses.length - 1]?.verse ?? verses.length}
              </span>
            ) : null}
          </div>

          {audioError ? (
            <div className="text-[11px] text-rose-500">{audioError}</div>
          ) : isEsvStudio ? (
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.5}
              value={currentTime}
              onChange={handleSeek}
              aria-label="Audio progress"
              className="w-full h-1.5 accent-emerald-500 cursor-pointer"
            />
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-500 transition-all duration-300"
                  style={{
                    width: `${verses.length > 0 ? ((ttsVerseIndex + 1) / verses.length) * 100 : 0}%`,
                  }}
                />
              </div>
              {canUseEsvAudio && (
                <button
                  type="button"
                  onClick={onSwitchToEsv}
                  className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
                >
                  Use ESV Studio Audio
                </button>
              )}
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {!isEsvStudio && (
            <select
              aria-label="Select narrator voice"
              value={selectedVoice}
              onChange={handleVoiceChange}
              title="Choose a free Microsoft Edge natural narrator voice"
              className="max-w-[165px] px-2 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500/50"
            >
              <optgroup label="United States (Natural)">
                {EDGE_VOICES.filter((v) => v.region === 'US').map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} · {v.trait}
                  </option>
                ))}
              </optgroup>
              <optgroup label="United Kingdom (Natural)">
                {EDGE_VOICES.filter((v) => v.region === 'UK').map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} · {v.trait}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Australia (Natural)">
                {EDGE_VOICES.filter((v) => v.region === 'AU').map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} · {v.trait}
                  </option>
                ))}
              </optgroup>
            </select>
          )}

          <button
            type="button"
            onClick={cycleSpeed}
            title="Playback speed"
            className="px-2 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 tabular-nums"
          >
            {speed}x
          </button>

          <button
            type="button"
            onClick={() => setAutoAdvance((a) => !a)}
            title="Auto-advance to next chapter"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
              autoAdvance
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <SkipForward className="w-3 h-3" />
            Auto
          </button>

          <button
            type="button"
            onClick={() => {
              handleStop();
              onClose();
            }}
            aria-label="Close audio player"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
