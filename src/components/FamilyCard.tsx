import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Flame,
  Heart,
  Loader2,
  LogOut,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { CloudUser } from '../services/cloudSync';
import type {
  FamilyCheerItem,
  FamilyCheerKind,
  FamilyGroup,
  FamilyMemberProgress,
  FamilyPrayerItem,
  ProfileColor,
} from '../types/bible';
import { PROFILE_COLOR_STYLES } from './ProfileSwitcher';

const COLOR_OPTIONS: ProfileColor[] = ['emerald', 'sky', 'amber', 'indigo', 'rose'];

interface FamilyCardProps {
  variant: 'dashboard' | 'settings';
  cloudUser: CloudUser | null;
  familyGroup: FamilyGroup | null;
  familyMembers: FamilyMemberProgress[];
  familyPrayers: FamilyPrayerItem[];
  familyCheers?: FamilyCheerItem[];
  busy?: boolean;
  onSendCheer?: (toMember: FamilyMemberProgress, kind: FamilyCheerKind, message: string) => void;
  onDeleteCheer?: (cheerId: string) => void;
  onCreateFamily?: (familyName: string, displayName: string, color: ProfileColor) => void;
  onJoinFamily?: (code: string, displayName: string, color: ProfileColor) => void;
  onUpdateMyProfile?: (displayName: string, color: ProfileColor) => void;
  onRegenerateCode?: () => void;
  onRemoveMember?: (targetUid: string) => void;
  onLeaveFamily?: () => void;
  onDeleteFamily?: () => void;
  onOpenSettings?: () => void;
  onOpenFamilyPrayers?: () => void;
  onCopyInvite?: (code: string) => void;
  onShareInvite?: (familyName: string, code: string) => void;
}

function defaultFirstName(user: CloudUser | null): string {
  const raw = user?.displayName?.trim() || user?.email?.split('@')[0] || '';
  if (!raw) return '';
  return raw.split(/\s+/)[0].slice(0, 30);
}

