import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  ExternalLink,
  GitBranch,
  Headphones,
  Heart,
  Image as ImageIcon,
  KeyRound,
  Languages,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  StickyNote,
  Type,
  WifiOff,
  X,
} from 'lucide-react';
import {
  BIBLE_BOOKS,
  chapterKey,
  getBookById,
  getNextChapter,
  getPrevChapter,
  verseKey,
} from '../data/bibleBooks';
import { getCrossReferences } from '../data/crossReferences';
import {
  getAllHighlighters,
  getHighlighterDisplayName,
  getVerseHighlightStyle,
  hexToRgba,
  resolveVerseHighlighters,
} from '../data/highlighters';
import { fetchChapter } from '../services/bibleApi';
import { fetchStrongsChapter } from '../services/strongsApi';
import type {
  AppPreferences,
  BibleVerse,
  ChapterContent,
  ChapterProgress,
  FontSize,
  HighlightColor,
  StrongsChapterData,
  StrongsToken,
  TranslationCode,
  TranslationMeta,
  VerseAnnotation,
} from '../types/bible';
import { AudioPlayerBar } from './AudioPlayerBar';
import { StrongsDrawer, type StrongsVerseContext } from './StrongsDrawer';
import type { VerseCardTarget } from './VerseCardModal';

interface ReaderProps {
  bookId: string;
  chapter: number;
  focusVerse?: number | null;
  preferences: AppPreferences;
  availableTranslations: TranslationMeta[];
  chapterProgress: ChapterProgress;
  annotations: Record<string, VerseAnnotation>;
  onNavigateChapter: (bookId: string, chapter: number, verse?: number | null) => void;
  onBack: () => void;
  onOpenSettings: () => void;
  onUpdatePreferences: (partial: Partial<AppPreferences>) => void;
  onToggleChapterComplete: (bookId: string, chapter: number) => void;
  onUpdateChapterDetails: (
    bookId: string,
    chapter: number,
    updates: Partial<ChapterProgress>
  ) => void;
  onSetVerseAnnotation: (
    key: string,
    updates: {
      toggleHighlight?: HighlightColor;
      clearHighlights?: boolean;
      highlight?: HighlightColor | null;
      highlights?: HighlightColor[];
      bookmarked?: boolean;
      note?: string | null;
      textSnapshot?: string;
    }
  ) => void;
  onOpenHighlighterManager: (applyToVerseKey?: string | null, applyTargetLabel?: string | null) => void;
  onAddPrayerFromVerse: (ref: {
    bookId: string;
    bookName: string;
    chapter: number;
    verse: number;
    text: string;
  }) => void;
  onOpenVerseCard: (target: VerseCardTarget) => void;
  onSearchWord: (keyword: string) => void;
  onNotify: (message: string) => void;
}

const FONT_SIZE_CLASSES: Record<FontSize, string> = {
  sm: 'text-[15px] leading-[1.75]',
  md: 'text-[17px] leading-[1.82]',
  lg: 'text-[19px] leading-[1.85]',
  xl: 'text-[22px] leading-[1.88]',
};

