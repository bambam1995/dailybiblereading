import React, { useEffect, useRef, useState } from 'react';
import { Bell, BookOpen, Calendar, Check, Cloud, CloudOff, Database, Download, ExternalLink, Loader2, LogOut, Moon, RefreshCw, RotateCcw, Sparkles, Sun, Trash2, Upload, User, Wifi, X } from 'lucide-react';
import { TOTAL_CHAPTERS } from '../data/bibleBooks';
import type { CloudSyncStatus, CloudUser } from '../services/cloudSync';
import {
  clearChapterCache,
  fetchChapter,
  getCacheStats,
} from '../services/bibleApi';
import {
  OFFLINE_DOWNLOADABLE_TRANSLATIONS,
  deleteOfflineTranslation,
  downloadFullTranslation,
  getOfflineTranslationCounts,
} from '../services/offlineBibles';
import { DEFAULT_REMINDERS, sendTestReminder, syncDailyReminders } from '../services/reminders';
import {
  exportProgressToCsv,
  exportStateToJson,
  getSyncServerUrl,
  parseImportedBackup,
  setSyncServerUrl,
  apiUrl,
} from '../services/storage';
import type {
  AppPreferences,
  AppState,
  FamilyGroup,
  FamilyMemberProgress,
  FamilyPrayerItem,
  FontSize,
  ProfileColor,
  ProfileSummary,
  ReminderConfig,
  TranslationCode,
  TranslationMeta,
} from '../types/bible';
import { FamilyCard } from './FamilyCard';
import { getJan1OfYear, toLocalDateString } from '../utils/dateStats';
import { READING_PLANS } from '../utils/readingPlans';
import {
  APP_VERSION,
  PLAY_STORE_URL,
  RELEASES_PAGE_URL,
  detectPlatformLabel,
  isAndroidNativeApp,
} from '../services/updater';
import type { DesktopUpdateState } from '../vite-env';
import { PROFILE_COLOR_STYLES } from './ProfileSwitcher';

interface SettingsProps {
  state: AppState;
  activeProfile: ProfileSummary;
  availableTranslations: TranslationMeta[];
  updateState: DesktopUpdateState;
  onCheckUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onRenameProfile: (id: string, name: string, color: ProfileColor) => void;
  onUpdatePreferences: (partial: Partial<AppPreferences>) => void;
  onOpenHighlighterManager: () => void;
  onReplaceState: (newState: AppState, message: string) => void;
  onResetAll: () => void;
  onNotify: (message: string) => void;
  cloudUser: CloudUser | null;
  cloudSyncStatus: CloudSyncStatus;
  cloudBusy: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onSyncCloudNow: () => void;
  onDeleteCloudData: () => void;
  familyGroup: FamilyGroup | null;
  familyMembers: FamilyMemberProgress[];
  familyPrayers: FamilyPrayerItem[];
  familyBusy: boolean;
  onCreateFamily: (familyName: string, displayName: string, color: ProfileColor) => void;
  onJoinFamily: (code: string, displayName: string, color: ProfileColor) => void;
  onUpdateMyFamilyProfile: (displayName: string, color: ProfileColor) => void;
  onRegenerateFamilyCode: () => void;
  onRemoveFamilyMember: (targetUid: string) => void;
  onLeaveFamily: () => void;
  onDeleteFamily: () => void;
  onCopyFamilyInvite: (code: string) => void;
  onShareFamilyInvite: (familyName: string, code: string) => void;
}

interface NetworkInfo {
  localUrl?: string;
  lanUrl?: string | null;
  tailscaleUrl?: string | null;
}

const COLOR_OPTIONS: ProfileColor[] = ['emerald', 'sky', 'amber', 'indigo', 'rose'];

