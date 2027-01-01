import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  RESOLVED_CHARACTER_ARCS,
  getArcDayRange,
  type ResolvedCharacterArc,
} from '../data/characterOrder';
import type { ChapterProgress, ChapterRef } from '../types/bible';

interface CharacterJourneyModalProps {
  chapters: Record<string, ChapterProgress>;
  totalDays: number;
  activeArcId?: string | null;
  onOpenChapter: (bookId: string, chapter: number) => void;
  onClose: () => void;
}

interface BookGroup {
  bookId: string;
  bookName: string;
  refs: ChapterRef[];
  label: string;
}

function groupArcChaptersByBook(refs: ChapterRef[]): BookGroup[] {
  const groups: BookGroup[] = [];
  for (const ref of refs) {
    const last = groups[groups.length - 1];
    if (last && last.bookId === ref.bookId) {
      last.refs.push(ref);
    } else {
      groups.push({ bookId: ref.bookId, bookName: ref.bookName, refs: [ref], label: '' });
    }
  }
  for (const g of groups) {
    const nums = g.refs.map((r) => r.chapter);
    const first = nums[0];
    const last = nums[nums.length - 1];
    const contiguous = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
    if (nums.length === 1) {
      g.label = `${g.bookName} ${first}`;
    } else if (contiguous) {
      g.label = `${g.bookName} ${first}–${last}`;
    } else {
      g.label = `${g.bookName} (${nums.length} ch)`;
    }
  }
  return groups;
}

export const CharacterJourneyModal: React.FC<CharacterJourneyModalProps> = ({
  chapters,
  totalDays,
  activeArcId = null,
  onOpenChapter,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'OT' | 'NT'>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(activeArcId);

  const otCount = useMemo(
    () => RESOLVED_CHARACTER_ARCS.filter((a) => a.testament === 'OT').length,
    []
  );
  const ntCount = useMemo(
    () => RESOLVED_CHARACTER_ARCS.filter((a) => a.testament === 'NT').length,
    []
  );

  const filteredArcs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RESOLVED_CHARACTER_ARCS.filter((arc) => {
      if (filter !== 'all' && arc.testament !== filter) return false;
      if (!q) return true;
      if (
        arc.character.toLowerCase().includes(q) ||
        arc.subtitle.toLowerCase().includes(q)
      ) {
        return true;
      }
      return arc.chapters.some((c) => c.bookName.toLowerCase().includes(q));
    });
  }, [filter, query]);

  const completedArcsCount = useMemo(() => {
    return RESOLVED_CHARACTER_ARCS.filter((arc) =>
      arc.chapters.every((c) => Boolean(chapters[c.key]?.completed))
    ).length;
  }, [chapters]);

  const handleOpenNextUnread = (arc: ResolvedCharacterArc) => {
    const target = arc.chapters.find((c) => !chapters[c.key]?.completed) ?? arc.chapters[0];
    if (target) {
      onOpenChapter(target.bookId, target.chapter);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bible in a Year by Characters"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Character Journey (26 Arcs)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All 1,189 chapters grouped by biblical lives ·{' '}
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {completedArcsCount}/{RESOLVED_CHARACTER_ARCS.length} complete
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close character journey"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${RESOLVED_CHARACTER_ARCS.length})` },
                { id: 'OT', label: `Old Testament (${otCount})` },
                { id: 'NT', label: `New Testament (${ntCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  filter === tab.id
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-slate-50 dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[180px] max-w-[240px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search character or book..."
              aria-label="Search characters or books"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>
        </div>

        {/* Scrollable Arc List */}
        <div className="overflow-y-auto px-5 py-4 space-y-2.5">
          {filteredArcs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No character arcs match &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            filteredArcs.map((arc) => {
              const arcRead = arc.chapters.filter((c) => Boolean(chapters[c.key]?.completed)).length;
              const arcTotal = arc.chapters.length;
              const pct = arcTotal > 0 ? Math.round((arcRead / arcTotal) * 100) : 0;
              const isDone = arcTotal > 0 && arcRead >= arcTotal;
              const isCurrent = arc.id === activeArcId;
              const isExpanded = expandedId === arc.id;
              const dayRange = getArcDayRange(arc, totalDays);
              const dayLabel =
                dayRange.startDay === dayRange.endDay
                  ? `Day ${dayRange.startDay}`
                  : `Days ${dayRange.startDay}–${dayRange.endDay}`;
              const bookGroups = isExpanded ? groupArcChaptersByBook(arc.chapters) : [];

              return (
                <div
                  key={arc.id}
                  className={`rounded-2xl border transition-all overflow-hidden ${
                    isCurrent
                      ? 'bg-emerald-500/8 border-emerald-500/45 ring-1 ring-emerald-500/20'
                      : isDone
                        ? 'bg-slate-50/70 dark:bg-[#1e293b]/55 border-emerald-500/25'
                        : 'bg-slate-50 dark:bg-[#1e293b]/80 border-slate-200 dark:border-slate-700/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : arc.id)}
                    className="w-full p-3.5 text-left flex items-start justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 tabular-nums mt-0.5 ${
                          isDone
                            ? 'bg-emerald-500 text-white'
                            : isCurrent
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                              : arc.testament === 'NT'
                                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {isDone ? <Check className="w-4 h-4 stroke-[3]" /> : arc.arcIndex}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {arc.character}
                          </span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                              Current
                            </span>
                          )}
                          {isDone && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Done
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            {arc.testament}
                          </span>
                        </div>

                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                          {arc.subtitle}
                        </p>

                        <div className="flex items-center gap-2.5 pt-0.5">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700/80 overflow-hidden max-w-[200px]">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                            {arcRead}/{arcTotal} ch · {dayLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span className="p-1 text-slate-400 shrink-0 mt-1">
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-200/80 dark:border-slate-700/60 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Passages in this arc
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenNextUnread(arc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          {isDone ? 'Review Arc' : arcRead > 0 ? 'Read Next Unread' : 'Start Arc'}
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {bookGroups.map((g) => (
                          <div key={`${arc.id}-${g.bookId}-${g.refs[0].chapter}`} className="space-y-1.5">
                            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              {g.label}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {g.refs.map((ref) => {
                                const done = Boolean(chapters[ref.key]?.completed);
                                return (
                                  <button
                                    key={ref.key}
                                    type="button"
                                    onClick={() => {
                                      onOpenChapter(ref.bookId, ref.chapter);
                                      onClose();
                                    }}
                                    title={`${ref.bookName} ${ref.chapter}${done ? ' (read)' : ''}`}
                                    className={`min-w-[34px] h-8 px-2 rounded-lg text-xs font-semibold tabular-nums border transition-colors ${
                                      done
                                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400'
                                    }`}
                                  >
                                    {ref.chapter}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
