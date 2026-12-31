import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Calendar, Check, Cloud, CloudOff, Database, Download, ExternalLink, Loader2, LogOut, Moon, Plus, RefreshCw, RotateCcw, Sparkles, Sun, Trash2, Upload, Users, Wifi } from 'lucide-react';
import type { CloudSyncStatus, CloudUser } from '../services/cloudSync';
import {
  clearChapterCache,
  getCacheStats,
} from '../services/bibleApi';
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
  profiles: ProfileSummary[];
  activeProfileId: string;
  availableTranslations: TranslationMeta[];
  updateState: DesktopUpdateState;
  onCheckUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string, color: ProfileColor) => void;
  onRenameProfile: (id: string, name: string, color: ProfileColor) => void;
  onDeleteProfile: (id: string) => void;
  onUpdatePreferences: (partial: Partial<AppPreferences>) => void;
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
  profiles,
  activeProfileId,
  availableTranslations,
  updateState,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onSelectProfile,
  onCreateProfile,
  onRenameProfile,
  onDeleteProfile,
  onUpdatePreferences,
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
  const activeProfile = profiles.find((p) => p.id === activeProfileId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cacheStats, setCacheStats] = useState(getCacheStats());
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [syncUrlInput, setSyncUrlInput] = useState(() => getSyncServerUrl());

  // Add/rename profile UI
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileColor, setNewProfileColor] = useState<ProfileColor>('indigo');
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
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

      {/* Local Device Profiles Management */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-start gap-2.5">
          <Users className="w-5 h-5 text-emerald-500 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Local Device Profiles
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Switch between separate reading plans, progress, notes, highlights, and prayers stored on this device.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {profiles.map((p) => {
            const st = PROFILE_COLOR_STYLES[p.color] ?? PROFILE_COLOR_STYLES.emerald;
            const isActive = p.id === activeProfileId;
            const isEditing = editingProfileId === p.id;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  isActive
                    ? 'bg-emerald-500/8 border-emerald-500/40'
                    : 'bg-slate-50 dark:bg-[#0f172a]/70 border-slate-200 dark:border-slate-700/80'
                }`}
              >
                {isEditing ? (
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex items-center gap-1">
                      {COLOR_OPTIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditColor(c)}
                          className={`w-4 h-4 rounded-full ${PROFILE_COLOR_STYLES[c].dot} ${
                            editColor === c ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white dark:ring-offset-[#0f172a]' : ''
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (editName.trim()) {
                          onRenameProfile(p.id, editName.trim(), editColor);
                        }
                        setEditingProfileId(null);
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-600 text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingProfileId(null)}
                      className="px-2 py-1 text-xs text-slate-500"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${st.bg} ${st.text}`}
                      >
                        {p.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          {p.name}
                          {isActive && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                              Active
                            </span>
                          )}
                        </div>
                        {typeof p.chaptersRead === 'number' && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {p.chaptersRead} / 1,189 chapters
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => onSelectProfile(p.id)}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white"
                        >
                          Switch
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProfileId(p.id);
                          setEditName(p.name);
                          setEditColor(p.color);
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700"
                      >
                        Edit
                      </button>
                      {profiles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteProfile(p.id)}
                          aria-label={`Delete profile ${p.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newProfileName.trim()) return;
            onCreateProfile(newProfileName.trim(), newProfileColor);
            setNewProfileName('');
          }}
          className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60"
        >
          <input
            type="text"
            value={newProfileName}
            onChange={(e) => setNewProfileName(e.target.value)}
            placeholder="Add another family member..."
            className="flex-1 min-w-[180px] px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100"
          />
          <div className="flex items-center gap-1">
            {COLOR_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewProfileColor(c)}
                className={`w-5 h-5 rounded-full ${PROFILE_COLOR_STYLES[c].dot} ${
                  newProfileColor === c ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white dark:ring-offset-[#1e293b]' : ''
                }`}
              />
            ))}
          </div>
          <button
            type="submit"
            disabled={!newProfileName.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Profile
          </button>
        </form>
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
        </section>
      </div>

      {/* Bible Translations */}
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <BookOpen className="w-5 h-5 text-emerald-500 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Bible Translations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {availableTranslations.length} translations ready to read, compare, search, and cache offline — no setup required.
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
            return (
              <div
                key={tr.code}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0f172a]/80 border border-slate-200/80 dark:border-slate-700/70 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tr.code}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    Ready
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{tr.name}</div>
                <button
                  type="button"
                  onClick={() => onUpdatePreferences({ translation: tr.code })}
                  className={`text-[11px] font-medium ${
                    isDefault
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {isDefault ? 'Default translation' : 'Set as default'}
                </button>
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
