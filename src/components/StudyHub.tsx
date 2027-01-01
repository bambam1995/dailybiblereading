import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Heart,
  Highlighter,
  Languages,
  Loader2,
  Plus,
  Search,
  StickyNote,
  Sunrise,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { getBookById, parseChapterKey } from '../data/bibleBooks';
import {
  getAllHighlighters,
  getHighlighterDisplayName,
  hexToRgba,
  resolveVerseHighlighters,
} from '../data/highlighters';
import { searchScripture } from '../services/bibleApi';
import { lookupStrongs } from '../services/strongsApi';
import type { CloudUser } from '../services/cloudSync';
import type {
  ApostolicStudyProgress,
  AppPreferences,
  ChapterProgress,
  DevotionalProgress,
  FamilyGroup,
  FamilyMemberProgress,
  FamilyPrayerItem,
  HighlightColor,
  PrayerItem,
  SearchHit,
  StrongsEntry,
  TranslationCode,
  TranslationMeta,
  VerseAnnotation,
} from '../types/bible';
import { PROFILE_COLOR_STYLES } from './ProfileSwitcher';
import { ApostolicStudies } from './ApostolicStudies';
import { DailyDevotionalCard } from './DailyDevotionalCard';
import type { YearlyStats } from '../utils/dateStats';

type StudyTab = 'devotional' | 'studies' | 'search' | 'strongs' | 'highlights' | 'notes' | 'prayers';

const STRONGS_STARTERS: { code: string; label: string }[] = [
  { code: 'G26', label: 'Agape' },
  { code: 'H7462', label: 'Shepherd' },
  { code: 'H7965', label: 'Shalom' },
  { code: 'G5485', label: 'Grace' },
  { code: 'H2617', label: 'Chesed' },
  { code: 'G4102', label: 'Faith' },
];

interface StudyHubProps {
  preferences: AppPreferences;
  availableTranslations: TranslationMeta[];
  chapters: Record<string, ChapterProgress>;
  annotations: Record<string, VerseAnnotation>;
  prayers: PrayerItem[];
  initialSearch?: { query: string; nonce: number } | null;
  onOpenPassage: (bookId: string, chapter: number, verse?: number) => void;
  onUpdateChapterNote: (bookId: string, chapter: number, note: string) => void;
  onSetVerseAnnotation: (
    key: string,
    updates: {
      toggleHighlight?: HighlightColor;
      clearHighlights?: boolean;
      bookmarked?: boolean;
      note?: string | null;
      textSnapshot?: string;
    }
  ) => void;
  onOpenHighlighterManager: () => void;
  onRemoveAnnotation: (key: string) => void;
  onAddPrayer: (prayer: Omit<PrayerItem, 'id' | 'createdAt' | 'status'>) => void;
  onTogglePrayerAnswered: (id: string) => void;
  onDeletePrayer: (id: string) => void;
  onNotify: (msg: string) => void;
  cloudUser?: CloudUser | null;
  familyGroup?: FamilyGroup | null;
  familyMembers?: FamilyMemberProgress[];
  familyPrayers?: FamilyPrayerItem[];
  initialStudyTab?: { tab: StudyTab; prayerScope?: 'personal' | 'family'; nonce: number } | null;
  onAddFamilyPrayer?: (prayer: { title: string; body: string }) => void;
  onToggleFamilyPrayerAnswered?: (prayer: FamilyPrayerItem) => void;
  onToggleFamilyPrayerPrayed?: (prayer: FamilyPrayerItem) => void;
  onDeleteFamilyPrayer?: (prayerId: string) => void;
  activeProfileId?: string;
  studyProgress?: ApostolicStudyProgress;
  onUpdateStudyProgress?: (next: ApostolicStudyProgress) => void;
  devotionalProgress?: DevotionalProgress;
  onUpdateDevotionalProgress?: (next: DevotionalProgress) => void;
  onStudyProgressChange?: (completedCount: number) => void;
  yearlyStats: YearlyStats;
  lastOpened: { bookId: string; chapter: number };
}

