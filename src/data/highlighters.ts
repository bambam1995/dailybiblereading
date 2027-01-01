import type { CSSProperties } from 'react';
import type { HighlighterDefinition, VerseAnnotation } from '../types/bible';

export const MAX_CUSTOM_HIGHLIGHTERS = 200;
export const MAX_HIGHLIGHTS_PER_VERSE = 20;
export const MAX_HIGHLIGHTER_NAME_LENGTH = 40;

/** Unlabeled quick-pick color chips for the color selector alongside the full color wheel. */
export const HIGHLIGHTER_SWATCH_PRESETS: { name: string; color: string }[] = [
  { name: 'Purple', color: '#a855f7' },
  { name: 'Indigo', color: '#6366f1' },
  { name: 'Teal', color: '#14b8a6' },
  { name: 'Lime', color: '#84cc16' },
  { name: 'Orange', color: '#f97316' },
  { name: 'Pink', color: '#ec4899' },
  { name: 'Cyan', color: '#06b6d4' },
  { name: 'Gold', color: '#eab308' },
  { name: 'Crimson', color: '#ef4444' },
  { name: 'Fuchsia', color: '#d946ef' },
  { name: 'Green', color: '#22c55e' },
  { name: 'Violet', color: '#8b5cf6' },
];

/** Strictly for lossless one-time migration of verses already highlighted before custom highlighters. */
const LEGACY_HIGHLIGHT_COLORS: Record<string, string> = {
  amber: '#f59e0b',
  emerald: '#10b981',
  sky: '#0ea5e9',
  rose: '#f43f5e',
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHexColor(hex: string): boolean {
  return typeof hex === 'string' && HEX_COLOR_RE.test(hex.trim());
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = isValidHexColor(hex) ? hex.trim() : '#f59e0b';
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function createCustomHighlighterId(): string {
  const ts = Date.now().toString(36).slice(-6);
  const rand = Math.random().toString(36).slice(2, 6);
  return `hl_${ts}${rand}`.slice(0, 16);
}

export function getHighlighterDisplayName(hl: HighlighterDefinition): string {
  return hl.name.trim() || hl.color.toUpperCase();
}

export function sanitizeCustomHighlighters(raw: unknown): HighlighterDefinition[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: HighlighterDefinition[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<HighlighterDefinition>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const name =
      typeof obj.name === 'string' ? obj.name.trim().slice(0, MAX_HIGHLIGHTER_NAME_LENGTH) : '';
    const color = typeof obj.color === 'string' ? obj.color.trim().toLowerCase() : '';
    if (!id || id.length > 32 || seen.has(id)) continue;
    if (!isValidHexColor(color)) continue;
    seen.add(id);
    out.push({ id, name, color });
    if (out.length >= MAX_CUSTOM_HIGHLIGHTERS) break;
  }
  return out;
}

/**
 * Auto-migrates only legacy built-in color IDs already attached to existing verses
 * into the user's editable/deletable custom highlighters list. New/unhighlighted
 * profiles start completely empty.
 */
export function migrateLegacyHighlighters(
  customHighlighters: HighlighterDefinition[],
  annotations: Record<string, VerseAnnotation>
): HighlighterDefinition[] {
  const existingIds = new Set(customHighlighters.map((h) => h.id));
  const usedLegacyIds = new Set<string>();

  for (const ann of Object.values(annotations)) {
    for (const id of getAnnotationHighlightIds(ann)) {
      if (id in LEGACY_HIGHLIGHT_COLORS && !existingIds.has(id)) {
        usedLegacyIds.add(id);
      }
    }
  }

  if (usedLegacyIds.size === 0) return customHighlighters;

  const next = [...customHighlighters];
  for (const id of Object.keys(LEGACY_HIGHLIGHT_COLORS)) {
    if (usedLegacyIds.has(id) && next.length < MAX_CUSTOM_HIGHLIGHTERS) {
      next.push({ id, name: '', color: LEGACY_HIGHLIGHT_COLORS[id] });
    }
  }
  return next;
}

export function getAllHighlighters(
  customHighlighters?: HighlighterDefinition[]
): HighlighterDefinition[] {
  return customHighlighters ?? [];
}

export function getAnnotationHighlightIds(ann?: VerseAnnotation): string[] {
  if (!ann) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  if (Array.isArray(ann.highlights) && ann.highlights.length > 0) {
    for (const rawId of ann.highlights) {
      if (typeof rawId !== 'string') continue;
      const id = rawId.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
      if (out.length >= MAX_HIGHLIGHTS_PER_VERSE) break;
    }
  } else if (typeof ann.highlight === 'string' && ann.highlight.trim()) {
    out.push(ann.highlight.trim());
  }
  return out;
}

export function resolveVerseHighlighters(
  ann: VerseAnnotation | undefined,
  allHighlighters: HighlighterDefinition[]
): HighlighterDefinition[] {
  const ids = getAnnotationHighlightIds(ann);
  if (ids.length === 0) return [];
  const byId = new Map<string, HighlighterDefinition>();
  for (const hl of allHighlighters) {
    byId.set(hl.id, hl);
  }
  const resolved: HighlighterDefinition[] = [];
  for (const id of ids) {
    const found = byId.get(id);
    if (found) resolved.push(found);
  }
  return resolved;
}

export function getVerseHighlightStyle(
  activeHighlighters: HighlighterDefinition[],
  isDark: boolean
): CSSProperties | undefined {
  if (activeHighlighters.length === 0) return undefined;

  if (activeHighlighters.length === 1) {
    const c = activeHighlighters[0].color;
    return {
      backgroundColor: hexToRgba(c, isDark ? 0.2 : 0.16),
      backgroundImage: `linear-gradient(to bottom, ${c}, ${c})`,
      backgroundPosition: 'left top',
      backgroundSize: '3.5px 100%',
      backgroundRepeat: 'no-repeat',
    };
  }

  const n = activeHighlighters.length;
  const barStops = activeHighlighters
    .map((h, i) => {
      const start = (i / n) * 100;
      const end = ((i + 1) / n) * 100;
      return `${h.color} ${start.toFixed(2)}%, ${h.color} ${end.toFixed(2)}%`;
    })
    .join(', ');

  const washAlpha = isDark ? 0.21 : 0.16;
  const washStops = activeHighlighters
    .map((h, i) => {
      const pos = n === 1 ? 0 : (i / (n - 1)) * 100;
      return `${hexToRgba(h.color, washAlpha)} ${pos.toFixed(2)}%`;
    })
    .join(', ');

  return {
    backgroundImage: `linear-gradient(to bottom, ${barStops}), linear-gradient(90deg, ${washStops})`,
    backgroundPosition: 'left top, left top',
    backgroundSize: '3.5px 100%, 100% 100%',
    backgroundRepeat: 'no-repeat, no-repeat',
  };
}
