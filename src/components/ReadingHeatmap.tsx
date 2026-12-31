import React, { useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { ChapterProgress } from '../types/bible';
import { addDays, formatDisplayDate, toLocalDateString } from '../utils/dateStats';

interface ReadingHeatmapProps {
  chapters: Record<string, ChapterProgress>;
}

const WEEKS_TO_SHOW = 26; // Clean 6-month / 182-day view that reads crisply on desktop & mobile, toggleable to 52

export const ReadingHeatmap: React.FC<ReadingHeatmapProps> = ({ chapters }) => {
  const [showFullYear, setShowFullYear] = useState(true);
  const [hovered, setHovered] = useState<{ date: string; count: number } | null>(null);

  const countsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of Object.values(chapters)) {
      if (entry?.completed && entry.dateRead && /^\d{4}-\d{2}-\d{2}$/.test(entry.dateRead)) {
        map.set(entry.dateRead, (map.get(entry.dateRead) ?? 0) + 1);
      }
    }
    return map;
  }, [chapters]);

  const { weeks, totalDaysActive, totalChaptersInWindow } = useMemo(() => {
    const numWeeks = showFullYear ? 52 : WEEKS_TO_SHOW;
    const today = new Date();
    const todayStr = toLocalDateString(today);
    const dayOfWeek = today.getDay(); // 0=Sun..6=Sat
    // End of current week (Saturday)
    const gridEnd = addDays(todayStr, 6 - dayOfWeek);
    const gridStart = addDays(gridEnd, -(numWeeks * 7 - 1));

    const cols: { date: string; count: number; isFuture: boolean; monthLabel?: string }[][] = [];
    let activeDays = 0;
    let totalCount = 0;
    let cursor = gridStart;
    let lastMonth = '';

    for (let w = 0; w < numWeeks; w++) {
      const col: { date: string; count: number; isFuture: boolean; monthLabel?: string }[] = [];
      for (let d = 0; d < 7; d++) {
        const isFuture = cursor > todayStr;
        const count = isFuture ? 0 : countsByDate.get(cursor) ?? 0;
        if (count > 0) {
          activeDays += 1;
          totalCount += count;
        }
        const monthShort = new Date(
          Number(cursor.slice(0, 4)),
          Number(cursor.slice(5, 7)) - 1,
          Number(cursor.slice(8, 10))
        ).toLocaleDateString(undefined, { month: 'short' });
        let monthLabel: string | undefined;
        if (d === 0 && monthShort !== lastMonth) {
          monthLabel = monthShort;
          lastMonth = monthShort;
        }
        col.push({ date: cursor, count, isFuture, monthLabel });
        cursor = addDays(cursor, 1);
      }
      cols.push(col);
    }

    return {
      weeks: cols,
      totalDaysActive: activeDays,
      totalChaptersInWindow: totalCount,
    };
  }, [countsByDate, showFullYear]);

  const cellColor = (count: number, isFuture: boolean): string => {
    if (isFuture) return 'bg-slate-100/40 dark:bg-slate-800/30';
    if (count === 0) return 'bg-slate-200/70 dark:bg-slate-800';
    if (count === 1) return 'bg-emerald-300 dark:bg-emerald-900';
    if (count <= 3) return 'bg-emerald-500 dark:bg-emerald-600';
    return 'bg-emerald-600 dark:bg-emerald-400';
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 shadow-sm space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-emerald-500" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Reading Consistency
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            · {totalDaysActive} active day{totalDaysActive === 1 ? '' : 's'} · {totalChaptersInWindow} ch
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => setShowFullYear(false)}
            className={`px-2 py-1 rounded-lg font-medium transition-colors ${
              !showFullYear
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            6 Mo
          </button>
          <button
            type="button"
            onClick={() => setShowFullYear(true)}
            className={`px-2 py-1 rounded-lg font-medium transition-colors ${
              showFullYear
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            1 Year
          </button>
        </div>
      </div>

      {/* Scrollable Heatmap Grid */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-1 min-w-max">
          {weeks.map((col, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-1">
              <div className="h-3.5 text-[9px] text-slate-400 dark:text-slate-500 leading-none select-none">
                {col.find((c) => c.monthLabel)?.monthLabel ?? ''}
              </div>
              {col.map((cell) => (
                <button
                  key={cell.date}
                  type="button"
                  disabled={cell.isFuture}
                  onMouseEnter={() => setHovered({ date: cell.date, count: cell.count })}
                  onFocus={() => setHovered({ date: cell.date, count: cell.count })}
                  onClick={() => setHovered({ date: cell.date, count: cell.count })}
                  title={`${formatDisplayDate(cell.date, { month: 'short', day: 'numeric', year: 'numeric' })}: ${cell.count} chapter${cell.count === 1 ? '' : 's'}`}
                  aria-label={`${cell.date}: ${cell.count} chapters read`}
                  className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-[3px] transition-transform hover:scale-125 focus:scale-125 focus:outline-none ${cellColor(
                    cell.count,
                    cell.isFuture
                  )}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Footer Tooltip + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>
          {hovered ? (
            <>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {formatDisplayDate(hovered.date, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
              {` — ${hovered.count} chapter${hovered.count === 1 ? '' : 's'} read`}
            </>
          ) : (
            'Hover or tap any square to inspect a day'
          )}
        </span>

        <div className="flex items-center gap-1">
          <span>Less</span>
          <span className="w-2.5 h-2.5 rounded-[2px] bg-slate-200/70 dark:bg-slate-800" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-300 dark:bg-emerald-900" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500 dark:bg-emerald-600" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-600 dark:bg-emerald-400" />
          <span>More</span>
        </div>
      </div>
    </section>
  );
};