export const StudyHub: React.FC<StudyHubProps> = ({
  preferences,
  availableTranslations,
  chapters,
  annotations,
  prayers,
  initialSearch,
  onOpenPassage,
  onUpdateChapterNote,
  onSetVerseAnnotation,
  onOpenHighlighterManager,
  onRemoveAnnotation,
  onAddPrayer,
  onTogglePrayerAnswered,
  onDeletePrayer,
  onNotify,
  cloudUser = null,
  familyGroup = null,
  familyMembers = [],
  familyPrayers = [],
  initialStudyTab = null,
  onAddFamilyPrayer,
  onToggleFamilyPrayerAnswered,
  onToggleFamilyPrayerPrayed,
  onDeleteFamilyPrayer,
  activeProfileId = 'default',
  studyProgress,
  onUpdateStudyProgress,
  devotionalProgress,
  onUpdateDevotionalProgress,
  onStudyProgressChange,
  yearlyStats,
  lastOpened,
}) => {
  const [tab, setTab] = useState<StudyTab>('search');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchTranslation, setSearchTranslation] = useState<TranslationCode>(() => {
    if (availableTranslations.some((t) => t.code === preferences.translation)) {
      return preferences.translation;
    }
    return availableTranslations[0]?.code ?? 'BSB';
  });
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchHit[] | null>(null);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchPage, setSearchPage] = useState(1);
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [activeSearchTr, setActiveSearchTr] = useState<TranslationCode>(searchTranslation);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [searchedTr, setSearchedTr] = useState<TranslationCode>(searchTranslation);
  const searchTopRef = useRef<HTMLDivElement | null>(null);

  // Highlights filter
  const isDark = preferences.theme === 'dark';
  const allHighlighters = useMemo(
    () => getAllHighlighters(preferences.customHighlighters),
    [preferences.customHighlighters]
  );
  const [annFilter, setAnnFilter] = useState<string>('all');
  const [annQuery, setAnnQuery] = useState('');
  const [showAllFilterHls, setShowAllFilterHls] = useState(false);

  // Notes edit state
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);

  // Prayer form state
  const [prayerScope, setPrayerScope] = useState<'personal' | 'family'>('personal');
  const [shareWithFamily, setShareWithFamily] = useState(false);
  const [prayerFilter, setPrayerFilter] = useState<'active' | 'answered' | 'all'>('active');
  const [prayerTitle, setPrayerTitle] = useState('');
  const [prayerBody, setPrayerBody] = useState('');

  // Strong's Lexicon state
  const [strongsQuery, setStrongsQuery] = useState('');
  const [strongsLoading, setStrongsLoading] = useState(false);
  const [strongsResults, setStrongsResults] = useState<StrongsEntry[] | null>(null);
  const [strongsHistory, setStrongsHistory] = useState<string[]>([]);

  const SEARCH_PAGE_SIZE = 25;

  const executeBibleSearch = async (
    queryText: string,
    page: number = 1,
    translationOverride?: TranslationCode
  ) => {
    const clean = queryText.trim();
    if (!clean) return;
    const tr = translationOverride ?? searchTranslation;
    setSearching(true);
    setSearchMessage(null);
    try {
      const res = await searchScripture(tr, clean, preferences.apiKeys, SEARCH_PAGE_SIZE, page);
      setSearchResults(res.hits);
      setSearchTotal(res.total);
      setSearchPage(res.page || page);
      setActiveSearchQuery(clean);
      setActiveSearchTr(tr);
      setSearchedTr(res.searchedTranslation);
      if (res.message) setSearchMessage(res.message);
      if (page !== searchPage || page > 1) {
        searchTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      setSearchResults([]);
      setSearchTotal(0);
      setSearchPage(1);
      setSearchMessage(err instanceof Error ? err.message : 'Unable to search scripture.');
    } finally {
      setSearching(false);
    }
  };

  const totalSearchPages = Math.max(1, Math.ceil(searchTotal / SEARCH_PAGE_SIZE));
  const searchRangeStart =
    searchResults && searchResults.length > 0 ? (searchPage - 1) * SEARCH_PAGE_SIZE + 1 : 0;
  const searchRangeEnd =
    searchResults && searchResults.length > 0
      ? (searchPage - 1) * SEARCH_PAGE_SIZE + searchResults.length
      : 0;

  useEffect(() => {
    if (!initialSearch || !initialSearch.query.trim()) return;
    setTab('search');
    setSearchQuery(initialSearch.query);
    executeBibleSearch(initialSearch.query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSearch?.nonce]);

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeBibleSearch(searchQuery);
  };

  const runStrongsLookup = async (rawQuery: string, pushHistory = true) => {
    const q = rawQuery.trim();
    if (!q) return;
    setStrongsQuery(q);
    if (pushHistory) {
      setStrongsHistory((prev) => {
        if (prev[prev.length - 1]?.toUpperCase() === q.toUpperCase()) return prev;
        return [...prev.slice(-14), q];
      });
    }
    setStrongsLoading(true);
    try {
      const entries = await lookupStrongs(q);
      setStrongsResults(entries);
    } catch {
      setStrongsResults([]);
    } finally {
      setStrongsLoading(false);
    }
  };

  const handleStrongsBack = () => {
    if (strongsHistory.length <= 1) return;
    const nextHist = strongsHistory.slice(0, -1);
    const prevQ = nextHist[nextHist.length - 1];
    setStrongsHistory(nextHist);
    if (prevQ) runStrongsLookup(prevQ, false);
  };

  const handleSearchFromStrongs = (entry: StrongsEntry) => {
    const candidate = (entry.shortDefinition.split(',')[0] || entry.transliteration || '')
      .replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')
      .trim();
    if (!candidate) return;
    setTab('search');
    setSearchQuery(candidate);
    executeBibleSearch(candidate);
  };

  const hasMultiHighlightVerse = useMemo(() => {
    return Object.values(annotations).some(
      (ann) => resolveVerseHighlighters(ann, allHighlighters).length > 1
    );
  }, [annotations, allHighlighters]);

  const hasVerseNotes = useMemo(() => {
    return Object.values(annotations).some((ann) => Boolean(ann.note && ann.note.trim()));
  }, [annotations]);

  const annotationItems = useMemo(() => {
    const q = annQuery.trim().toLowerCase();
    return Object.entries(annotations)
      .map(([key, ann]) => {
        const [bookId, chStr, vStr] = key.split(':');
        const book = getBookById(bookId);
        if (!book) return null;
        const activeHls = resolveVerseHighlighters(ann, allHighlighters);
        return {
          key,
          bookId: book.id,
          bookName: book.name,
          chapter: Number(chStr),
          verse: Number(vStr),
          label: `${book.name} ${chStr}:${vStr}`,
          activeHls,
          ...ann,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .filter((item) => {
        if (annFilter === 'bookmarked' && !item.bookmarked) return false;
        if (annFilter === 'multi' && item.activeHls.length <= 1) return false;
        if (annFilter === 'notes' && !(item.note && item.note.trim())) return false;
        if (
          annFilter !== 'all' &&
          annFilter !== 'bookmarked' &&
          annFilter !== 'multi' &&
          annFilter !== 'notes' &&
          !item.activeHls.some((h) => h.id === annFilter)
        ) {
          return false;
        }
        if (q) {
          const matchesLabel = item.label.toLowerCase().includes(q);
          const matchesText = Boolean(item.textSnapshot && item.textSnapshot.toLowerCase().includes(q));
          const matchesNote = Boolean(item.note && item.note.toLowerCase().includes(q));
          const matchesHl = item.activeHls.some(
            (h) => h.name.toLowerCase().includes(q) || h.color.toLowerCase().includes(q)
          );
          return matchesLabel || matchesHl || matchesText || matchesNote;
        }
        return true;
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [annotations, allHighlighters, annFilter, annQuery]);

  const verseNoteItems = useMemo(() => {
    return Object.entries(annotations)
      .filter(([, ann]) => Boolean(ann.note && ann.note.trim()))
      .map(([key, ann]) => {
        const [bookId, chStr, vStr] = key.split(':');
        const book = getBookById(bookId);
        if (!book) return null;
        return {
          key,
          bookId: book.id,
          bookName: book.name,
          chapter: Number(chStr),
          verse: Number(vStr),
          note: ann.note!.trim(),
          textSnapshot: ann.textSnapshot,
          updatedAt: ann.updatedAt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [annotations]);

  const reflectionItems = useMemo(() => {
    return Object.entries(chapters)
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
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => (b.dateRead || '').localeCompare(a.dateRead || ''));
  }, [chapters]);

  useEffect(() => {
    if (!initialStudyTab) return;
    setTab(initialStudyTab.tab);
    if (initialStudyTab.prayerScope) {
      setPrayerScope(initialStudyTab.prayerScope);
      setShareWithFamily(initialStudyTab.prayerScope === 'family');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialStudyTab?.nonce]);

  useEffect(() => {
    if (!familyGroup && prayerScope === 'family') {
      setPrayerScope('personal');
      setShareWithFamily(false);
    }
  }, [familyGroup, prayerScope]);

  const filteredPrayers = useMemo(() => {
    return prayers
      .filter((p) => (prayerFilter === 'all' ? true : p.status === prayerFilter))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [prayers, prayerFilter]);

  const filteredFamilyPrayers = useMemo(() => {
    return familyPrayers
      .filter((p) => (prayerFilter === 'all' ? true : p.status === prayerFilter))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [familyPrayers, prayerFilter]);

  const handlePrayerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prayerTitle.trim()) return;
    if (familyGroup && shareWithFamily && onAddFamilyPrayer) {
      onAddFamilyPrayer({ title: prayerTitle.trim(), body: prayerBody.trim() });
      setPrayerScope('family');
    } else {
      onAddPrayer({ title: prayerTitle.trim(), body: prayerBody.trim() });
      onNotify('Added to Prayer Journal');
    }
    setPrayerTitle('');
    setPrayerBody('');
  };

  const tabs: { id: StudyTab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[] = [
    { id: 'devotional', label: 'Devotional', icon: Sunrise },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'studies', label: 'Studies', icon: BookOpenCheck },
    { id: 'strongs', label: "Strong's", icon: Languages },
    { id: 'highlights', label: 'Highlights', icon: Highlighter, count: Object.keys(annotations).length },
    { id: 'notes', label: 'Reflections', icon: FileText, count: reflectionItems.length + verseNoteItems.length },
    {
      id: 'prayers',
      label: 'Prayers',
      icon: Heart,
      count:
        prayers.filter((p) => p.status === 'active').length +
        familyPrayers.filter((p) => p.status === 'active').length,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-5">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Study &amp; Journal
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Search across Scripture, revisit highlights &amp; reflections, and track answered prayers.
        </p>
      </header>

      {/* Sub-tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {tabs.map(({ id, label, icon: Icon, count }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
                active
                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                  : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
              {typeof count === 'number' && count > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB: DAILY APOSTOLIC DEVOTIONAL */}
      {tab === 'devotional' && (
        <DailyDevotionalCard
          variant="full"
          plan={preferences.plan}
          yearlyStats={yearlyStats}
          chapters={chapters}
          lastOpened={lastOpened}
          catchUp={preferences.catchUp}
          activeProfileId={activeProfileId}
          devotionalProgress={devotionalProgress}
          onUpdateDevotionalProgress={onUpdateDevotionalProgress}
          onOpenPassage={onOpenPassage}
          onAddPrayer={onAddPrayer}
          onNotify={onNotify}
        />
      )}

      {/* TAB: APOSTOLIC ONENESS BIBLE STUDIES */}
      {tab === 'studies' && (
        <ApostolicStudies
          preferences={preferences}
          activeProfileId={activeProfileId}
          studyProgress={studyProgress}
          onUpdateStudyProgress={onUpdateStudyProgress}
          onOpenPassage={onOpenPassage}
          onLookupStrongs={(code) => {
            setTab('strongs');
            runStrongsLookup(code);
          }}
          onProgressChange={onStudyProgressChange}
          onNotify={onNotify}
        />
      )}

      {/* TAB 1: KEYWORD SEARCH */}
      {tab === 'search' && (
        <section className="space-y-4">
          <form onSubmit={handleRunSearch} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder='Search any word or phrase (e.g., "shepherd", "peace", "born again")...'
                className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Search translation"
                value={searchTranslation}
                onChange={(e) => setSearchTranslation(e.target.value as TranslationCode)}
                className="px-3.5 py-3 rounded-2xl text-sm font-semibold bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100"
              >
                {availableTranslations.map((tr) => (
                  <option key={tr.code} value={tr.code}>
                    {tr.code}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={searching || !searchQuery.trim()}
                className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 transition-colors"
              >
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Search
              </button>
            </div>
          </form>

          {searchMessage && (
            <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200">
              {searchMessage}
            </div>
          )}

          {searchResults !== null && (
            <div ref={searchTopRef} className="space-y-3 scroll-mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {searchTotal > 0 ? (
                    <>
                      Showing <strong>{searchRangeStart}–{searchRangeEnd}</strong> of{' '}
                      <strong>{searchTotal.toLocaleString()}</strong> result
                      {searchTotal === 1 ? '' : 's'} in <strong>{searchedTr}</strong>
                    </>
                  ) : (
                    <>
                      0 results in <strong>{searchedTr}</strong>
                    </>
                  )}
                </span>

                {totalSearchPages > 1 && (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={searching || searchPage <= 1}
                      onClick={() =>
                        executeBibleSearch(activeSearchQuery || searchQuery, searchPage - 1, activeSearchTr)
                      }
                      aria-label="Previous search results page"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1e293b] text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>
                    <span className="px-2 tabular-nums font-medium text-slate-600 dark:text-slate-300">
                      Page {searchPage} of {totalSearchPages}
                    </span>
                    <button
                      type="button"
                      disabled={searching || searchPage >= totalSearchPages}
                      onClick={() =>
                        executeBibleSearch(activeSearchQuery || searchQuery, searchPage + 1, activeSearchTr)
                      }
                      aria-label="Next search results page"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1e293b] text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {searchResults.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No verses matched “{searchQuery}”. Try a shorter word or another translation.
                </div>
              ) : (
                <>
                  <div className="space-y-2.5">
                    {searchResults.map((hit, idx) => (
                      <button
                        key={`${hit.bookId}:${hit.chapter}:${hit.verse ?? idx}`}
                        type="button"
                        onClick={() => onOpenPassage(hit.bookId, hit.chapter, hit.verse)}
                        className="w-full text-left p-4 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 hover:border-emerald-500/40 transition-colors group"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                            {hit.reference}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 group-hover:text-emerald-500">
                            Open <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                        <p className="font-serif text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                          {hit.text}
                        </p>
                      </button>
                    ))}
                  </div>

                  {totalSearchPages > 1 && (
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={searching || searchPage <= 1}
                        onClick={() =>
                          executeBibleSearch(activeSearchQuery || searchQuery, searchPage - 1, activeSearchTr)
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Previous Page
                      </button>

                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        Page <strong className="text-slate-800 dark:text-slate-200">{searchPage}</strong> of{' '}
                        <strong className="text-slate-800 dark:text-slate-200">{totalSearchPages}</strong>
                      </span>

                      <button
                        type="button"
                        disabled={searching || searchPage >= totalSearchPages}
                        onClick={() =>
                          executeBibleSearch(activeSearchQuery || searchQuery, searchPage + 1, activeSearchTr)
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      >
                        Next Page
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {searchResults === null && !searching && (
            <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center space-y-2">
              <Search className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Search the entire Bible in seconds
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Search across all 66 books in seconds. Tap any result to jump straight to that verse in the Reader.
              </p>
            </div>
          )}
        </section>
      )}

      {/* TAB: STRONG'S LEXICON */}
      {tab === 'strongs' && (
        <section className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runStrongsLookup(strongsQuery);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Languages className="w-4 h-4 text-amber-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={strongsQuery}
                onChange={(e) => setStrongsQuery(e.target.value)}
                placeholder='Enter Strong’s number (e.g., "G26", "H7462") or word ("grace", "shepherd")...'
                className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>

            <div className="flex items-center gap-2">
              {strongsHistory.length > 1 && (
                <button
                  type="button"
                  onClick={handleStrongsBack}
                  className="px-3.5 py-3 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
              )}
              <button
                type="submit"
                disabled={strongsLoading || !strongsQuery.trim()}
                className="px-5 py-3 rounded-2xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 transition-colors"
              >
                {strongsLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                Look Up
              </button>
            </div>
          </form>

          {/* Starter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
              Popular words:
            </span>
            {STRONGS_STARTERS.map((s) => (
              <button
                key={s.code}
                type="button"
                onClick={() => runStrongsLookup(s.code)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-colors ${
                  s.code.startsWith('H')
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                    : 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20'
                }`}
              >
                {s.code} · {s.label}
              </button>
            ))}
          </div>

          {strongsLoading && (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
              <span className="text-xs">Searching BDB / Thayer lexicon…</span>
            </div>
          )}

          {!strongsLoading && strongsResults !== null && strongsResults.length === 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No lexicon entries found for “{strongsQuery}”. Try a Strong’s number like <strong>G26</strong> or <strong>H7462</strong>, or a single English word.
            </div>
          )}

          {!strongsLoading && strongsResults && strongsResults.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Showing {strongsResults.length} lexicon {strongsResults.length === 1 ? 'entry' : 'entries'}
              </div>
              {strongsResults.map((entry) => {
                const isHebrew = entry.language === 'Hebrew';
                return (
                  <article
                    key={entry.code}
                    className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold ${
                            isHebrew
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                              : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                          }`}
                        >
                          {entry.code} · {entry.language}
                        </span>
                        {entry.partOfSpeech && (
                          <span className="px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {entry.partOfSpeech}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSearchFromStrongs(entry)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                      >
                        <Search className="w-3.5 h-3.5" />
                        Search Bible
                      </button>
                    </div>

                    <div className="space-y-1">
                      {entry.lexeme && (
                        <div
                          dir={isHebrew ? 'rtl' : 'ltr'}
                          className={`text-3xl font-serif font-semibold text-slate-900 dark:text-slate-50 ${
                            isHebrew ? 'text-right sm:text-left' : ''
                          }`}
                        >
                          {entry.lexeme}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                        {entry.transliteration && (
                          <span className="font-semibold italic text-slate-700 dark:text-slate-200">
                            {entry.transliteration}
                          </span>
                        )}
                        {entry.pronunciation && (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                            <Volume2 className="w-3.5 h-3.5" />
                            {entry.pronunciation}
                          </span>
                        )}
                      </div>
                      {entry.shortDefinition && (
                        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          Gloss: {entry.shortDefinition}
                        </p>
                      )}
                    </div>

                    {entry.outline.length > 0 ? (
                      <div className="space-y-1 text-sm text-slate-700 dark:text-slate-200 leading-relaxed pt-3 border-t border-slate-200/80 dark:border-slate-700/70">
                        {entry.outline.map((item, idx) => (
                          <div
                            key={idx}
                            style={{ paddingLeft: `${item.level * 14}px` }}
                            className={item.level === 0 ? 'font-medium' : 'text-slate-600 dark:text-slate-300 text-[13px]'}
                          >
                            {item.level > 0 && (
                              <span className="text-slate-400 mr-1.5 select-none">•</span>
                            )}
                            {item.text}
                          </div>
                        ))}
                      </div>
                    ) : entry.rawFallback ? (
                      <p className="text-sm text-slate-600 dark:text-slate-300 pt-3 border-t border-slate-200/80 dark:border-slate-700/70">
                        {entry.rawFallback}
                      </p>
                    ) : null}

                    {entry.strongsSummary && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0f172a]/80 border border-slate-200/80 dark:border-slate-700/70 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        <strong className="text-slate-800 dark:text-slate-100">Strong’s: </strong>
                        {entry.strongsSummary}
                      </div>
                    )}

                    {(entry.origin || entry.relatedCodes.length > 0) && (
                      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center gap-2">
                        {entry.origin && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {entry.origin}
                          </span>
                        )}
                        {entry.relatedCodes.map((rc) => (
                          <button
                            key={rc}
                            type="button"
                            onClick={() => runStrongsLookup(rc)}
                            className={`px-2 py-0.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                              rc.startsWith('H')
                                ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                                : 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20'
                            }`}
                          >
                            {rc} →
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {strongsResults === null && !strongsLoading && (
            <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center space-y-2">
              <Languages className="w-7 h-7 text-amber-400/70 mx-auto" />
              <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Explore Hebrew &amp; Greek Word Meanings
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Look up any Strong’s number (like <strong>G26</strong> or <strong>H7462</strong>) or English keyword with zero API keys required.
              </p>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: HIGHLIGHTS & BOOKMARKS */}
      {tab === 'highlights' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAnnFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  annFilter === 'all'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setAnnFilter('bookmarked')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  annFilter === 'bookmarked'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Bookmarked
              </button>
              {hasMultiHighlightVerse && (
                <button
                  type="button"
                  onClick={() => setAnnFilter('multi')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    annFilter === 'multi'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Multi
                </button>
              )}
              {hasVerseNotes && (
                <button
                  type="button"
                  onClick={() => setAnnFilter('notes')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    annFilter === 'notes'
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  With Notes
                </button>
              )}
              {(() => {
                const FILTER_LIMIT = 10;
                const baseList = showAllFilterHls
                  ? allHighlighters
                  : allHighlighters.slice(0, FILTER_LIMIT);
                const visibleList =
                  !showAllFilterHls &&
                  annFilter !== 'all' &&
                  annFilter !== 'bookmarked' &&
                  annFilter !== 'multi' &&
                  !baseList.some((h) => h.id === annFilter)
                    ? [
                        ...baseList,
                        ...allHighlighters.filter((h) => h.id === annFilter),
                      ]
                    : baseList;
                return (
                  <>
                    {visibleList.map((hl) => {
                      const selected = annFilter === hl.id;
                      const displayName = getHighlighterDisplayName(hl);
                      return (
                        <button
                          key={hl.id}
                          type="button"
                          onClick={() => setAnnFilter(hl.id)}
                          style={
                            selected
                              ? {
                                  backgroundColor: hexToRgba(hl.color, isDark ? 0.3 : 0.18),
                                  borderColor: hl.color,
                                  color: isDark ? '#f8fafc' : '#0f172a',
                                }
                              : undefined
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                            selected
                              ? ''
                              : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: hl.color }}
                          />
                          <span className="max-w-[140px] truncate">{displayName}</span>
                        </button>
                      );
                    })}
                    {allHighlighters.length > FILTER_LIMIT && (
                      <button
                        type="button"
                        onClick={() => setShowAllFilterHls((prev) => !prev)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-dashed border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                      >
                        {showAllFilterHls ? 'Show less' : `Show all (${allHighlighters.length})`}
                      </button>
                    )}
                  </>
                );
              })()}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenHighlighterManager}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {allHighlighters.length === 0 ? 'Create Highlighter' : 'Manage Highlighters'}
              </button>
              <input
                type="text"
                value={annQuery}
                onChange={(e) => setAnnQuery(e.target.value)}
                placeholder="Filter by book or label..."
                className="px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {annotationItems.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No highlights or bookmarks match yet. Tap any verse in the Reader to highlight or save it.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {annotationItems.map((item) => (
                <div
                  key={item.key}
                  className="p-4 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenPassage(item.bookId, item.chapter, item.verse)}
                        className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-emerald-500 transition-colors"
                      >
                        {item.label}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveAnnotation(item.key)}
                        aria-label={`Remove ${item.label}`}
                        className="p-1 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {item.textSnapshot && (
                      <p className="font-serif italic text-xs sm:text-[13px] leading-relaxed text-slate-700 dark:text-slate-200 bg-slate-50/80 dark:bg-[#0f172a]/60 border border-slate-200/70 dark:border-slate-700/60 rounded-xl px-3 py-2 line-clamp-4">
                        &ldquo;{item.textSnapshot}&rdquo;
                      </p>
                    )}
                    {item.note && (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
                        <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                          <StickyNote className="w-3 h-3" />
                          Note
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{item.note}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.activeHls.map((hl) => (
                        <span
                          key={hl.id}
                          style={{
                            backgroundColor: hexToRgba(hl.color, isDark ? 0.22 : 0.14),
                            borderColor: hexToRgba(hl.color, 0.45),
                            color: isDark ? '#f1f5f9' : '#0f172a',
                          }}
                          className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full text-[10px] font-semibold border"
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: hl.color }}
                          />
                          <span>{getHighlighterDisplayName(hl)}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onSetVerseAnnotation(item.key, { toggleHighlight: hl.id })
                            }
                            aria-label={`Remove ${getHighlighterDisplayName(hl)} from ${item.label}`}
                            className="p-0.5 rounded-full hover:bg-black/15 dark:hover:bg-white/15 transition-colors"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                      {item.bookmarked && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-500/30">
                          <Bookmark className="w-2.5 h-2.5 fill-current" />
                          Saved
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPassage(item.bookId, item.chapter, item.verse)}
                    className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline self-start"
                  >
                    Open in Reader →
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: VERSE & CHAPTER REFLECTIONS */}
      {tab === 'notes' && (
        <section className="space-y-3">
          {reflectionItems.length === 0 && verseNoteItems.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No verse notes or chapter reflections yet. Tap any verse in the Reader to add a note, or reflect at the bottom of a chapter.
            </div>
          ) : (
            <>
              {verseNoteItems.map((item) => {
                const isEditing = editingNoteKey === `v:${item.key}`;
                return (
                  <div
                    key={`v:${item.key}`}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1e293b] border border-amber-500/30 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onOpenPassage(item.bookId, item.chapter, item.verse)}
                          className="text-sm font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                        >
                          {item.bookName} {item.chapter}:{item.verse}
                        </button>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          Verse Note
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-400">
                        <button
                          type="button"
                          onClick={() => setEditingNoteKey(isEditing ? null : `v:${item.key}`)}
                          className="font-medium text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          {isEditing ? 'Done' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSetVerseAnnotation(item.key, { note: null });
                            onNotify('Verse note cleared');
                          }}
                          className="text-slate-400 hover:text-rose-500"
                          aria-label={`Delete note for ${item.bookName} ${item.chapter}:${item.verse}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {item.textSnapshot && (
                      <p className="font-serif italic text-xs text-slate-500 dark:text-slate-400 border-l-2 border-amber-500/40 pl-2.5">
                        &ldquo;{item.textSnapshot}&rdquo;
                      </p>
                    )}
                    {isEditing ? (
                      <textarea
                        rows={3}
                        value={annotations[item.key]?.note ?? ''}
                        onChange={(e) =>
                          onSetVerseAnnotation(item.key, { note: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100"
                      />
                    ) : (
                      <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {item.note}
                      </p>
                    )}
                  </div>
                );
              })}

              {reflectionItems.map((item) => {
                const isEditing = editingNoteKey === item.key;
                return (
                  <div
                    key={item.key}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onOpenPassage(item.bookId, item.chapter)}
                          className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          {item.bookName} {item.chapter}
                        </button>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          Chapter Note
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-400">
                        {item.dateRead && <span className="tabular-nums">{item.dateRead}</span>}
                        <button
                          type="button"
                          onClick={() => setEditingNoteKey(isEditing ? null : item.key)}
                          className="font-medium text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          {isEditing ? 'Done' : 'Edit'}
                        </button>
                      </div>
                    </div>
                    {isEditing ? (
                      <textarea
                        rows={3}
                        value={chapters[item.key]?.note ?? ''}
                        onChange={(e) => onUpdateChapterNote(item.bookId, item.chapter, e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100"
                      />
                    ) : (
                      <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {item.note}
                      </p>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </section>
      )}

      {/* TAB 4: PRAYER JOURNAL */}
      {tab === 'prayers' && (
        <section className="space-y-4">
          <form
            onSubmit={handlePrayerSubmit}
            className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Heart className="w-4 h-4 text-rose-500" />
                New Prayer Request
              </div>
              {familyGroup && (
                <div className="inline-flex rounded-xl p-0.5 bg-slate-100 dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => setShareWithFamily(false)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      !shareWithFamily
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Private
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareWithFamily(true)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      shareWithFamily
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Share with Family
                  </button>
                </div>
              )}
            </div>
            <input
              type="text"
              value={prayerTitle}
              onChange={(e) => setPrayerTitle(e.target.value)}
              placeholder="Prayer title (e.g., Wisdom for this week, Healing for...)"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            <textarea
              rows={2}
              value={prayerBody}
              onChange={(e) => setPrayerBody(e.target.value)}
              placeholder="Optional details or scripture..."
              className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 resize-none"
            />
            <button
              type="submit"
              disabled={!prayerTitle.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Prayer
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(['active', 'answered', 'all'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setPrayerFilter(f)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize border transition-colors ${
                    prayerFilter === f
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {familyGroup && (
              <div className="inline-flex rounded-xl p-0.5 bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setPrayerScope('personal')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    prayerScope === 'personal'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Personal ({prayers.filter((p) => p.status === 'active').length})
                </button>
                <button
                  type="button"
                  onClick={() => setPrayerScope('family')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    prayerScope === 'family'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Family ({familyPrayers.filter((p) => p.status === 'active').length})
                </button>
              </div>
            )}
          </div>

          {prayerScope === 'family' && familyGroup ? (
            filteredFamilyPrayers.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No {prayerFilter === 'all' ? '' : prayerFilter} shared prayers in {familyGroup.name} yet. Toggle <strong>Share with Family</strong> above to post one!
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredFamilyPrayers.map((p) => {
                  const st = PROFILE_COLOR_STYLES[p.authorColor] ?? PROFILE_COLOR_STYLES.emerald;
                  const refBook = p.reference ? getBookById(p.reference.bookId) : null;
                  const canManage = Boolean(
                    cloudUser && (p.authorUid === cloudUser.uid || familyGroup.ownerUid === cloudUser.uid)
                  );
                  const iPrayed = Boolean(cloudUser && p.prayedBy.includes(cloudUser.uid));
                  const memberCount = Math.max(familyMembers.length, familyGroup.memberUids.length);
                  return (
                    <div
                      key={p.id}
                      className={`p-4 rounded-2xl border flex items-start justify-between gap-3 ${
                        p.status === 'answered'
                          ? 'bg-emerald-500/8 border-emerald-500/30'
                          : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700/70'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => onToggleFamilyPrayerAnswered?.(p)}
                            aria-label={p.status === 'answered' ? 'Mark active' : 'Mark answered'}
                            className={`w-6 h-6 mt-0.5 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                              p.status === 'answered'
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'border-slate-300 dark:border-slate-600 hover:border-emerald-500'
                            }`}
                          >
                            {p.status === 'answered' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </button>
                        ) : (
                          <div
                            className={`w-7 h-7 mt-0.5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${st.bg} ${st.text}`}
                          >
                            {p.authorName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 space-y-1.5 flex-1">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                            <span>{p.title}</span>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${st.bg} ${st.text}`}>
                              {p.authorName}
                            </span>
                            {p.status === 'answered' && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                Answered
                              </span>
                            )}
                          </div>
                          {p.body && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                              {p.body}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <button
                              type="button"
                              onClick={() => onToggleFamilyPrayerPrayed?.(p)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold transition-colors ${
                                iPrayed
                                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
                                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-400/50'
                              }`}
                            >
                              <Heart className={`w-3 h-3 ${iPrayed ? 'fill-current' : ''}`} />
                              {iPrayed ? 'Prayed' : 'I Prayed'} · {p.prayedBy.length}/{memberCount}
                            </button>
                            <span>Added {p.createdAt.slice(0, 10)}</span>
                            {p.answeredAt && <span>· Answered {p.answeredAt.slice(0, 10)}</span>}
                            {refBook && p.reference && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenPassage(p.reference!.bookId, p.reference!.chapter, p.reference!.verse)
                                }
                                className="text-sky-600 dark:text-sky-400 font-medium hover:underline"
                              >
                                {refBook.shortName} {p.reference.chapter}
                                {p.reference.verse ? `:${p.reference.verse}` : ''}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {canManage && (
                        <button
                          type="button"
                          onClick={() => onDeleteFamilyPrayer?.(p.id)}
                          aria-label="Delete shared prayer"
                          className="p-1.5 text-slate-400 hover:text-rose-500 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredPrayers.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No {prayerFilter === 'all' ? '' : prayerFilter} prayers listed yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredPrayers.map((p) => {
                const refBook = p.reference ? getBookById(p.reference.bookId) : null;
                return (
                  <div
                    key={p.id}
                    className={`p-4 rounded-2xl border flex items-start justify-between gap-3 ${
                      p.status === 'answered'
                        ? 'bg-emerald-500/8 border-emerald-500/30'
                        : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700/70'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onTogglePrayerAnswered(p.id)}
                        aria-label={p.status === 'answered' ? 'Mark active' : 'Mark answered'}
                        className={`w-6 h-6 mt-0.5 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          p.status === 'answered'
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'border-slate-300 dark:border-slate-600 hover:border-emerald-500'
                        }`}
                      >
                        {p.status === 'answered' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </button>
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                          <span>{p.title}</span>
                          {p.status === 'answered' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="w-3 h-3" />
                              Answered
                            </span>
                          )}
                        </div>
                        {p.body && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {p.body}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span>Added {p.createdAt.slice(0, 10)}</span>
                          {p.answeredAt && <span>· Answered {p.answeredAt.slice(0, 10)}</span>}
                          {refBook && p.reference && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPassage(p.reference!.bookId, p.reference!.chapter, p.reference!.verse)
                              }
                              className="text-sky-600 dark:text-sky-400 font-medium hover:underline"
                            >
                              {refBook.shortName} {p.reference.chapter}
                              {p.reference.verse ? `:${p.reference.verse}` : ''}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeletePrayer(p.id)}
                      aria-label="Delete prayer"
                      className="p-1.5 text-slate-400 hover:text-rose-500 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
