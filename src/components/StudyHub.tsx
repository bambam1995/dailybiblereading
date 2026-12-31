import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  FileText,
  Heart,
  Highlighter,
  Loader2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { getBookById, parseChapterKey } from '../data/bibleBooks';
import { searchScripture } from '../services/bibleApi';
import type {
  AppPreferences,
  ChapterProgress,
  HighlightColor,
  PrayerItem,
  SearchHit,
  TranslationCode,
  TranslationMeta,
  VerseAnnotation,
} from '../types/bible';

type StudyTab = 'search' | 'highlights' | 'notes' | 'prayers';

interface StudyHubProps {
  preferences: AppPreferences;
  availableTranslations: TranslationMeta[];
  chapters: Record<string, ChapterProgress>;
  annotations: Record<string, VerseAnnotation>;
  prayers: PrayerItem[];
  onOpenPassage: (bookId: string, chapter: number, verse?: number) => void;
  onUpdateChapterNote: (bookId: string, chapter: number, note: string) => void;
  onRemoveAnnotation: (key: string) => void;
  onAddPrayer: (prayer: Omit<PrayerItem, 'id' | 'createdAt' | 'status'>) => void;
  onTogglePrayerAnswered: (id: string) => void;
  onDeletePrayer: (id: string) => void;
  onNotify: (msg: string) => void;
}

const HIGHLIGHT_PILL_STYLES: Record<HighlightColor, string> = {
  amber: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40',
  emerald: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
  sky: 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/40',
  rose: 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40',
};

export const StudyHub: React.FC<StudyHubProps> = ({
  preferences,
  availableTranslations,
  chapters,
  annotations,
  prayers,
  onOpenPassage,
  onUpdateChapterNote,
  onRemoveAnnotation,
  onAddPrayer,
  onTogglePrayerAnswered,
  onDeletePrayer,
  onNotify,
}) => {
  const [tab, setTab] = useState<StudyTab>('search');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchTranslation, setSearchTranslation] = useState<TranslationCode>(() => {
    if (availableTranslations.some((t) => t.code === preferences.translation)) {
      return preferences.translation === 'NET' ? 'BSB' : preferences.translation;
    }
    return availableTranslations[0]?.code ?? 'BSB';
  });
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchHit[] | null>(null);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [searchedTr, setSearchedTr] = useState<TranslationCode>(searchTranslation);

  // Highlights filter
  const [annFilter, setAnnFilter] = useState<'all' | 'bookmarked' | HighlightColor>('all');
  const [annQuery, setAnnQuery] = useState('');

  // Notes edit state
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);

  // Prayer form state
  const [prayerFilter, setPrayerFilter] = useState<'active' | 'answered' | 'all'>('active');
  const [prayerTitle, setPrayerTitle] = useState('');
  const [prayerBody, setPrayerBody] = useState('');

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchMessage(null);
    try {
      const res = await searchScripture(searchTranslation, searchQuery, preferences.apiKeys, 25);
      setSearchResults(res.hits);
      setSearchTotal(res.total);
      setSearchedTr(res.searchedTranslation);
      if (res.message) setSearchMessage(res.message);
    } catch (err) {
      setSearchResults([]);
      setSearchTotal(0);
      setSearchMessage(err instanceof Error ? err.message : 'Unable to search scripture.');
    } finally {
      setSearching(false);
    }
  };

  const annotationItems = useMemo(() => {
    return Object.entries(annotations)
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
          label: `${book.name} ${chStr}:${vStr}`,
          ...ann,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .filter((item) => {
        if (annFilter === 'bookmarked' && !item.bookmarked) return false;
        if (['amber', 'emerald', 'sky', 'rose'].includes(annFilter) && item.highlight !== annFilter) {
          return false;
        }
        if (annQuery.trim()) {
          return item.label.toLowerCase().includes(annQuery.trim().toLowerCase());
        }
        return true;
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [annotations, annFilter, annQuery]);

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

  const filteredPrayers = useMemo(() => {
    return prayers
      .filter((p) => (prayerFilter === 'all' ? true : p.status === prayerFilter))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [prayers, prayerFilter]);

  const handlePrayerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prayerTitle.trim()) return;
    onAddPrayer({ title: prayerTitle.trim(), body: prayerBody.trim() });
    setPrayerTitle('');
    setPrayerBody('');
    onNotify('Added to Prayer Journal');
  };

  const tabs: { id: StudyTab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[] = [
    { id: 'search', label: 'Search', icon: Search },
    { id: 'highlights', label: 'Highlights', icon: Highlighter, count: Object.keys(annotations).length },
    { id: 'notes', label: 'Reflections', icon: FileText, count: reflectionItems.length },
    {
      id: 'prayers',
      label: 'Prayers',
      icon: Heart,
      count: prayers.filter((p) => p.status === 'active').length,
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
            <div className="space-y-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Showing {searchResults.length} of {searchTotal.toLocaleString()} result
                {searchTotal === 1 ? '' : 's'} in <strong>{searchedTr}</strong>
              </div>

              {searchResults.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No verses matched “{searchQuery}”. Try a shorter word or another translation.
                </div>
              ) : (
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

      {/* TAB 2: HIGHLIGHTS & BOOKMARKS */}
      {tab === 'highlights' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'all', label: 'All' },
                { id: 'bookmarked', label: 'Bookmarked' },
                { id: 'amber', label: 'Amber' },
                { id: 'emerald', label: 'Emerald' },
                { id: 'sky', label: 'Sky' },
                { id: 'rose', label: 'Rose' },
              ] as const).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setAnnFilter(chip.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    annFilter === chip.id
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={annQuery}
              onChange={(e) => setAnnQuery(e.target.value)}
              placeholder="Filter by book..."
              className="px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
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
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.highlight && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize border ${HIGHLIGHT_PILL_STYLES[item.highlight]}`}
                        >
                          {item.highlight}
                        </span>
                      )}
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

      {/* TAB 3: CHAPTER REFLECTIONS */}
      {tab === 'notes' && (
        <section className="space-y-3">
          {reflectionItems.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No chapter reflections yet. Add notes at the bottom of any chapter in the Reader or inside the Books drawer.
            </div>
          ) : (
            reflectionItems.map((item) => {
              const isEditing = editingNoteKey === item.key;
              return (
                <div
                  key={item.key}
                  className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenPassage(item.bookId, item.chapter)}
                      className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      {item.bookName} {item.chapter}
                    </button>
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
            })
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
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Heart className="w-4 h-4 text-rose-500" />
              New Prayer Request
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

          {filteredPrayers.length === 0 ? (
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
