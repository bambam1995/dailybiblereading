import React from 'react';
import {
  BookMarked,
  BookOpen,
  Cloud,
  LayoutDashboard,
  Library,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import type { CloudSyncStatus, CloudUser } from '../services/cloudSync';
import type { AppView, ProfileSummary } from '../types/bible';
import { PROFILE_COLOR_STYLES } from './ProfileSwitcher';

interface NavigationProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  totalRead: number;
  totalChapters: number;
  percentComplete: number;
  streak: number;
  activeProfile: ProfileSummary;
  cloudUser?: CloudUser | null;
  cloudSyncStatus?: CloudSyncStatus;
}

const NAV_ITEMS: { id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Today', icon: LayoutDashboard },
  { id: 'books', label: 'Books', icon: Library },
  { id: 'reader', label: 'Reader', icon: BookOpen },
  { id: 'study', label: 'Study', icon: BookMarked },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Navigation: React.FC<NavigationProps> = ({
  activeView,
  onSelectView,
  theme,
  onToggleTheme,
  totalRead,
  totalChapters,
  percentComplete,
  streak,
  activeProfile,
  cloudUser,
  cloudSyncStatus,
}) => {
  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:w-64 z-30 bg-white dark:bg-[#0f172a] border-r border-slate-200 dark:border-slate-800/80">
        {/* Brand */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200/70 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => onSelectView('dashboard')}
            className="flex items-center gap-3 text-left group"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center ring-1 ring-emerald-500/25 group-hover:bg-emerald-500/20 transition-colors">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Daily Bible
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                Reading &amp; Tracker
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Active User Profile Badge (opens Settings) */}
        <div className="px-3 pt-4">
          {(() => {
            const st = PROFILE_COLOR_STYLES[activeProfile.color] ?? PROFILE_COLOR_STYLES.emerald;
            return (
              <button
                type="button"
                onClick={() => onSelectView('settings')}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#1e293b]/80 hover:border-emerald-500/40 transition-colors text-left"
              >
                {cloudUser?.photoURL ? (
                  <img
                    src={cloudUser.photoURL}
                    alt=""
                    className="w-6 h-6 rounded-full object-cover ring-1 ring-slate-600/40 shrink-0"
                  />
                ) : (
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${st.bg} ${st.text}`}
                  >
                    {(activeProfile.name || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {activeProfile.name || 'My Reading'}
                </span>
              </button>
            );
          })()}
        </div>

        {/* Navigation links */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectView(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 ring-1 ring-emerald-500/25'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-emerald-600 dark:text-emerald-400' : ''}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Compact Progress Footer */}
        <div className="p-4 m-3 rounded-2xl bg-slate-50 dark:bg-[#1e293b]/70 border border-slate-200/80 dark:border-slate-700/60">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-medium text-slate-700 dark:text-slate-300">Bible Progress</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {percentComplete.toFixed(1)}%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, percentComplete))}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2.5 tabular-nums">
            <span>
              {totalRead.toLocaleString()} / {totalChapters.toLocaleString()} ch
            </span>
            <span>{streak}d streak</span>
          </div>
          {cloudUser && (
            <button
              type="button"
              onClick={() => onSelectView('settings')}
              className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/60 w-full flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Cloud className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">{cloudUser.displayName || cloudUser.email || 'Synced'}</span>
              </span>
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                {cloudSyncStatus === 'syncing' ? 'Syncing' : 'Synced'}
              </span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800/90 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectView(id)}
                className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <div
                  className={`px-2.5 py-1 rounded-full transition-colors ${
                    active ? 'bg-emerald-500/15' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
