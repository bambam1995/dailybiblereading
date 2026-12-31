import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  FileText,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  BIBLE_BOOKS,
  chapterKey,
  parseReferenceQuery,
} from '../data/bibleBooks';
import type { BibleBook, ChapterProgress } from '../types/bible';
import { toLocalDateString } from '../utils/dateStats';

type FilterTab = 'all' | 'OT' | 'NT' | 'in_progress' | 'completed' | 'not_started';

interface BookTrackerProps {
  chapters: Record<string, ChapterProgress>;
  onOpenChapter: (bookId: string, chapter: number) => void;
  onToggleChapter: (bookId: string, chapter: number) => void;
  onUpdateChapterDetails: (
    bookId: string,
    chapter: number,
    updates: Partial<ChapterProgress>
  ) => void;
  onMarkBookComplete: (bookId: string) => void;
  onResetBook: (bookId: string) => void;
}

export const BookTracker: React.FC<BookTrackerProps> = ({
  chapters,
  onOpenChapter,
  onToggleChapter,
  onUpdateChapterDetails,
  onMarkBookComplete,
  onResetBook,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [editingChapter, setEditingChapter] = useState<number | null>(null);
  const [confirmAction, setConfirmAction] = useState<'complete' | 'reset' | null>(null);

  const bookStats = useMemo(() => {
    const map = new Map<string, { read: number; status: 'completed' | 'in_progress' | 'not_started' }>();
    for (const book of BIBLE_BOOKS) {
      let read = 0;
      for (let ch = 1; ch <= book.chapters; ch++) {
        if (chapters[chapterKey(book.id, ch)]?.completed) read += 1;
      }
      const status =
        read === book.chapters ? 'completed' : read > 0 ? 'in_progress' : 'not_started';
      map.set(book.id, { read, status });
    }
    return map;
  }, [chapters]);

  const counts = useMemo(() => {
    let ot = 0;
    let nt = 0;
    let inProgress = 0;
    let completed = 0;
    let notStarted = 0;
    for (const book of BIBLE_BOOKS) {
      if (book.testament === 'OT') ot += 1;
      else nt += 1;
      const st = bookStats.get(book.id)?.status;
      if (st === 'completed') completed += 1;
      else if (st === 'in_progress') inProgress += 1;
      else notStarted += 1;
    }
    return { all: BIBLE_BOOKS.length, OT: ot, NT: nt, in_progress: inProgress, completed, not_started: notStarted };
  }, [bookStats]);

  const parsedSearch = useMemo(() => parseReferenceQuery(searchQuery), [searchQuery]);

  const filteredBooks = useMemo(() => {
    return parsedSearch.matchedBooks.filter((book) => {
      const st = bookStats.get(book.id)?.status;
      if (filter === 'OT') return book.testament === 'OT';
      if (filter === 'NT') return book.testament === 'NT';
      if (filter === 'in_progress') return st === 'in_progress';
      if (filter === 'completed') return st === 'completed';
      if (filter === 'not_started') return st === 'not_started';
      return true;
    });
  }, [parsedSearch.matchedBooks, filter, bookStats]);

  const selectedBook: BibleBook | null = useMemo(
    () => (selectedBookId ? BIBLE_BOOKS.find((b) => b.id === selectedBookId) ?? null : null),
    [selectedBookId]
  );

  const selectedStats = selectedBook ? bookStats.get(selectedBook.id) : null;

  const filterTabs: { id: FilterTab; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'OT', label: 'Old Testament' },
    { id: 'NT', label: 'New Testament' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'completed', label: 'Completed' },
    { id: 'not_started', label: 'Not Started' },
  ];

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    if (parsedSearch.exactReference) {
      onOpenChapter(parsedSearch.exactReference.book.id, parsedSearch.exactReference.chapter);
      return;
    }
    if (filteredBooks.length === 1) {
      setSelectedBookId(filteredBooks[0].id);
      setEditingChapter(null);
      setConfirmAction(null);
    }
  };

  const openBookDrawer = (bookId: string) => {
    setSelectedBookId(bookId);
    setEditingChapter(null);
    setConfirmAction(null);
  };

  const closeBookDrawer = () => {
    setSelectedBookId(null);
    setEditingChapter(null);
    setConfirmAction(null);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-5">
      {/* Header */}
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Books &amp; Chapters
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          All 66 books · 1,189 chapters. Tap any book to check off chapters, set dates, or add notes.
        </p>
      </header>

      {/* Instant Search Bar */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder='Search books or jump to reference (e.g., "John 3", "Ps 23", "1 John")...'
            className="w-full pl-11 pr-10 py-3 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 shadow-sm"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute right-2.5 top-1/2 -translate-y-1/2"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Exact Reference Quick Jump Banner */}
        {parsedSearch.exactReference && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
                Jump straight to{' '}
                <strong>
                  {parsedSearch.exactReference.book.name} {parsedSearch.exactReference.chapter}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onToggleChapter(
                    parsedSearch.exactReference!.book.id,
                    parsedSearch.exactReference!.chapter
                  )
                }
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 transition-colors"
              >
                {chapters[
                  chapterKey(
                    parsedSearch.exactReference.book.id,
                    parsedSearch.exactReference.chapter
                  )
                ]?.completed
                  ? 'Mark Unread'
                  : 'Mark Read'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenChapter(
                    parsedSearch.exactReference!.book.id,
                    parsedSearch.exactReference!.chapter
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
              >
                Open Reader
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {filterTabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border ${
                active
                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                  : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                {counts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Book Cards Grid */}
      {filteredBooks.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filteredBooks.map((book) => {
            const st = bookStats.get(book.id) ?? { read: 0, status: 'not_started' as const };
            const pct = (st.read / book.chapters) * 100;
            const isComplete = st.status === 'completed';

            return (
              <button
                key={book.id}
                type="button"
                onClick={() => openBookDrawer(book.id)}
                className={`text-left p-4 rounded-2xl border transition-all group hover:-translate-y-0.5 shadow-sm ${
                  isComplete
                    ? 'bg-emerald-500/8 dark:bg-emerald-500/10 border-emerald-500/35 hover:border-emerald-500/60'
                    : 'bg-white dark:bg-[#1e293b] border-slate-200 dark:border-slate-700/70 hover:border-emerald-500/40 dark:hover:border-emerald-500/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-400 dark:text-slate-400 uppercase tracking-wide">
                      {book.category}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      {book.name}
                    </h3>
                  </div>

                  {isComplete ? (
                    <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0 mt-0.5">
                      {st.read}/{book.chapters}
                    </span>
                  )}
                </div>

                {/* Slim Progress Bar */}
                <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isComplete
                        ? 'bg-emerald-500'
                        : st.read > 0
                          ? 'bg-sky-500'
                          : 'bg-transparent'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
                  <span>{book.testament === 'OT' ? 'Old Testament' : 'New Testament'}</span>
                  <span>{isComplete ? 'Completed' : `${Math.round(pct)}%`}</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-10 text-center">
          <Search className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">
            No matching books found
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Try another filter or search for a book name like “Psalms” or “John 3”.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilter('all');
            }}
            className="mt-4 px-4 py-2 rounded-xl text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
          >
            Reset Filters &amp; Search
          </button>
        </div>
      )}

      {/* Chapter Grid Modal / Drawer */}
      {selectedBook && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={closeBookDrawer}
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-modal-title"
        >
          <div
            className="w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {selectedBook.testament === 'OT' ? 'Old Testament' : 'New Testament'} ·{' '}
                  {selectedBook.category}
                </div>
                <h2
                  id="book-modal-title"
                  className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
                >
                  {selectedBook.name}
                </h2>
                <div className="flex items-center gap-3 mt-1.5">
                  <div className="w-32 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{
                        width: `${((selectedStats?.read ?? 0) / selectedBook.chapters) * 100}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {selectedStats?.read ?? 0} of {selectedBook.chapters} read
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={closeBookDrawer}
                aria-label="Close chapter grid"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Book Bulk Actions */}
            <div className="px-5 py-3 bg-slate-50 dark:bg-[#1e293b]/60 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
              {confirmAction ? (
                <div className="w-full flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    {confirmAction === 'complete'
                      ? `Mark all ${selectedBook.chapters} chapters of ${selectedBook.name} as read?`
                      : `Reset all progress for ${selectedBook.name}?`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirmAction === 'complete') {
                          onMarkBookComplete(selectedBook.id);
                        } else {
                          onResetBook(selectedBook.id);
                        }
                        setConfirmAction(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-white ${
                        confirmAction === 'complete'
                          ? 'bg-emerald-600 hover:bg-emerald-500'
                          : 'bg-rose-600 hover:bg-rose-500'
                      }`}
                    >
                      Confirm
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Tap chapter number to read · check icon to toggle
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmAction('complete')}
                      disabled={selectedStats?.read === selectedBook.chapters}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Mark Entire Book Read
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction('reset')}
                      disabled={(selectedStats?.read ?? 0) === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset Book
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Scrollable Body: Chapter Pills + Optional Inline Details Editor */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                {Array.from({ length: selectedBook.chapters }, (_, i) => {
                  const ch = i + 1;
                  const entry = chapters[chapterKey(selectedBook.id, ch)];
                  const isDone = Boolean(entry?.completed);
                  const hasNote = Boolean(entry?.note && entry.note.trim().length > 0);
                  const isEditing = editingChapter === ch;

                  return (
                    <div
                      key={ch}
                      className={`relative rounded-xl border transition-all flex flex-col items-center p-1.5 ${
                        isEditing
                          ? 'ring-2 ring-sky-500 border-sky-500 bg-sky-500/10'
                          : isDone
                            ? 'bg-emerald-500/15 border-emerald-500/40'
                            : 'bg-slate-50 dark:bg-[#1e293b] border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      {/* Number opens Reader */}
                      <button
                        type="button"
                        onClick={() => {
                          closeBookDrawer();
                          onOpenChapter(selectedBook.id, ch);
                        }}
                        className={`w-full text-center text-sm font-semibold py-1 rounded-lg hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors tabular-nums ${
                          isDone
                            ? 'text-emerald-800 dark:text-emerald-200'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                        title={`Read ${selectedBook.name} ${ch}`}
                      >
                        {ch}
                      </button>

                      {/* Mini action row: toggle read & edit note/date */}
                      <div className="flex items-center justify-center gap-1 mt-0.5">
                        <button
                          type="button"
                          onClick={() => onToggleChapter(selectedBook.id, ch)}
                          aria-label={`Toggle ${selectedBook.name} ${ch} read status`}
                          title={isDone ? 'Mark unread' : 'Mark read'}
                          className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                            isDone
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : 'border-slate-300 dark:border-slate-600 text-transparent hover:border-emerald-500'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingChapter(isEditing ? null : ch)}
                          aria-label={`Edit note or date for ${selectedBook.name} ${ch}`}
                          title="Date read & note"
                          className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors ${
                            hasNote
                              ? 'text-sky-600 dark:text-sky-400 bg-sky-500/15'
                              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                          }`}
                        >
                          <FileText className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Inline Chapter Date & Note Editor */}
              {editingChapter !== null && (
                <div className="rounded-2xl bg-slate-50 dark:bg-[#1e293b] border border-sky-500/40 p-4 space-y-3">
                  {(() => {
                    const ch = editingChapter;
                    const key = chapterKey(selectedBook.id, ch);
                    const entry = chapters[key] ?? { completed: false };
                    return (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {selectedBook.name} {ch} — Details
                          </h4>
                          <button
                            type="button"
                            onClick={() => setEditingChapter(null)}
                            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                          >
                            Close
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                              Date Read
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="date"
                                value={entry.dateRead ?? ''}
                                onChange={(e) =>
                                  onUpdateChapterDetails(selectedBook.id, ch, {
                                    dateRead: e.target.value || undefined,
                                    completed: e.target.value ? true : entry.completed,
                                  })
                                }
                                className="flex-1 px-3 py-2 rounded-xl text-sm bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateChapterDetails(selectedBook.id, ch, {
                                    dateRead: toLocalDateString(),
                                    completed: true,
                                  })
                                }
                                className="px-2.5 py-2 rounded-xl text-xs font-medium bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600"
                              >
                                Today
                              </button>
                            </div>
                          </div>

                          <div className="flex items-end">
                            <button
                              type="button"
                              onClick={() => onToggleChapter(selectedBook.id, ch)}
                              className={`w-full py-2 px-3 rounded-xl text-sm font-medium border transition-colors flex items-center justify-center gap-2 ${
                                entry.completed
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-white dark:bg-[#0f172a] border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <Check className="w-4 h-4" />
                              {entry.completed ? 'Marked Complete' : 'Mark Complete'}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Short Note / Reflection
                          </label>
                          <textarea
                            rows={2}
                            value={entry.note ?? ''}
                            onChange={(e) =>
                              onUpdateChapterDetails(selectedBook.id, ch, {
                                note: e.target.value,
                              })
                            }
                            placeholder="Write a brief takeaway or key verse..."
                            className="w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50 resize-none"
                          />
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