export const FamilyCard: React.FC<FamilyCardProps> = ({
  variant,
  cloudUser,
  familyGroup,
  familyMembers,
  familyPrayers,
  familyCheers = [],
  busy = false,
  onSendCheer,
  onDeleteCheer,
  onCreateFamily,
  onJoinFamily,
  onUpdateMyProfile,
  onRegenerateCode,
  onRemoveMember,
  onLeaveFamily,
  onDeleteFamily,
  onOpenSettings,
  onOpenFamilyPrayers,
  onCopyInvite,
  onShareInvite,
}) => {
  const [createFamilyName, setCreateFamilyName] = useState('');
  const [createDisplayName, setCreateDisplayName] = useState(() => defaultFirstName(cloudUser));
  const [createColor, setCreateColor] = useState<ProfileColor>('emerald');

  const [joinCode, setJoinCode] = useState('');
  const [joinDisplayName, setJoinDisplayName] = useState(() => defaultFirstName(cloudUser));
  const [joinColor, setJoinColor] = useState<ProfileColor>('sky');

  const myMember = useMemo(
    () => (cloudUser ? familyMembers.find((m) => m.uid === cloudUser.uid) ?? null : null),
    [cloudUser, familyMembers]
  );

  const [editingMe, setEditingMe] = useState(false);
  const [myEditName, setMyEditName] = useState('');
  const [myEditColor, setMyEditColor] = useState<ProfileColor>('emerald');
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [confirmLeaveOrDelete, setConfirmLeaveOrDelete] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!createDisplayName && cloudUser) setCreateDisplayName(defaultFirstName(cloudUser));
    if (!joinDisplayName && cloudUser) setJoinDisplayName(defaultFirstName(cloudUser));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudUser?.uid]);

  useEffect(() => {
    if (myMember && !editingMe) {
      setMyEditName(myMember.displayName);
      setMyEditColor(myMember.color);
    }
  }, [myMember, editingMe]);

  const sortedMembers = useMemo(() => {
    return [...familyMembers].sort((a, b) => {
      if (cloudUser) {
        if (a.uid === cloudUser.uid && b.uid !== cloudUser.uid) return -1;
        if (b.uid === cloudUser.uid && a.uid !== cloudUser.uid) return 1;
      }
      if (b.chaptersRead !== a.chaptersRead) return b.chaptersRead - a.chaptersRead;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [familyMembers, cloudUser]);

  const activePrayersCount = useMemo(
    () => familyPrayers.filter((p) => p.status === 'active').length,
    [familyPrayers]
  );

  const isOwner = Boolean(cloudUser && familyGroup && familyGroup.ownerUid === cloudUser.uid);

  const handleCopy = () => {
    if (!familyGroup) return;
    onCopyInvite?.(familyGroup.inviteCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  // --- DASHBOARD VARIANT ---
  if (variant === 'dashboard') {
    if (!familyGroup || !cloudUser) return null;

    return (
      <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center ring-1 ring-sky-500/25 shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {familyGroup.name}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                  {familyGroup.memberUids.length} member{familyGroup.memberUids.length === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Accountability board · view progress only, accounts stay private
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'Copied' : `Invite: ${familyGroup.inviteCode}`}
            </button>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 transition-colors"
              >
                Manage
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {sortedMembers.map((m) => {
            const st = PROFILE_COLOR_STYLES[m.color] ?? PROFILE_COLOR_STYLES.emerald;
            const isMe = m.uid === cloudUser.uid;
            const doneToday = m.todayTotal > 0 && m.todayDone >= m.todayTotal;
            return (
              <div
                key={m.uid}
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  isMe
                    ? 'bg-emerald-500/6 border-emerald-500/30'
                    : 'bg-slate-50 dark:bg-[#0f172a]/70 border-slate-200/80 dark:border-slate-700/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {m.photoURL ? (
                      <img
                        src={m.photoURL}
                        alt=""
                        className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-600/40 shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${st.bg} ${st.text}`}
                      >
                        {m.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {m.displayName}
                        </span>
                        {isMe && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                            You
                          </span>
                        )}
                      </div>
                      {m.currentPassage && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          Last: {m.currentPassage}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
                        doneToday
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {doneToday ? (
                        <>
                          <Check className="w-3 h-3 stroke-[2.5]" />
                          Done
                        </>
                      ) : (
                        `${m.todayDone}/${m.todayTotal} today`
                      )}
                    </span>
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 tabular-nums">
                      <Flame className="w-3 h-3" />
                      {m.streak}d
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${st.dot}`}
                      style={{ width: `${Math.min(100, Math.max(0, m.percentComplete))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {m.chaptersRead.toLocaleString()} / 1,189 chapters
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {m.percentComplete.toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* Milestone Badges & 1-Tap Encouragement */}
                {(() => {
                  const badges: string[] = [];
                  if (m.chaptersRead >= 1189) badges.push('Finished Bible');
                  else if (m.chaptersRead >= 100) badges.push('100+ Ch');
                  if (m.streak >= 100) badges.push('100d Streak');
                  else if (m.streak >= 30) badges.push('30d Streak');
                  else if (m.streak >= 7) badges.push('7d Streak');
                  if (badges.length === 0 && (isMe || !onSendCheer)) return null;
                  return (
                    <div className="pt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {badges.map((b) => (
                          <span
                            key={b}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25"
                          >
                            <Award className="w-2.5 h-2.5" />
                            {b}
                          </span>
                        ))}
                      </div>
                      {!isMe && onSendCheer && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onSendCheer(m, 'cheer', `Way to go, ${m.displayName}! Keep going in the Word!`)
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            Cheer
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSendCheer(m, 'praying', `Praying for you today, ${m.displayName}!`)
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition-colors"
                          >
                            <Heart className="w-2.5 h-2.5" />
                            Praying
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>

        {/* Recent Family Encouragements */}
        {familyCheers.length > 0 && (
          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/60 space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Recent Encouragements
            </div>
            <div className="space-y-1">
              {familyCheers.slice(0, 4).map((c) => {
                const canDelete = c.fromUid === cloudUser.uid || isOwner;
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0f172a]/60 border border-slate-200/70 dark:border-slate-700/60 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 min-w-0">
                      {c.kind === 'praying' ? (
                        <Heart className="w-3 h-3 text-rose-500 shrink-0" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                      )}
                      <span className="truncate">
                        <strong>{c.fromName}</strong>: {c.message}
                      </span>
                    </span>
                    {canDelete && onDeleteCheer && (
                      <button
                        type="button"
                        onClick={() => onDeleteCheer(c.id)}
                        aria-label="Remove encouragement"
                        className="p-0.5 text-slate-400 hover:text-rose-500 shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {onOpenFamilyPrayers && (
          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <Heart className="w-3.5 h-3.5 text-rose-500" />
              {activePrayersCount === 0
                ? 'No active family prayers yet'
                : `${activePrayersCount} active family prayer${activePrayersCount === 1 ? '' : 's'}`}
            </span>
            <button
              type="button"
              onClick={onOpenFamilyPrayers}
              className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Family Prayers →
            </button>
          </div>
        )}
      </section>
    );
  }

  // --- SETTINGS VARIANT ---
  return (
    <section className="rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/70 p-5 sm:p-6 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Users className="w-5 h-5 text-sky-500 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Family Group (Cloud Sync)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Link separate phones and accounts with a 6-character invite code as accountability partners to view reading progress and share prayers — everyone stays in their own private account.
            </p>
          </div>
        </div>
        {familyGroup && (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 tabular-nums">
            {familyGroup.memberUids.length} / 20 members
          </span>
        )}
      </div>

      {!cloudUser ? (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0f172a]/70 border border-slate-200/80 dark:border-slate-700/70 text-xs text-slate-600 dark:text-slate-400">
          Sign in with Google above to create a family group or join one with an invite code.
        </div>
      ) : !familyGroup ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Create Family */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!createFamilyName.trim()) return;
              onCreateFamily?.(
                createFamilyName.trim(),
                createDisplayName.trim() || defaultFirstName(cloudUser) || 'Member',
                createColor
              );
              setCreateFamilyName('');
            }}
            className="p-4 rounded-xl bg-slate-50 dark:bg-[#0f172a]/80 border border-slate-200/80 dark:border-slate-700/70 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <UserPlus className="w-4 h-4 text-emerald-500" />
              Create a Family Group
            </div>
            <input
              type="text"
              maxLength={60}
              value={createFamilyName}
              onChange={(e) => setCreateFamilyName(e.target.value)}
              placeholder="Family name (e.g., The Smith Family)"
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            <input
              type="text"
              maxLength={50}
              value={createDisplayName}
              onChange={(e) => setCreateDisplayName(e.target.value)}
              placeholder="Your display name"
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Your color</span>
              <div className="flex items-center gap-1.5">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCreateColor(c)}
                    aria-label={`Color ${c}`}
                    className={`w-5 h-5 rounded-full ${PROFILE_COLOR_STYLES[c].dot} ${
                      createColor === c
                        ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white dark:ring-offset-[#0f172a]'
                        : ''
                    }`}
                  />
                ))}
              </div>
            </div>
            <button
              type="submit"
              disabled={busy || !createFamilyName.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-colors"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Family
            </button>
          </form>

          {/* Join Family */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!joinCode.trim()) return;
              onJoinFamily?.(
                joinCode.trim(),
                joinDisplayName.trim() || defaultFirstName(cloudUser) || 'Member',
                joinColor
              );
              setJoinCode('');
            }}
            className="p-4 rounded-xl bg-slate-50 dark:bg-[#0f172a]/80 border border-slate-200/80 dark:border-slate-700/70 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Users className="w-4 h-4 text-sky-500" />
              Join with Invite Code
            </div>
            <input
              type="text"
              maxLength={8}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="6-CHARACTER CODE"
              className="w-full px-3 py-2 rounded-xl text-xs font-mono tracking-widest uppercase bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 placeholder:tracking-normal placeholder:font-sans"
            />
            <input
              type="text"
              maxLength={50}
              value={joinDisplayName}
              onChange={(e) => setJoinDisplayName(e.target.value)}
              placeholder="Your display name"
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Your color</span>
              <div className="flex items-center gap-1.5">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setJoinColor(c)}
                    aria-label={`Color ${c}`}
                    className={`w-5 h-5 rounded-full ${PROFILE_COLOR_STYLES[c].dot} ${
                      joinColor === c
                        ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white dark:ring-offset-[#0f172a]'
                        : ''
                    }`}
                  />
                ))}
              </div>
            </div>
            <button
              type="submit"
              disabled={busy || joinCode.replace(/[\s-]+/g, '').length < 6}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white transition-colors"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Join Family
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Active Group Banner + Invite Code */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0f172a]/80 border border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {familyGroup.name} · Invite Code
              </div>
              <div className="text-2xl font-mono font-bold tracking-[0.22em] text-emerald-600 dark:text-emerald-400 mt-0.5 select-all">
                {familyGroup.inviteCode}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Copied!' : 'Copy Code'}
              </button>
              <button
                type="button"
                onClick={() => onShareInvite?.(familyGroup.name, familyGroup.inviteCode)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
              {isOwner && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRegenerateCode}
                  title="Generate a new invite code (invalidates the old one)"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  New Code
                </button>
              )}
            </div>
          </div>

          {/* Your Family Profile Edit Row */}
          {myMember && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0f172a]/50 border border-slate-200/80 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
              {editingMe ? (
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <input
                    type="text"
                    maxLength={50}
                    value={myEditName}
                    onChange={(e) => setMyEditName(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex items-center gap-1.5">
                    {COLOR_OPTIONS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setMyEditColor(c)}
                        className={`w-4 h-4 rounded-full ${PROFILE_COLOR_STYLES[c].dot} ${
                          myEditColor === c
                            ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white dark:ring-offset-[#0f172a]'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy || !myEditName.trim()}
                    onClick={() => {
                      onUpdateMyProfile?.(myEditName.trim(), myEditColor);
                      setEditingMe(false);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMyEditName(myMember.displayName);
                      setMyEditColor(myMember.color);
                      setEditingMe(false);
                    }}
                    className="p-1 text-slate-400 hover:text-slate-200"
                    aria-label="Cancel edit"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                    <span className={`w-3 h-3 rounded-full ${(PROFILE_COLOR_STYLES[myMember.color] ?? PROFILE_COLOR_STYLES.emerald).dot}`} />
                    <span>
                      Shown to family as <strong className="text-slate-900 dark:text-slate-100">{myMember.displayName}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingMe(true)}
                    className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Edit Name &amp; Color
                  </button>
                </>
              )}
            </div>
          )}

          {/* Members List */}
          <div className="space-y-2">
            {sortedMembers.map((m) => {
              const st = PROFILE_COLOR_STYLES[m.color] ?? PROFILE_COLOR_STYLES.emerald;
              const isMe = m.uid === cloudUser.uid;
              const isMemberOwner = m.uid === familyGroup.ownerUid;
              const isConfirming = confirmRemoveUid === m.uid;
              return (
                <div
                  key={m.uid}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0f172a]/70 border border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {m.photoURL ? (
                      <img
                        src={m.photoURL}
                        alt=""
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${st.bg} ${st.text}`}
                      >
                        {m.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{m.displayName}</span>
                        {isMe && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            You
                          </span>
                        )}
                        {isMemberOwner && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
                            Owner
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {m.chaptersRead.toLocaleString()} / 1,189 chapters · {m.percentComplete.toFixed(1)}% · {m.streak}d streak
                      </div>
                    </div>
                  </div>

                  {isOwner && !isMe && (
                    isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveUid(null)}
                          className="px-2 py-1 rounded-lg text-[11px] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setConfirmRemoveUid(null);
                            onRemoveMember?.(m.uid);
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveUid(m.uid)}
                        aria-label={`Remove ${m.displayName}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>

          {/* Leave / Delete Controls */}
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Leaving keeps all of your personal reading progress safe.
            </span>
            <button
              type="button"
              onClick={() => setConfirmLeaveOrDelete(true)}
              className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline font-medium"
            >
              {isOwner ? <Trash2 className="w-3.5 h-3.5" /> : <LogOut className="w-3.5 h-3.5" />}
              {isOwner ? 'Delete Family Group' : 'Leave Family'}
            </button>
          </div>

          {confirmLeaveOrDelete && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-rose-800 dark:text-rose-200">
                {isOwner
                  ? `Delete "${familyGroup.name}" and its shared family prayers? Everyone's personal reading progress stays safe.`
                  : `Leave "${familyGroup.name}"? Your personal reading progress stays safe.`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLeaveOrDelete(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirmLeaveOrDelete(false);
                    if (isOwner) onDeleteFamily?.();
                    else onLeaveFamily?.();
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
                >
                  {isOwner ? 'Delete Group' : 'Leave'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
