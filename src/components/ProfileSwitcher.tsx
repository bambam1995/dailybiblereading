import React, { useState } from 'react';
import { Check, ChevronDown, Plus, UserPlus } from 'lucide-react';
import type { ProfileColor, ProfileSummary } from '../types/bible';

interface ProfileSwitcherProps {
  profiles: ProfileSummary[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string, color: ProfileColor) => void;
  compact?: boolean;
}

export const PROFILE_COLOR_STYLES: Record<ProfileColor, { bg: string; text: string; dot: string }> = {
  emerald: { bg: 'bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-300', dot: 'bg-emerald-500' },
  sky: { bg: 'bg-sky-500/20', text: 'text-sky-600 dark:text-sky-300', dot: 'bg-sky-500' },
  amber: { bg: 'bg-amber-500/20', text: 'text-amber-600 dark:text-amber-300', dot: 'bg-amber-500' },
  indigo: { bg: 'bg-indigo-500/20', text: 'text-indigo-600 dark:text-indigo-300', dot: 'bg-indigo-500' },
  rose: { bg: 'bg-rose-500/20', text: 'text-rose-600 dark:text-rose-300', dot: 'bg-rose-500' },
};

const COLOR_OPTIONS: ProfileColor[] = ['emerald', 'sky', 'amber', 'indigo', 'rose'];

export const ProfileSwitcher: React.FC<ProfileSwitcherProps> = ({
  profiles,
  activeProfileId,
  onSelectProfile,
  onCreateProfile,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<ProfileColor>('amber');

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  const colorStyle = PROFILE_COLOR_STYLES[activeProfile?.color ?? 'emerald'];

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateProfile(trimmed, newColor);
    setNewName('');
    setAdding(false);
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#1e293b]/80 hover:border-emerald-500/40 transition-colors ${
          compact ? 'px-2.5 py-1.5' : 'w-full px-3 py-2 justify-between'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${colorStyle.bg} ${colorStyle.text}`}
          >
            {(activeProfile?.name || 'U').charAt(0).toUpperCase()}
          </div>
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            {activeProfile?.name ?? 'My Reading'}
          </span>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 md:left-0 md:right-auto mt-2 w-60 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 shadow-2xl z-50 p-2 space-y-1">
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Household Profiles
            </div>

            {profiles.map((p) => {
              const st = PROFILE_COLOR_STYLES[p.color] ?? PROFILE_COLOR_STYLES.emerald;
              const isActive = p.id === activeProfileId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectProfile(p.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                    isActive
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${st.bg} ${st.text}`}
                    >
                      {p.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{p.name}</div>
                      {typeof p.chaptersRead === 'number' && (
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {p.chaptersRead} ch read
                        </div>
                      )}
                    </div>
                  </div>
                  {isActive && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                </button>
              );
            })}

            <div className="pt-1 border-t border-slate-200 dark:border-slate-800">
              {adding ? (
                <form onSubmit={handleAdd} className="p-2 space-y-2">
                  <input
                    type="text"
                    autoFocus
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Family member name..."
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#1e293b] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {COLOR_OPTIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewColor(c)}
                          aria-label={`Color ${c}`}
                          className={`w-4 h-4 rounded-full ${PROFILE_COLOR_STYLES[c].dot} ${
                            newColor === c ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white dark:ring-offset-[#0f172a]' : ''
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add Family Member
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