export const Reader: React.FC<ReaderProps> = ({
  bookId,
  chapter,
  focusVerse,
  preferences,
  availableTranslations,
  chapterProgress,
  annotations,
  onNavigateChapter,
  onBack,
  onOpenSettings,
  onUpdatePreferences,
  onToggleChapterComplete,
  onUpdateChapterDetails,
  onSetVerseAnnotation,
  onOpenHighlighterManager,
  onAddPrayerFromVerse,
  onOpenVerseCard,
  onSearchWord,
  onNotify,
}) => {
  const book = getBookById(bookId) ?? BIBLE_BOOKS[0];
  const prevRef = getPrevChapter(book.id, chapter);
  const nextRef = getNextChapter(book.id, chapter);
  const isDark = preferences.theme === 'dark';
  const allHighlighters = useMemo(
    () => getAllHighlighters(preferences.customHighlighters),
    [preferences.customHighlighters]
  );
  const [showAllHighlighters, setShowAllHighlighters] = useState(false);
  const [hlSearch, setHlSearch] = useState('');

  const [primaryContent, setPrimaryContent] = useState<ChapterContent | null>(null);
  const [secondaryContent, setSecondaryContent] = useState<ChapterContent | null>(null);
  const [loadingPrimary, setLoadingPrimary] = useState(true);
  const [loadingSecondary, setLoadingSecondary] = useState(false);
  const [selectedVerse, setSelectedVerse] = useState<number | null>(null);
  const [showCrossRefsFor, setShowCrossRefsFor] = useState<number | null>(null);
  const [editingNoteVerse, setEditingNoteVerse] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [showTypeMenu, setShowTypeMenu] = useState(false);
  const [showAudio, setShowAudio] = useState(false);
  const [activeSpokenVerse, setActiveSpokenVerse] = useState<number | null>(null);
  const [pulsingVerse, setPulsingVerse] = useState<number | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [strongsChapter, setStrongsChapter] = useState<StrongsChapterData | null>(null);
  const [loadingStrongs, setLoadingStrongs] = useState(false);
  const [strongsDrawer, setStrongsDrawer] = useState<{
    open: boolean;
    code: string | null;
    siblingCodes: string[];
    wordInContext: string | null;
    verseContext: StrongsVerseContext | null;
  }>({
    open: false,
    code: null,
    siblingCodes: [],
    wordInContext: null,
    verseContext: null,
  });

  // Load Strong's tagged chapter when Strong's mode is enabled for KJV/ASV
  useEffect(() => {
    if (
      !preferences.strongsEnabled ||
      (preferences.translation !== 'KJV' && preferences.translation !== 'ASV')
    ) {
      return;
    }
    let cancelled = false;
    setLoadingStrongs(true);
    fetchStrongsChapter(preferences.translation, book.id, chapter)
      .then((res) => {
        if (!cancelled) setStrongsChapter(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingStrongs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [preferences.strongsEnabled, preferences.translation, book.id, chapter]);

  const strongsVerseMap = useMemo(() => {
    if (
      !strongsChapter ||
      strongsChapter.bookId !== book.id ||
      strongsChapter.chapter !== chapter ||
      strongsChapter.translation !== preferences.translation
    ) {
      return null;
    }
    return new Map(strongsChapter.verses.map((v) => [v.verse, v.tokens]));
  }, [strongsChapter, book.id, chapter, preferences.translation]);

  // Load primary chapter
  useEffect(() => {
    let cancelled = false;
    setLoadingPrimary(true);
    setSelectedVerse(null);
    setShowCrossRefsFor(null);
    fetchChapter(
      preferences.translation,
      book.id,
      chapter,
      preferences.apiKeys,
      reloadNonce > 0 ? { forceRefresh: true } : undefined
    ).then((res) => {
      if (!cancelled) {
        setPrimaryContent(res);
        setLoadingPrimary(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [book.id, chapter, preferences.translation, preferences.apiKeys, reloadNonce]);

  // Load secondary chapter when Compare Mode is enabled
  useEffect(() => {
    if (!preferences.compareEnabled) {
      setSecondaryContent(null);
      return;
    }
    let cancelled = false;
    setLoadingSecondary(true);
    fetchChapter(
      preferences.compareTranslation,
      book.id,
      chapter,
      preferences.apiKeys,
      reloadNonce > 0 ? { forceRefresh: true } : undefined
    ).then((res) => {
      if (!cancelled) {
        setSecondaryContent(res);
        setLoadingSecondary(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    book.id,
    chapter,
    preferences.compareEnabled,
    preferences.compareTranslation,
    preferences.apiKeys,
    reloadNonce,
  ]);

  // Scroll to focused verse or top on chapter change
  useEffect(() => {
    if (focusVerse && !loadingPrimary && primaryContent?.verses.length) {
      const el = document.querySelector(`[data-verse="${focusVerse}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setPulsingVerse(focusVerse);
        setSelectedVerse(focusVerse);
        const timer = window.setTimeout(() => setPulsingVerse(null), 2600);
        return () => window.clearTimeout(timer);
      }
    } else if (!focusVerse) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [book.id, chapter, focusVerse, loadingPrimary, primaryContent]);

  // Desktop keyboard arrow shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowLeft' && prevRef) {
        e.preventDefault();
        onNavigateChapter(prevRef.bookId, prevRef.chapter, null);
      } else if (e.key === 'ArrowRight' && nextRef) {
        e.preventDefault();
        onNavigateChapter(nextRef.bookId, nextRef.chapter, null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [prevRef, nextRef, onNavigateChapter]);

  const fontClass = preferences.fontFamily === 'serif' ? 'font-serif' : 'font-sans';
  const sizeClass = FONT_SIZE_CLASSES[preferences.fontSize];

  const mergedVerseNumbers = useMemo(() => {
    const set = new Set<number>();
    primaryContent?.verses.forEach((v) => set.add(v.verse));
    secondaryContent?.verses.forEach((v) => set.add(v.verse));
    return Array.from(set).sort((a, b) => a - b);
  }, [primaryContent, secondaryContent]);

  const primaryVerseMap = useMemo(
    () => new Map((primaryContent?.verses ?? []).map((v) => [v.verse, v])),
    [primaryContent]
  );
  const secondaryVerseMap = useMemo(
    () => new Map((secondaryContent?.verses ?? []).map((v) => [v.verse, v])),
    [secondaryContent]
  );

  const redLettersOn = preferences.redLettersEnabled !== false;

  const renderVerseSpans = (v: BibleVerse) => {
    if (redLettersOn && v.segments && v.segments.length > 0) {
      return (
        <span>
          {v.segments.map((seg, i) => (
            <span
              key={i}
              className={seg.wordsOfJesus ? 'text-red-700 dark:text-rose-400' : undefined}
            >
              {seg.text}
            </span>
          ))}
        </span>
      );
    }
    return <span>{v.text}</span>;
  };

  const handleCopyVerse = (verseNum: number, text: string, tr: TranslationCode) => {
    const formatted = `${book.name} ${chapter}:${verseNum} (${tr})\n"${text}"`;
    navigator.clipboard?.writeText(formatted).then(
      () => onNotify(`Copied ${book.shortName} ${chapter}:${verseNum}`),
      () => onNotify('Could not copy to clipboard')
    );
  };

  const renderFallbackState = (content: ChapterContent) => {
    if (content.source === 'needs-key') {
      return (
        <div className="rounded-2xl bg-slate-50 dark:bg-[#1e293b]/80 border border-slate-200 dark:border-slate-700 p-6 sm:p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <KeyRound className="w-5 h-5" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {content.translation} Not Configured
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {content.translation} requires server-side API credentials. You can read it on BibleGateway or switch to one of the built-in translations below.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <a
              href={`https://www.biblegateway.com/passage/?search=${encodeURIComponent(content.reference)}&version=${encodeURIComponent(content.translation)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              Read {content.translation} on BibleGateway
            </a>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-600 transition-colors"
            >
              <SettingsIcon className="w-4 h-4" />
              Settings
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
            <span>Or read in-app free:</span>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ translation: 'BSB' })}
              className="px-2.5 py-1 rounded-lg font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors"
            >
              BSB
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ translation: 'KJV' })}
              className="px-2.5 py-1 rounded-lg font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors"
            >
              KJV
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ translation: 'WEB' })}
              className="px-2.5 py-1 rounded-lg font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 transition-colors"
            >
              WEB
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ translation: 'ASV' })}
              className="px-2.5 py-1 rounded-lg font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 transition-colors"
            >
              ASV
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ translation: 'NET' })}
              className="px-2.5 py-1 rounded-lg font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 transition-colors"
            >
              NET
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-2xl bg-slate-50 dark:bg-[#1e293b]/80 border border-slate-200 dark:border-slate-700 p-6 sm:p-8 text-center space-y-3">
        <div className="w-11 h-11 rounded-2xl bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center mx-auto">
          <WifiOff className="w-5 h-5" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Chapter Unavailable
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          {content.message || `Could not load ${content.reference} (${content.translation}).`}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium bg-slate-800 hover:bg-slate-700 text-white transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
          {content.translation !== 'KJV' && (
            <button
              type="button"
              onClick={() => onUpdatePreferences({ translation: 'KJV' })}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              Try KJV
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderVerseColumn = (content: ChapterContent, isLoading: boolean, allowActions: boolean) => {
    if (isLoading) {
      return (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
          <span className="text-sm">Loading {content?.translation ?? ''}…</span>
        </div>
      );
    }

    if (content.verses.length === 0) {
      return renderFallbackState(content);
    }

    return (
      <div className={`space-y-2.5 ${fontClass} ${sizeClass} text-slate-800 dark:text-slate-200`}>
        {content.verses.map((v) => {
          const vKey = verseKey(book.id, chapter, v.verse);
          const ann = annotations[vKey];
          const activeHls = resolveVerseHighlighters(ann, allHighlighters);
          const activeHlIds = new Set(activeHls.map((h) => h.id));
          const labeledActiveHls = activeHls.filter((h) => h.name.trim().length > 0);
          const hlStyle = getVerseHighlightStyle(activeHls, isDark);
          const QUICK_HL_LIMIT = 8;
          const quickHighlighters = [
            ...activeHls,
            ...allHighlighters.filter((h) => !activeHlIds.has(h.id)),
          ].slice(0, QUICK_HL_LIMIT);
          const filteredPickerHls = hlSearch.trim()
            ? allHighlighters.filter((h) => {
                const q = hlSearch.trim().toLowerCase();
                return (
                  h.name.toLowerCase().includes(q) ||
                  h.color.toLowerCase().includes(q) ||
                  (!h.name.trim() && 'color'.includes(q))
                );
              })
            : allHighlighters;
          const isSelected = allowActions && selectedVerse === v.verse;
          const isSpoken = allowActions && activeSpokenVerse === v.verse;
          const isPulsing = allowActions && pulsingVerse === v.verse;
          const showRefs = allowActions && showCrossRefsFor === v.verse;
          const crossRefResult = showRefs ? getCrossReferences(book.id, chapter, v.verse) : null;

          return (
            <div key={v.verse} data-verse={allowActions ? v.verse : undefined} className="group">
              <p
                onClick={allowActions ? () => {
                  setSelectedVerse(isSelected ? null : v.verse);
                  setShowAllHighlighters(false);
                  setHlSearch('');
                  if (isSelected) {
                    setShowCrossRefsFor(null);
                    setEditingNoteVerse(null);
                  }
                } : undefined}
                style={hlStyle}
                className={`transition-all ${allowActions ? 'cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800/45 rounded-lg px-2 py-0.5 -mx-2' : ''} ${
                  activeHls.length > 0 ? 'rounded-lg px-2.5 py-1 -mx-2.5 pl-3.5' : ''
                } ${isSpoken ? 'bg-sky-500/18 dark:bg-sky-500/20 rounded-lg px-2 py-1 -mx-2 ring-1 ring-sky-500/40' : ''} ${
                  isPulsing ? 'ring-2 ring-emerald-500/70 bg-emerald-500/15 rounded-lg px-2 py-1 -mx-2' : ''
                }`}
              >
                <sup className="text-[11px] font-sans font-semibold text-emerald-600/80 dark:text-emerald-400/80 mr-1.5 select-none tabular-nums">
                  {v.verse}
                </sup>
                {(() => {
                  const inlineTokens: StrongsToken[] | undefined =
                    allowActions &&
                    preferences.strongsEnabled &&
                    (content.translation === 'KJV' || content.translation === 'ASV') &&
                    strongsVerseMap
                      ? strongsVerseMap.get(v.verse)
                      : undefined;
                  if (!inlineTokens || inlineTokens.length === 0) {
                    return renderVerseSpans(v);
                  }
                  const allJesusWords =
                    redLettersOn &&
                    Boolean(v.segments && v.segments.length > 0) &&
                    v.segments!.every((s) => s.wordsOfJesus);
                  return (
                    <span className={allJesusWords ? 'text-red-700 dark:text-rose-400' : undefined}>
                      {inlineTokens.map((tok, idx) => {
                        if (!tok.isWord || tok.strongs.length === 0) {
                          return <React.Fragment key={idx}>{tok.text}</React.Fragment>;
                        }
                        const primary = tok.strongs[0];
                        const isHeb = primary.startsWith('H');
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setStrongsDrawer({
                                open: true,
                                code: primary,
                                siblingCodes: tok.strongs,
                                wordInContext: tok.text,
                                verseContext: {
                                  bookId: book.id,
                                  bookName: book.name,
                                  chapter,
                                  verse: v.verse,
                                  translation: content.translation,
                                  verseText: v.text,
                                },
                              });
                            }}
                            title={`Strong's ${tok.strongs.join(', ')}`}
                            className={`inline border-b border-dotted transition-colors cursor-pointer ${
                              isHeb
                                ? 'border-amber-500/60 hover:bg-amber-500/15 hover:text-amber-800 dark:hover:text-amber-200'
                                : 'border-sky-500/60 hover:bg-sky-500/15 hover:text-sky-800 dark:hover:text-sky-200'
                            } rounded-[3px]`}
                          >
                            {tok.text}
                            <sup
                              className={`font-sans font-mono text-[9px] ml-0.5 select-none ${
                                isHeb
                                  ? 'text-amber-600/85 dark:text-amber-400/85'
                                  : 'text-sky-600/85 dark:text-sky-400/85'
                              }`}
                            >
                              {primary}
                            </sup>
                          </button>
                        );
                      })}
                    </span>
                  );
                })()}
                {labeledActiveHls.length > 0 && (
                  <span className="inline-flex flex-wrap items-center gap-1 ml-1.5 align-middle font-sans">
                    {labeledActiveHls.map((hl) => (
                      <span
                        key={hl.id}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border leading-none"
                        style={{
                          backgroundColor: hexToRgba(hl.color, isDark ? 0.22 : 0.14),
                          borderColor: hexToRgba(hl.color, 0.45),
                          color: isDark ? '#f1f5f9' : '#0f172a',
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: hl.color }}
                        />
                        {hl.name}
                      </span>
                    ))}
                  </span>
                )}
                {ann?.note && (
                  <StickyNote
                    className="w-3.5 h-3.5 inline-block ml-1.5 -mt-0.5 text-amber-500"
                    aria-label="Has verse note"
                  />
                )}
                {ann?.bookmarked && (
                  <Bookmark className="w-3.5 h-3.5 inline-block ml-1.5 -mt-0.5 text-sky-500 fill-sky-500" />
                )}
              </p>

              {/* Inline Verse Action Toolbar */}
              {isSelected && (
                <div className="mt-1.5 mb-2 space-y-2 font-sans text-xs">
                  <div className="inline-flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 shadow-lg">
                    <span className="font-semibold text-slate-500 dark:text-slate-400 pr-1">
                      v{v.verse}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {allHighlighters.length === 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenHighlighterManager(vKey, `${book.name} ${chapter}:${v.verse}`)
                          }
                          title="Create your first custom highlighter"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          Add Highlighter
                        </button>
                      ) : (
                        <>
                          {quickHighlighters.map((hl) => {
                            const isActive = activeHlIds.has(hl.id);
                            const hasLabel = hl.name.trim().length > 0;
                            const labelText = getHighlighterDisplayName(hl);
                            if (!hasLabel) {
                              return (
                                <button
                                  key={hl.id}
                                  type="button"
                                  onClick={() =>
                                    onSetVerseAnnotation(vKey, {
                                      toggleHighlight: hl.id,
                                      textSnapshot: v.text,
                                    })
                                  }
                                  title={`${isActive ? 'Remove' : 'Add'} ${labelText} highlight`}
                                  aria-label={`Toggle ${labelText} highlight on verse ${v.verse}`}
                                  style={{ backgroundColor: hl.color }}
                                  className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${
                                    isActive
                                      ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-[#1e293b]'
                                      : ''
                                  }`}
                                >
                                  {isActive && <Check className="w-3 h-3 text-white drop-shadow" />}
                                </button>
                              );
                            }
                            return (
                              <button
                                key={hl.id}
                                type="button"
                                onClick={() =>
                                  onSetVerseAnnotation(vKey, { toggleHighlight: hl.id })
                                }
                                title={`${isActive ? 'Remove' : 'Add'} ${hl.name}`}
                                aria-label={`Toggle ${hl.name} highlight on verse ${v.verse}`}
                                style={
                                  isActive
                                    ? {
                                        backgroundColor: hexToRgba(hl.color, isDark ? 0.3 : 0.2),
                                        borderColor: hl.color,
                                        color: isDark ? '#f8fafc' : '#0f172a',
                                      }
                                    : undefined
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                                  isActive
                                    ? 'ring-1 ring-white/30'
                                    : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500'
                                }`}
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: hl.color }}
                                />
                                <span className="max-w-[110px] truncate">{hl.name}</span>
                                {isActive && <Check className="w-3 h-3 shrink-0" />}
                              </button>
                            );
                          })}
                          {allHighlighters.length > QUICK_HL_LIMIT && (
                            <button
                              type="button"
                              onClick={() => setShowAllHighlighters((prev) => !prev)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                                showAllHighlighters
                                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                              }`}
                            >
                              More ({allHighlighters.length})
                            </button>
                          )}
                          {activeHls.length > 0 && (
                            <button
                              type="button"
                              onClick={() => onSetVerseAnnotation(vKey, { clearHighlights: true })}
                              title="Clear all highlights on this verse"
                              aria-label={`Clear highlights on verse ${v.verse}`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium text-slate-500 dark:text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            >
                              <X className="w-3 h-3" />
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onOpenHighlighterManager(vKey, `${book.name} ${chapter}:${v.verse}`)
                            }
                            title="Create or manage custom highlighters"
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-medium border border-dashed border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            New
                          </button>
                        </>
                      )}
                    </div>
                    <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseAnnotation(vKey, {
                          bookmarked: !ann?.bookmarked,
                          textSnapshot: v.text,
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-medium transition-colors ${
                        ann?.bookmarked
                          ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${ann?.bookmarked ? 'fill-current' : ''}`} />
                      {ann?.bookmarked ? 'Saved' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingNoteVerse === v.verse) {
                          setEditingNoteVerse(null);
                        } else {
                          setEditingNoteVerse(v.verse);
                          setNoteDraft(ann?.note ?? '');
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-medium transition-colors ${
                        editingNoteVerse === v.verse || ann?.note
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <StickyNote className="w-3.5 h-3.5" />
                      {ann?.note ? 'Edit Note' : 'Note'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyVerse(v.verse, v.text, content.translation)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCrossRefsFor(showRefs ? null : v.verse)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-medium transition-colors ${
                        showRefs
                          ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      Refs
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAddPrayerFromVerse({
                          bookId: book.id,
                          bookName: book.name,
                          chapter,
                          verse: v.verse,
                          text: v.text,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Heart className="w-3.5 h-3.5" />
                      Pray
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVerseCard({
                          reference: `${book.name} ${chapter}:${v.verse}`,
                          text: v.text,
                          translation: content.translation,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      Card
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setStrongsDrawer({
                          open: true,
                          code: null,
                          siblingCodes: [],
                          wordInContext: null,
                          verseContext: {
                            bookId: book.id,
                            bookName: book.name,
                            chapter,
                            verse: v.verse,
                            translation: content.translation,
                            verseText: v.text,
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 transition-colors"
                    >
                      <Languages className="w-3.5 h-3.5" />
                      Word Study
                    </button>
                  </div>

                  {/* Inline Per-Verse Note Editor */}
                  {editingNoteVerse === v.verse && (
                    <div className="p-3 rounded-xl bg-white dark:bg-[#1e293b] border border-amber-500/35 space-y-2 shadow-lg max-w-xl">
                      <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        Verse Note — {book.shortName} {chapter}:{v.verse}
                      </div>
                      <textarea
                        rows={3}
                        autoFocus
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Write a personal note, insight, or cross-thought for this verse..."
                        className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 resize-none"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onSetVerseAnnotation(vKey, {
                                note: noteDraft.trim() || null,
                                textSnapshot: v.text,
                              });
                              setEditingNoteVerse(null);
                              onNotify(noteDraft.trim() ? 'Verse note saved' : 'Verse note cleared');
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
                          >
                            Save Note
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteVerse(null)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                        </div>
                        {ann?.note && (
                          <button
                            type="button"
                            onClick={() => {
                              onSetVerseAnnotation(vKey, { note: null });
                              setNoteDraft('');
                              setEditingNoteVerse(null);
                              onNotify('Verse note cleared');
                            }}
                            className="px-2 py-1 rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Searchable Expanded Highlighter Picker (for 9+ highlighters) */}
                  {showAllHighlighters && allHighlighters.length > QUICK_HL_LIMIT && (
                    <div className="rounded-xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 p-3 space-y-2.5 shadow-lg max-w-xl">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={hlSearch}
                            onChange={(e) => setHlSearch(e.target.value)}
                            placeholder="Search your highlighters..."
                            aria-label="Search highlighters for this verse"
                            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenHighlighterManager(vKey, `${book.name} ${chapter}:${v.verse}`)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 shrink-0"
                        >
                          <Plus className="w-3 h-3" />
                          New
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
                        {filteredPickerHls.length === 0 ? (
                          <span className="text-[11px] text-slate-400 py-1">
                            No highlighters match &ldquo;{hlSearch.trim()}&rdquo;.
                          </span>
                        ) : (
                          filteredPickerHls.map((hl) => {
                            const isActive = activeHlIds.has(hl.id);
                            const labelText = hl.name.trim() || hl.color.toUpperCase();
                            return (
                              <button
                                key={hl.id}
                                type="button"
                                onClick={() =>
                                  onSetVerseAnnotation(vKey, { toggleHighlight: hl.id })
                                }
                                style={
                                  isActive
                                    ? {
                                        backgroundColor: hexToRgba(hl.color, isDark ? 0.3 : 0.2),
                                        borderColor: hl.color,
                                        color: isDark ? '#f8fafc' : '#0f172a',
                                      }
                                    : undefined
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                                  isActive
                                    ? 'ring-1 ring-white/30'
                                    : 'bg-slate-50 dark:bg-[#0f172a] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                                }`}
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: hl.color }}
                                />
                                <span className="max-w-[140px] truncate">{labelText}</span>
                                {isActive && <Check className="w-3 h-3 shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  {/* Expandable Cross-References Card */}
                  {crossRefResult && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0f172a] border border-indigo-500/30 space-y-2 max-w-lg">
                      <div className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                        {crossRefResult.isChapterLevel
                          ? `Related Passages (${book.name})`
                          : `Cross-References for ${book.shortName} ${chapter}:${v.verse}`}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {crossRefResult.refs.map((cr) => (
                          <button
                            key={`${cr.bookId}:${cr.chapter}:${cr.verse}`}
                            type="button"
                            onClick={() => onNavigateChapter(cr.bookId, cr.chapter, cr.verse)}
                            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 hover:border-indigo-500/50 text-slate-700 dark:text-slate-200 transition-colors"
                          >
                            {cr.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {content.copyright && (
          <div className="pt-4 text-[11px] font-sans text-slate-400 dark:text-slate-500 border-t border-slate-200/70 dark:border-slate-800/80">
            {content.copyright}
            {content.source === 'cache' && ' · Cached offline'}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen pb-28 md:pb-16">
      {/* Sticky Reader Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0b0f19]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/90">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 space-y-2">
          {/* Row 1: Back, Book/Chapter Picker, Audio, Type, Complete */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={onBack}
                aria-label="Go back"
                className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <select
                aria-label="Select book"
                value={book.id}
                onChange={(e) => onNavigateChapter(e.target.value, 1, null)}
                className="max-w-[130px] sm:max-w-[180px] px-2.5 py-1.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                <optgroup label="Old Testament">
                  {BIBLE_BOOKS.filter((b) => b.testament === 'OT').map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="New Testament">
                  {BIBLE_BOOKS.filter((b) => b.testament === 'NT').map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </optgroup>
              </select>

              <select
                aria-label="Select chapter"
                value={chapter}
                onChange={(e) => onNavigateChapter(book.id, Number(e.target.value), null)}
                className="w-[64px] px-2 py-1.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 tabular-nums"
              >
                {Array.from({ length: book.chapters }, (_, i) => i + 1).map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Listen / Audio Toggle */}
              <button
                type="button"
                onClick={() => setShowAudio((s) => !s)}
                aria-label="Listen to chapter"
                title="Listen to chapter"
                className={`p-2 rounded-xl border transition-colors ${
                  showAudio
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Headphones className="w-4 h-4" />
              </button>

              {/* Typography Popover Toggle */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowTypeMenu((s) => !s)}
                  aria-label="Text settings"
                  title="Font & size"
                  className={`p-2 rounded-xl border transition-colors ${
                    showTypeMenu
                      ? 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Type className="w-4 h-4" />
                </button>

                {showTypeMenu && (
                  <div className="absolute right-0 mt-2 w-56 p-3.5 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 shadow-xl space-y-3 z-40">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                        Font Family
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['serif', 'sans'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => onUpdatePreferences({ fontFamily: f })}
                            className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              f === 'serif' ? 'font-serif' : 'font-sans'
                            } ${
                              preferences.fontFamily === f
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-slate-50 dark:bg-[#0f172a] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {f === 'serif' ? 'Serif' : 'Sans-serif'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                        Text Size
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {([
                          { id: 'sm', label: 'S' },
                          { id: 'md', label: 'M' },
                          { id: 'lg', label: 'L' },
                          { id: 'xl', label: 'XL' },
                        ] as { id: FontSize; label: string }[]).map((sz) => (
                          <button
                            key={sz.id}
                            type="button"
                            onClick={() => onUpdatePreferences({ fontSize: sz.id })}
                            className={`py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                              preferences.fontSize === sz.id
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-slate-50 dark:bg-[#0f172a] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {sz.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
                      <button
                        type="button"
                        onClick={() => onUpdatePreferences({ redLettersEnabled: !redLettersOn })}
                        className="w-full flex items-center justify-between gap-2 py-1 text-left"
                      >
                        <div>
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            Red Letters
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            Words of Jesus in red
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                            redLettersOn
                              ? 'bg-rose-500/20 text-red-700 dark:text-rose-300 ring-1 ring-rose-500/35'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {redLettersOn ? 'On' : 'Off'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Prominent Top Mark Chapter Complete Button */}
              <button
                type="button"
                onClick={() => onToggleChapterComplete(book.id, chapter)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  chapterProgress.completed
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/35'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                }`}
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span className="hidden sm:inline">
                  {chapterProgress.completed ? 'Completed' : 'Mark Complete'}
                </span>
              </button>
            </div>
          </div>

          {/* Row 2: One-Click Translation Switcher + Compare Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-[#1e293b] border border-slate-200/80 dark:border-slate-700/80 overflow-x-auto no-scrollbar max-w-full">
              {availableTranslations.map((tr) => {
                const active = preferences.translation === tr.code;
                return (
                  <button
                    key={tr.code}
                    type="button"
                    onClick={() => onUpdatePreferences({ translation: tr.code })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shrink-0 ${
                      active
                        ? 'bg-white dark:bg-emerald-600 text-emerald-700 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {tr.code}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdatePreferences({ strongsEnabled: !preferences.strongsEnabled })
                }
                title="Toggle Strong's Hebrew & Greek word tags"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border transition-colors ${
                  preferences.strongsEnabled
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                    : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                Strong’s
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdatePreferences({ compareEnabled: !preferences.compareEnabled })
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border transition-colors ${
                  preferences.compareEnabled
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300'
                    : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                Compare
              </button>

              {preferences.compareEnabled && (
                <>
                  <select
                    aria-label="Comparison translation"
                    value={preferences.compareTranslation}
                    onChange={(e) =>
                      onUpdatePreferences({
                        compareTranslation: e.target.value as TranslationCode,
                      })
                    }
                    className="px-2 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                  >
                    {availableTranslations.map((tr) => (
                      <option key={tr.code} value={tr.code}>
                        vs {tr.code}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({
                        compareLayout:
                          preferences.compareLayout === 'split' ? 'interleaved' : 'split',
                      })
                    }
                    className="hidden sm:inline-flex px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                  >
                    {preferences.compareLayout === 'split' ? 'Split View' : 'Verse-by-Verse'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Audio Player Bar */}
        {showAudio && (
          <AudioPlayerBar
            bookId={book.id}
            bookName={book.name}
            chapter={chapter}
            translation={preferences.translation}
            verses={primaryContent?.verses ?? []}
            hasNextChapter={Boolean(nextRef)}
            onChapterEnded={() => {
              if (nextRef) onNavigateChapter(nextRef.bookId, nextRef.chapter, null);
            }}
            onActiveVerseChange={setActiveSpokenVerse}
            onSwitchToEsv={() => onUpdatePreferences({ translation: 'ESV' })}
            canUseEsvAudio={availableTranslations.some((t) => t.code === 'ESV')}
            onClose={() => setShowAudio(false)}
          />
        )}
      </header>

      {/* Main Reading Canvas */}
      <main
        className={`mx-auto px-5 sm:px-8 pt-8 sm:pt-10 ${
          preferences.compareEnabled && preferences.compareLayout === 'split'
            ? 'max-w-6xl'
            : 'max-w-3xl'
        }`}
      >
        <div className="mb-7 sm:mb-9">
          <div className="text-xs font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            {book.testament === 'OT' ? 'Old Testament' : 'New Testament'} · {book.category}
          </div>
          <h1 className={`text-3xl sm:text-4xl font-semibold text-slate-900 dark:text-slate-50 mt-1.5 ${fontClass}`}>
            {book.name} {chapter}
          </h1>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
            Tap any verse to highlight, save, view cross-references, word study, pray, or create a shareable card
          </p>
        </div>

        {preferences.strongsEnabled &&
          preferences.translation !== 'KJV' &&
          preferences.translation !== 'ASV' && (
            <div className="mb-6 px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <span>
                Inline Strong’s tags appear in <strong>KJV</strong> &amp; <strong>ASV</strong>. In{' '}
                <strong>{preferences.translation}</strong>, tap any verse → <strong>Word Study</strong>{' '}
                to inspect Hebrew/Greek definitions.
              </span>
              <button
                type="button"
                onClick={() => onUpdatePreferences({ translation: 'KJV' })}
                className="px-3 py-1 rounded-lg font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shrink-0"
              >
                Switch to KJV
              </button>
            </div>
          )}

        {preferences.strongsEnabled &&
          (preferences.translation === 'KJV' || preferences.translation === 'ASV') &&
          loadingStrongs &&
          !strongsVerseMap && (
            <div className="mb-5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading Strong’s word tags…
            </div>
          )}

        {!preferences.compareEnabled ? (
          primaryContent ? (
            renderVerseColumn(primaryContent, loadingPrimary, true)
          ) : (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
              <span className="text-sm">Loading scripture…</span>
            </div>
          )
        ) : preferences.compareLayout === 'split' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-10">
            <section className="space-y-4">
              <div className="pb-2 border-b border-emerald-500/30 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {preferences.translation}
                </span>
                <span className="text-[11px] text-slate-400">
                  {availableTranslations.find((t) => t.code === preferences.translation)?.name}
                </span>
              </div>
              {primaryContent ? (
                renderVerseColumn(primaryContent, loadingPrimary, true)
              ) : (
                <div className="py-10 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
                </div>
              )}
            </section>

            <section className="space-y-4">
              <div className="pb-2 border-b border-sky-500/30 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  {preferences.compareTranslation}
                </span>
                <span className="text-[11px] text-slate-400">
                  {availableTranslations.find((t) => t.code === preferences.compareTranslation)?.name}
                </span>
              </div>
              {secondaryContent ? (
                renderVerseColumn(secondaryContent, loadingSecondary, false)
              ) : (
                <div className="py-10 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-sky-500" />
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            {loadingPrimary || loadingSecondary ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
                <span className="text-sm">Loading comparison…</span>
              </div>
            ) : (
              <>
                {primaryContent && primaryContent.verses.length === 0 && renderFallbackState(primaryContent)}
                {secondaryContent && secondaryContent.verses.length === 0 && renderFallbackState(secondaryContent)}
                {mergedVerseNumbers.map((verseNum) => {
                  const pVerse = primaryVerseMap.get(verseNum);
                  const sVerse = secondaryVerseMap.get(verseNum);
                  const interKey = verseKey(book.id, chapter, verseNum);
                  const interHls = resolveVerseHighlighters(annotations[interKey], allHighlighters);
                  const interHlStyle = getVerseHighlightStyle(interHls, isDark);
                  return (
                    <div
                      key={verseNum}
                      data-verse={verseNum}
                      className="rounded-2xl bg-white/70 dark:bg-[#1e293b]/60 border border-slate-200/80 dark:border-slate-700/60 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-400 tabular-nums">
                          Verse {verseNum}
                        </span>
                        {interHls.length > 0 && (
                          <span className="inline-flex flex-wrap items-center gap-1">
                            {interHls.map((hl) => {
                              const hasLabel = hl.name.trim().length > 0;
                              if (!hasLabel) {
                                return (
                                  <span
                                    key={hl.id}
                                    title={hl.color.toUpperCase()}
                                    className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/20"
                                    style={{ backgroundColor: hl.color }}
                                  />
                                );
                              }
                              return (
                                <span
                                  key={hl.id}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border leading-none"
                                  style={{
                                    backgroundColor: hexToRgba(hl.color, isDark ? 0.22 : 0.14),
                                    borderColor: hexToRgba(hl.color, 0.45),
                                    color: isDark ? '#f1f5f9' : '#0f172a',
                                  }}
                                >
                                  <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: hl.color }}
                                  />
                                  {hl.name}
                                </span>
                              );
                            })}
                          </span>
                        )}
                      </div>
                      {pVerse && (
                        <div
                          style={interHlStyle}
                          className={`${fontClass} ${sizeClass} text-slate-800 dark:text-slate-100 ${
                            interHls.length > 0 ? 'rounded-lg px-2.5 py-1 pl-3.5 -mx-1' : ''
                          }`}
                        >
                          <span className="inline-block font-sans text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 mr-2 align-middle">
                            {preferences.translation}
                          </span>
                          {renderVerseSpans(pVerse)}
                        </div>
                      )}
                      {sVerse && (
                        <div className={`${fontClass} ${sizeClass} text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200/60 dark:border-slate-700/50`}>
                          <span className="inline-block font-sans text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 mr-2 align-middle">
                            {preferences.compareTranslation}
                          </span>
                          {renderVerseSpans(sVerse)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>
        )}

        {/* Reflection & Bottom Complete */}
        <section className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Personal Reflection — {book.name} {chapter}
              </h2>
              <input
                type="date"
                aria-label="Date read"
                value={chapterProgress.dateRead ?? ''}
                onChange={(e) =>
                  onUpdateChapterDetails(book.id, chapter, {
                    dateRead: e.target.value || undefined,
                  })
                }
                className="px-2.5 py-1 rounded-lg text-xs bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              />
            </div>
            <textarea
              rows={3}
              value={chapterProgress.note ?? ''}
              onChange={(e) =>
                onUpdateChapterDetails(book.id, chapter, {
                  note: e.target.value,
                })
              }
              placeholder="Save a brief thought, prayer, or takeaway from this chapter..."
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 resize-y"
            />
            <div className="text-[11px] text-slate-400">
              Notes save automatically for {chapterKey(book.id, chapter)}.
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => onToggleChapterComplete(book.id, chapter)}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-semibold transition-all ${
                chapterProgress.completed
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/20'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20'
              }`}
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              {chapterProgress.completed
                ? `${book.name} ${chapter} Completed`
                : `Mark ${book.name} ${chapter} Complete`}
            </button>

            {nextRef && (
              <button
                type="button"
                onClick={() => onNavigateChapter(nextRef.bookId, nextRef.chapter, null)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-semibold bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-emerald-500/40 transition-colors"
              >
                Next: {nextRef.bookName} {nextRef.chapter}
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </section>
      </main>

      {/* Floating Previous / Next Chapter Buttons */}
      <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-20 flex items-center gap-2">
        <button
          type="button"
          disabled={!prevRef}
          onClick={() => prevRef && onNavigateChapter(prevRef.bookId, prevRef.chapter, null)}
          aria-label={prevRef ? `Previous chapter: ${prevRef.bookName} ${prevRef.chapter}` : 'No previous chapter'}
          className="w-11 h-11 rounded-full flex items-center justify-center bg-white/95 dark:bg-[#1e293b]/95 backdrop-blur border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-lg hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 disabled:opacity-35 disabled:pointer-events-none transition-all"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          disabled={!nextRef}
          onClick={() => nextRef && onNavigateChapter(nextRef.bookId, nextRef.chapter, null)}
          aria-label={nextRef ? `Next chapter: ${nextRef.bookName} ${nextRef.chapter}` : 'No next chapter'}
          className="w-11 h-11 rounded-full flex items-center justify-center bg-white/95 dark:bg-[#1e293b]/95 backdrop-blur border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-lg hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 disabled:opacity-35 disabled:pointer-events-none transition-all"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <StrongsDrawer
        isOpen={strongsDrawer.open}
        onClose={() => setStrongsDrawer((prev) => ({ ...prev, open: false }))}
        initialCode={strongsDrawer.code}
        initialSiblingCodes={strongsDrawer.siblingCodes}
        wordInContext={strongsDrawer.wordInContext}
        verseContext={strongsDrawer.verseContext}
        onSearchWord={onSearchWord}
      />
    </div>
  );
};
