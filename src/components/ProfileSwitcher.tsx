import type { ProfileColor } from '../types/bible';

export const PROFILE_COLOR_STYLES: Record<ProfileColor, { bg: string; text: string; dot: string }> = {
  emerald: { bg: 'bg-emerald-500/20', text: 'text-emerald-600 dark:text-emerald-300', dot: 'bg-emerald-500' },
  sky: { bg: 'bg-sky-500/20', text: 'text-sky-600 dark:text-sky-300', dot: 'bg-sky-500' },
  amber: { bg: 'bg-amber-500/20', text: 'text-amber-600 dark:text-amber-300', dot: 'bg-amber-500' },
  indigo: { bg: 'bg-indigo-500/20', text: 'text-indigo-600 dark:text-indigo-300', dot: 'bg-indigo-500' },
  rose: { bg: 'bg-rose-500/20', text: 'text-rose-600 dark:text-rose-300', dot: 'bg-rose-500' },
};
