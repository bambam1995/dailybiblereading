import React, { useState } from 'react';
import { Calendar, CheckCircle2, Flame, Pencil, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { CompletionStats, StreakStats, YearlyStats } from '../utils/dateStats';
import { formatDisplayDate, getJan1OfYear, toLocalDateString } from '../utils/dateStats';
import type { PaceStatus } from '../utils/readingPlans';

interface ProgressStatsProps {
  yearlyStats: YearlyStats;
  completion: CompletionStats;
  streak: StreakStats;
  pace: PaceStatus;
  onChangeStartDate: (newDate: string) => void;
}

export const ProgressStats: React.FC<ProgressStatsProps> = ({
  yearlyStats,
  completion,
  streak,
  pace,
  onChangeStartDate,
}) => {
  const [editingDate, setEditingDate] = useState(false);

  // SVG progress ring geometry
  const size = 96;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ringOffset = circumference - (yearlyStats.percentOfYear / 100) * circumference;

  const paceBadgeStyles: Record<PaceStatus['status'], string> = {
    ahead: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-emerald-500/30',
    on_track: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-sky-500/30',
    behind: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-amber-500/30',
    upcoming: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-indigo-500/30',
    complete: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-emerald-500/30',
  };

  const PaceIcon =
    pace.status === 'ahead' || pace.status === 'complete'
      ? TrendingUp
      : pace.status === 'behind'
        ? TrendingDown
        : pace.status === 'upcoming'
          ? Calendar
          : Minus;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
      {/* Yearly Timeline Card */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 md:p-6 shadow-sm">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Yearly Progress
            </div>
            <div className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
              {formatDisplayDate(yearlyStats.today, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingDate((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shrink-0"
          >
            <Pencil className="w-3 h-3" />
            <span>Start Date</span>
          </button>
        </div>

        {editingDate && (
          <div className="mb-4 p-3 rounded-xl bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/80 space-y-2.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Plan Start Date
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={yearlyStats.startDate}
                onChange={(e) => {
                  if (e.target.value) onChangeStartDate(e.target.value);
                }}
                className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg text-sm bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              />
              <button
                type="button"
                onClick={() => onChangeStartDate(getJan1OfYear())}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
              >
                Jan 1
              </button>
              <button
                type="button"
                onClick={() => onChangeStartDate(toLocalDateString())}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setEditingDate(false)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-5">
          {/* Progress Ring */}
          <div className="relative shrink-0 w-24 h-24">
            <svg className="w-24 h-24 -rotate-90" viewBox={`0 0 ${size} ${size}`}>
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                strokeWidth={strokeWidth}
                className="stroke-slate-200 dark:stroke-slate-700/80"
              />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={ringOffset}
                className="stroke-sky-500 transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums leading-none">
                {yearlyStats.percentOfYear.toFixed(0)}%
              </span>
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                of year
              </span>
            </div>
          </div>

          {/* Yearly numbers */}
          <div className="flex-1 min-w-0 grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Day Number</div>
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {yearlyStats.status === 'upcoming'
                  ? '—'
                  : `Day ${yearlyStats.dayNumber}`}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  {' '}
                  / {yearlyStats.totalDays}
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Days Left</div>
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {yearlyStats.daysLeft}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  {' '}
                  day{yearlyStats.daysLeft === 1 ? '' : 's'}
                </span>
              </div>
            </div>
            <div className="col-span-2">
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all duration-700"
                  style={{ width: `${yearlyStats.percentOfYear}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                <span>
                  Started {formatDisplayDate(yearlyStats.startDate, { month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
                <span className="tabular-nums">
                  {yearlyStats.percentOfYear.toFixed(1)}%
                  {yearlyStats.containsLeapDay ? ' · Leap year' : ''}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Pace Indicator */}
        <div className="mt-4 pt-3.5 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ring-1 ${paceBadgeStyles[pace.status]}`}
          >
            <PaceIcon className="w-3.5 h-3.5" />
            {pace.label}
          </span>
          <span className="text-xs text-slate-600 dark:text-slate-400">{pace.detail}</span>
        </div>
      </section>

      {/* Overall Bible Completion Card */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 md:p-6 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Bible Completion
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {completion.totalRead.toLocaleString()}
                </span>
                <span className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                  / {completion.totalChapters.toLocaleString()} chapters
                </span>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-sm font-bold tabular-nums ring-1 ring-emerald-500/25">
              <CheckCircle2 className="w-4 h-4" />
              {completion.percentComplete.toFixed(1)}%
            </div>
          </div>

          {/* Main progress bar */}
          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700/80 overflow-hidden mb-5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-700"
              style={{ width: `${Math.min(100, Math.max(0, completion.percentComplete))}%` }}
            />
          </div>

          {/* OT vs NT Breakdown */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-300">Old Testament</span>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  {completion.otRead} / {completion.otTotal}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-500"
                  style={{ width: `${completion.otPercent}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {completion.otPercent.toFixed(1)}% complete
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-300">New Testament</span>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  {completion.ntRead} / {completion.ntTotal}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                  style={{ width: `${completion.ntPercent}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {completion.ntPercent.toFixed(1)}% complete
              </div>
            </div>
          </div>
        </div>

        {/* Streak & Books completed */}
        <div className="mt-4 pt-3.5 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {streak.currentStreak} day{streak.currentStreak === 1 ? '' : 's'}
              </span>
              <span className="text-slate-500 dark:text-slate-400"> streak</span>
              {streak.longestStreak > 0 && (
                <span className="text-slate-400 dark:text-slate-500">
                  {' '}
                  · Best {streak.longestStreak}d
                </span>
              )}
            </div>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {completion.booksCompleted}
            </span>
            /66 books done
          </div>
        </div>
      </section>
    </div>
  );
};