export const Settings: React.FC<SettingsProps> = ({
  state,
  activeProfile,
  availableTranslations,
  updateState,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onRenameProfile,
  onUpdatePreferences,
  onOpenHighlighterManager,
  onReplaceState,
  onResetAll,
  onNotify,
  cloudUser,
  cloudSyncStatus,
  cloudBusy,
  onGoogleSignIn,
  onGoogleSignOut,
  onSyncCloudNow,
  onDeleteCloudData,
  familyGroup,
  familyMembers,
  familyPrayers,
  familyBusy,
  onCreateFamily,
  onJoinFamily,
  onUpdateMyFamilyProfile,
  onRegenerateFamilyCode,
  onRemoveFamilyMember,
  onLeaveFamily,
  onDeleteFamily,
  onCopyFamilyInvite,
  onShareFamilyInvite,
}) => {
  const { preferences } = state;
  const chaptersReadCount = Object.values(state.chapters).filter((c) => c?.completed).length;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cacheStats, setCacheStats] = useState(getCacheStats());
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [syncUrlInput, setSyncUrlInput] = useState(() => getSyncServerUrl());

  // Offline Bible download state (IndexedDB)
  const [offlineCounts, setOfflineCounts] = useState<Record<string, number>>({});
  const [downloadingTr, setDownloadingTr] = useState<TranslationCode | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<{ done: number; total: number; failed: number }>({
    done: 0,
    total: TOTAL_CHAPTERS,
    failed: 0,
  });
  const downloadAbortRef = useRef<AbortController | null>(null);

  // Daily Reminder state
  const reminders: ReminderConfig = preferences.reminders ?? DEFAULT_REMINDERS;
  const [reminderBusy, setReminderBusy] = useState(false);

  useEffect(() => {
    getOfflineTranslationCounts().then(setOfflineCounts).catch(() => {});
    return () => {
      downloadAbortRef.current?.abort();
    };
  }, []);

  const handleDownloadTranslation = async (code: TranslationCode) => {
    if (downloadingTr) return;
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    setDownloadingTr(code);
    setDownloadProgress({ done: offlineCounts[code] ?? 0, total: TOTAL_CHAPTERS, failed: 0 });
    try {
      const res = await downloadFullTranslation(
        code,
        (bookId, ch) => fetchChapter(code, bookId, ch, preferences.apiKeys),
        (info) => {
          setDownloadProgress(info);
          setOfflineCounts((prev) => ({ ...prev, [code]: info.done }));
        },
        controller.signal
      );
      if (res.cancelled) {
        onNotify(`${code} offline download paused (${res.completed}/${TOTAL_CHAPTERS} saved).`);
      } else if (res.failed > 0) {
        onNotify(`${code}: ${res.completed}/${TOTAL_CHAPTERS} saved offline (${res.failed} failed — tap again to resume).`);
      } else {
        onNotify(`${code} downloaded completely for offline reading!`);
      }
    } finally {
      downloadAbortRef.current = null;
      setDownloadingTr(null);
      getOfflineTranslationCounts().then(setOfflineCounts).catch(() => {});
    }
  };

  const handleDeleteOffline = async (code: TranslationCode) => {
    await deleteOfflineTranslation(code);
    setOfflineCounts((prev) => ({ ...prev, [code]: 0 }));
    onNotify(`Removed offline ${code} pack.`);
  };

  const handleUpdateReminders = async (patch: Partial<ReminderConfig>) => {
    const next: ReminderConfig = { ...reminders, ...patch };
    onUpdatePreferences({ reminders: next });
    setReminderBusy(true);
    try {
      const res = await syncDailyReminders(next);
      onNotify(res.message);
    } finally {
      setReminderBusy(false);
    }
  };

  const handleTestReminder = async () => {
    setReminderBusy(true);
    try {
      const res = await sendTestReminder();
      onNotify(res.message);
    } finally {
      setReminderBusy(false);
    }
  };

  // Edit own profile UI
  const [editingMyProfile, setEditingMyProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<ProfileColor>('emerald');

  useEffect(() => {
    fetch(apiUrl('/api/network'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setNetworkInfo(data);
      })
      .catch(() => {});
  }, []);

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        const { state: imported, summary } = parseImportedBackup(text, file.name, state);
        onReplaceState(imported, summary);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to import backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleClearCache = () => {
    clearChapterCache();
    setCacheStats(getCacheStats());
    onNotify('Offline chapter cache cleared.');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Editing settings for{' '}
          <strong className="text-emerald-600 dark:text-emerald-400">
            {activeProfile?.name ?? 'My Reading'}
          </strong>
          .
        </p>
      </header>

      {/* Cloud Sync (Google Sign-In) */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {cloudSyncStatus === 'offline' || cloudSyncStatus === 'error' ? (
              <CloudOff className="w-5 h-5 text-amber-500 mt-0.5" />
            ) : (
              <Cloud className="w-5 h-5 text-sky-500 mt-0.5" />
            )}
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Cloud Sync (Google Sign-In)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Optional — keep your reading progress, notes, highlights, and prayers synced across your phone, tablet, and computer.
              </p>
            </div>
          </div>

          {cloudUser && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                cloudSyncStatus === 'syncing'
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : cloudSyncStatus === 'error' || cloudSyncStatus === 'offline'
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {cloudSyncStatus === 'syncing' && <Loader2 className="w-3 h-3 animate-spin" />}
              {cloudSyncStatus === 'syncing'
                ? 'Syncing…'
                : cloudSyncStatus === 'offline'
                  ? 'Offline'
                  : cloudSyncStatus === 'error'
                    ? 'Sync paused'
                    : 'Synced'}
            </span>
          )}
        </div>

        {cloudUser ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0f172a]/80 border border-slate-200/80 dark:border-slate-700/70">
              <div className="flex items-center gap-3 min-w-0">
                {cloudUser.photoURL ? (
                  <img
                    src={cloudUser.photoURL}
                    alt=""
                    className="w-9 h-9 rounded-full object-cover ring-1 ring-emerald-500/40 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-sm font-bold shrink-0">
                    {(cloudUser.displayName || cloudUser.email || 'G').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {cloudUser.displayName || 'Google Account'}
                  </div>
                  {cloudUser.email && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {cloudUser.email}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={cloudBusy || cloudSyncStatus === 'syncing'}
                  onClick={onSyncCloudNow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={onGoogleSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                API keys stay strictly on your device and are never uploaded.
              </span>
              <button
                type="button"
                onClick={() => setConfirmDeleteCloud(true)}
                className="text-rose-600 dark:text-rose-400 hover:underline font-medium"
              >
                Delete Cloud Copy
              </button>
            </div>

            {confirmDeleteCloud && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-rose-800 dark:text-rose-200">
                  Delete your synced cloud copy and sign out? Local data on this device stays safe.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCloud(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => {
                      setConfirmDeleteCloud(false);
                      onDeleteCloudData();
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
                  >
                    Delete Cloud Copy
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={cloudBusy}
            onClick={onGoogleSignIn}
            className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 dark:border-slate-600 shadow-sm disabled:opacity-50 transition-colors"
          >
            {cloudBusy ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
            ) : (
              <Cloud className="w-4 h-4 text-sky-600" />
            )}
            {cloudBusy ? 'Signing in…' : 'Sign in with Google'}
          </button>
        )}
      </section>

      {/* Cloud Family Group (Invite Codes) */}
      <FamilyCard
        variant="settings"
        cloudUser={cloudUser}
        familyGroup={familyGroup}
        familyMembers={familyMembers}
        familyPrayers={familyPrayers}
        busy={familyBusy}
        onCreateFamily={onCreateFamily}
        onJoinFamily={onJoinFamily}
        onUpdateMyProfile={onUpdateMyFamilyProfile}
        onRegenerateCode={onRegenerateFamilyCode}
        onRemoveMember={onRemoveFamilyMember}
        onLeaveFamily={onLeaveFamily}
        onDeleteFamily={onDeleteFamily}
        onCopyInvite={onCopyFamilyInvite}
        onShareInvite={onShareFamilyInvite}
      />

      {/* Your Profile (Single Account on This Device) */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-start gap-2.5">
          <User className="w-5 h-5 text-emerald-500 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Your Profile
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Your personal display name and accent color on this device. To link with family as accountability partners, use Family Group above.
            </p>
          </div>
        </div>

        {(() => {
          const st = PROFILE_COLOR_STYLES[activeProfile.color] ?? PROFILE_COLOR_STYLES.emerald;
          return (
            <div className="p-3.5 rounded-xl border bg-emerald-500/8 border-emerald-500/40 flex flex-wrap items-center justify-between gap-2">
              {editingMyProfile ? (
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    aria-label="Profile display name"
                    className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex items-center gap-1">
                    {COLOR_OPTIONS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setEditColor(c)}
                        aria-label={`Accent color ${c}`}
                        className={`w-4 h-4 rounded-full ${PROFILE_COLOR_STYLES[c].dot} ${
                          editColor === c
                            ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white dark:ring-offset-[#0f172a]'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (editName.trim()) {
                        onRenameProfile(activeProfile.id, editName.trim(), editColor);
                      }
                      setEditingMyProfile(false);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-600 text-white"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingMyProfile(false)}
                    className="px-2 py-1 text-xs text-slate-500"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2.5">
                    {cloudUser?.photoURL ? (
                      <img
                        src={cloudUser.photoURL}
                        alt=""
                        className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-600/40 shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${st.bg} ${st.text}`}
                      >
                        {activeProfile.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        {activeProfile.name}
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                          You
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {chaptersReadCount} / 1,189 chapters
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingMyProfile(true);
                      setEditName(activeProfile.name);
                      setEditColor(activeProfile.color);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700"
                  >
                    Edit
                  </button>
                </>
              )}
            </div>
          );
        })()}
      </section>

      {/* Reading Plan Selector (All 7 plans) */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Reading Plan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Switch plans anytime without losing any completed chapters or notes.
            </p>
          </div>
          {preferences.catchUp.mode === 'rebalance' && (
            <button
              type="button"
              onClick={() => onUpdatePreferences({ catchUp: { mode: 'none' } })}
              className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
            >
              Reset Catch-Up Rebalance
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {READING_PLANS.map((plan) => {
            const active = preferences.plan === plan.id;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => onUpdatePreferences({ plan: plan.id })}
                className={`text-left p-4 rounded-2xl border transition-all flex flex-col justify-between gap-2 ${
                  active
                    ? 'bg-emerald-500/12 border-emerald-500/50 ring-1 ring-emerald-500/30'
                    : 'bg-slate-50 dark:bg-[#0f172a]/70 border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {plan.shortName}
                    </span>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    {plan.description}
                  </p>
                </div>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  {plan.paceLabel}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Start Date & Appearance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 space-y-3.5 shadow-sm">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-sky-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Plan Start Date
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Determines Day Number, Days Left, Percent of Year, and Pace Indicator. Leap years are handled automatically.
          </p>
          <input
            type="date"
            value={preferences.startDate}
            onChange={(e) => {
              if (e.target.value) onUpdatePreferences({ startDate: e.target.value });
            }}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdatePreferences({ startDate: getJan1OfYear() })}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              Jan 1 ({new Date().getFullYear()})
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ startDate: toLocalDateString() })}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              Start Today
            </button>
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 space-y-4 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Appearance &amp; Reader Defaults
          </h2>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onUpdatePreferences({ theme: 'dark' })}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                preferences.theme === 'dark'
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-slate-50 dark:bg-[#0f172a] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Moon className="w-4 h-4" />
              Dark Mode
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ theme: 'light' })}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                preferences.theme === 'light'
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-slate-50 dark:bg-[#0f172a] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Sun className="w-4 h-4" />
              Light Mode
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Reader Font
              </label>
              <select
                value={preferences.fontFamily}
                onChange={(e) =>
                  onUpdatePreferences({ fontFamily: e.target.value as 'serif' | 'sans' })
                }
                className="w-full px-3 py-2 rounded-xl text-xs font-medium bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-200"
              >
                <option value="serif">Serif (Lora / Georgia)</option>
                <option value="sans">Sans-serif (Inter)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Text Size
              </label>
              <select
                value={preferences.fontSize}
                onChange={(e) => onUpdatePreferences({ fontSize: e.target.value as FontSize })}
                className="w-full px-3 py-2 rounded-xl text-xs font-medium bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-200"
              >
                <option value="sm">Small (S)</option>
                <option value="md">Medium (M)</option>
                <option value="lg">Large (L)</option>
                <option value="xl">Extra Large (XL)</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdatePreferences({
                redLettersEnabled: preferences.redLettersEnabled === false ? true : false,
              })
            }
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-left hover:border-rose-500/40 transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Red Letters (Words of Jesus)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Highlight Christ’s words in crimson where supported
              </div>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                preferences.redLettersEnabled !== false
                  ? 'bg-rose-500/20 text-red-700 dark:text-rose-300 ring-1 ring-rose-500/35'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              {preferences.redLettersEnabled !== false ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenHighlighterManager}
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-left hover:border-emerald-500/40 transition-colors"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Custom Highlighters
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                {(preferences.customHighlighters ?? []).length > 0 ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      {(preferences.customHighlighters ?? []).slice(0, 8).map((hl) => (
                        <span
                          key={hl.id}
                          title={hl.name}
                          className="w-2.5 h-2.5 rounded-full ring-1 ring-white/15"
                          style={{ backgroundColor: hl.color }}
                        />
                      ))}
                    </span>
                    <span>
                      {(preferences.customHighlighters ?? []).length} custom{' '}
                      {(preferences.customHighlighters ?? []).length === 1
                        ? 'highlighter'
                        : 'highlighters'}
                    </span>
                  </>
                ) : (
                  <span>Create your own highlight colors &amp; study labels</span>
                )}
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/35">
              Manage
            </span>
          </button>
        </section>
      </div>

      {/* Daily Reading Reminders */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Bell className="w-5 h-5 text-amber-500 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Daily Reading Reminders
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Gentle offline notifications on the Android app (and browser prompt on web/desktop).
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={reminderBusy}
            onClick={() => handleUpdateReminders({ enabled: !reminders.enabled })}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
              reminders.enabled
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {reminders.enabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0f172a]/70 border border-slate-200 dark:border-slate-700/70 space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Morning Reminder Time
            </label>
            <input
              type="time"
              value={reminders.time}
              disabled={!reminders.enabled || reminderBusy}
              onChange={(e) => {
                if (e.target.value) handleUpdateReminders({ time: e.target.value });
              }}
              className="w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 disabled:opacity-50"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0f172a]/70 border border-slate-200 dark:border-slate-700/70 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Evening Streak-Saver
              </label>
              <button
                type="button"
                disabled={!reminders.enabled || reminderBusy}
                onClick={() => handleUpdateReminders({ eveningNudge: !reminders.eveningNudge })}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold disabled:opacity-50 ${
                  reminders.eveningNudge && reminders.enabled
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                }`}
              >
                {reminders.eveningNudge ? 'On' : 'Off'}
              </button>
            </div>
            <input
              type="time"
              value={reminders.eveningTime}
              disabled={!reminders.enabled || !reminders.eveningNudge || reminderBusy}
              onChange={(e) => {
                if (e.target.value) handleUpdateReminders({ eveningTime: e.target.value });
              }}
              className="w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 disabled:opacity-50"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={reminderBusy}
          onClick={handleTestReminder}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50"
        >
          <Bell className="w-3.5 h-3.5" />
          Send Test Notification
        </button>
      </section>

      {/* Bible Translations */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <BookOpen className="w-5 h-5 text-emerald-500 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Bible Translations &amp; Full Offline Packs
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {availableTranslations.length} translations ready — download a full 1,189-chapter pack for instant reading with zero internet.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearCache}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Cache ({cacheStats.count}/{cacheStats.max})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {availableTranslations.map((tr) => {
            const isDefault = preferences.translation === tr.code;
            const supportsOffline = OFFLINE_DOWNLOADABLE_TRANSLATIONS.includes(tr.code);
            const savedCount = offlineCounts[tr.code] ?? 0;
            const isComplete = savedCount >= TOTAL_CHAPTERS;
            const isDownloading = downloadingTr === tr.code;
            const pct = isDownloading
              ? Math.round((downloadProgress.done / TOTAL_CHAPTERS) * 100)
              : Math.round((savedCount / TOTAL_CHAPTERS) * 100);
            return (
              <div
                key={tr.code}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0f172a]/80 border border-slate-200/80 dark:border-slate-700/70 space-y-2 flex flex-col justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {tr.code}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        isComplete
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {isComplete ? 'Offline Ready' : 'Ready'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{tr.name}</div>
                </div>

                {supportsOffline && (isDownloading || savedCount > 0) && (
                  <div className="space-y-1">
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sky-500 transition-all"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {savedCount.toLocaleString()} / {TOTAL_CHAPTERS.toLocaleString()} ch ({pct}%)
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onUpdatePreferences({ translation: tr.code })}
                    className={`text-[11px] font-medium ${
                      isDefault
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    {isDefault ? 'Default' : 'Set default'}
                  </button>

                  {supportsOffline && (
                    <div className="flex items-center gap-1">
                      {isDownloading ? (
                        <button
                          type="button"
                          onClick={() => downloadAbortRef.current?.abort()}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25"
                        >
                          <X className="w-3 h-3" />
                          Pause
                        </button>
                      ) : isComplete ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteOffline(tr.code)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(downloadingTr)}
                          onClick={() => handleDownloadTranslation(tr.code)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 disabled:opacity-40"
                        >
                          {savedCount > 0 ? (
                            <>
                              <RefreshCw className="w-3 h-3" />
                              Resume
                            </>
                          ) : (
                            <>
                              <Download className="w-3 h-3" />
                              Offline
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Export / Import Backups */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-start gap-2.5">
          <Database className="w-5 h-5 text-emerald-500 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Backup &amp; Restore ({activeProfile?.name ?? 'Active Profile'})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Export reading log, dates, notes, highlights, prayers, and settings anytime.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              exportStateToJson(state, activeProfile?.name);
              onNotify('JSON backup downloaded.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={() => {
              exportProgressToCsv(state, activeProfile?.name);
              onNotify('CSV spreadsheet backup downloaded.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-sky-600 hover:bg-sky-500 text-white transition-colors"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <Upload className="w-4 h-4" />
            Import JSON / CSV
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            onChange={handleFileImport}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors ml-auto"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Profile
          </button>
        </div>

        {confirmReset && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium text-rose-800 dark:text-rose-200">
              Reset all progress for <strong>{activeProfile?.name ?? 'this profile'}</strong>?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white"
              >
                Yes, Reset Profile
              </button>
            </div>
          </div>
        )}
      </section>

      {/* App Updates */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-5 h-5 text-sky-500 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                App Updates
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Current version: <strong className="text-slate-700 dark:text-slate-200">v{APP_VERSION}</strong> · {detectPlatformLabel()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAndroidNativeApp() ? (
              <a
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Check on Google Play
              </a>
            ) : (
              <>
                {updateState.status === 'ready' ? (
                  <button
                    type="button"
                    onClick={onInstallUpdate}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Restart &amp; Install v{updateState.version}
                  </button>
                ) : updateState.status === 'available' ? (
                  <button
                    type="button"
                    onClick={onDownloadUpdate}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Update to v{updateState.version}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                    onClick={onCheckUpdates}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
                  >
                    {updateState.status === 'checking' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    {updateState.status === 'checking' ? 'Checking…' : 'Check for Updates'}
                  </button>
                )}

                <a
                  href={updateState.releaseUrl || RELEASES_PAGE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Releases
                  <ExternalLink className="w-3 h-3" />
                </a>
              </>
            )}
          </div>
        </div>

        {isAndroidNativeApp() && (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Updates are delivered automatically through Google Play.
          </div>
        )}

        {updateState.status === 'downloading' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-sky-600 dark:text-sky-400 font-medium">
              <span>Downloading v{updateState.version}…</span>
              <span className="tabular-nums">{updateState.percent}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-500 transition-all duration-300"
                style={{ width: `${updateState.percent}%` }}
              />
            </div>
          </div>
        )}

        {updateState.status === 'up_to_date' && (
          <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            You’re running the latest version (v{APP_VERSION}).
          </div>
        )}

        {updateState.status === 'ready' && (
          <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            Update v{updateState.version} is downloaded and ready. Click Restart &amp; Install — your progress and notes stay safe.
          </div>
        )}

        {updateState.status === 'available' && (
          <div className="text-xs text-sky-600 dark:text-sky-400 font-medium">
            Version v{updateState.version} is available! Updating never deletes your saved reading progress or notes.
          </div>
        )}

        {updateState.status === 'error' && (
          <div className="text-xs text-amber-600 dark:text-amber-400">
            Could not check for updates right now. ({updateState.error || 'Offline'})
          </div>
        )}
      </section>

      {/* Optional Self-Hosted Sync Server (for standalone Android / remote devices) */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 space-y-3 shadow-sm">
        <div className="flex items-center gap-2">
          <Wifi className="w-4 h-4 text-indigo-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Self-Hosted Sync Server &amp; Network Access
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Optional: on standalone Android or web builds, enter your own home server URL (e.g., <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">http://your-server:4500</code>) to sync profiles and progress.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={syncUrlInput}
            onChange={(e) => setSyncUrlInput(e.target.value)}
            placeholder="Leave blank for local / same-origin mode"
            className="flex-1 min-w-[200px] px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => {
              setSyncServerUrl(syncUrlInput);
              onNotify(syncUrlInput.trim() ? 'Sync server saved. Reload to sync.' : 'Switched to local mode.');
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
          >
            Save
          </button>
          {syncUrlInput && (
            <button
              type="button"
              onClick={() => {
                setSyncUrlInput('');
                setSyncServerUrl('');
                onNotify('Cleared sync server URL.');
              }}
              className="px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              Clear
            </button>
          )}
        </div>

        {networkInfo && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
            {[
              { label: 'Local', url: networkInfo.localUrl },
              { label: 'LAN', url: networkInfo.lanUrl },
              { label: 'Tailscale', url: networkInfo.tailscaleUrl },
            ]
              .filter((x): x is { label: string; url: string } => Boolean(x.url))
              .map((item) => (
                <a
                  key={item.label}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-700/70 hover:border-indigo-500/40 text-slate-700 dark:text-slate-300 transition-colors"
                >
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    {item.label}
                  </span>
                  <span className="truncate font-mono text-[11px] flex items-center gap-1">
                    {item.url}
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </span>
                </a>
              ))}
          </div>
        )}
      </section>
    </div>
  );
};
