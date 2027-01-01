import React, { useMemo, useState } from 'react';
import { Check, Highlighter, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  HIGHLIGHTER_SWATCH_PRESETS,
  MAX_CUSTOM_HIGHLIGHTERS,
  MAX_HIGHLIGHTER_NAME_LENGTH,
  createCustomHighlighterId,
  getAnnotationHighlightIds,
  getVerseHighlightStyle,
  hexToRgba,
  isValidHexColor,
} from '../data/highlighters';
import type { HighlighterDefinition, VerseAnnotation } from '../types/bible';

interface HighlighterManagerModalProps {
  customHighlighters: HighlighterDefinition[];
  annotations: Record<string, VerseAnnotation>;
  theme: 'dark' | 'light';
  applyTargetLabel?: string | null;
  onSaveHighlighter: (highlighter: HighlighterDefinition, isNew: boolean) => void;
  onDeleteHighlighter: (id: string) => void;
  onClose: () => void;
}

export const HighlighterManagerModal: React.FC<HighlighterManagerModalProps> = ({
  customHighlighters,
  annotations,
  theme,
  applyTargetLabel = null,
  onSaveHighlighter,
  onDeleteHighlighter,
  onClose,
}) => {
  const isDark = theme === 'dark';
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(HIGHLIGHTER_SWATCH_PRESETS[0].color);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const usageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ann of Object.values(annotations)) {
      for (const id of getAnnotationHighlightIds(ann)) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [annotations]);

  const atLimit = !editingId && customHighlighters.length >= MAX_CUSTOM_HIGHLIGHTERS;
  const trimmedName = name.trim();

  const filteredHighlighters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customHighlighters;
    return customHighlighters.filter(
      (hl) =>
        hl.name.toLowerCase().includes(q) ||
        hl.color.toLowerCase().includes(q) ||
        (!hl.name.trim() && 'color'.includes(q))
    );
  }, [customHighlighters, searchQuery]);

  const previewHl: HighlighterDefinition = {
    id: editingId || 'preview',
    name: trimmedName,
    color: isValidHexColor(color) ? color : HIGHLIGHTER_SWATCH_PRESETS[0].color,
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setColor(HIGHLIGHTER_SWATCH_PRESETS[0].color);
    setError(null);
  };

  const handleStartEdit = (hl: HighlighterDefinition) => {
    setEditingId(hl.id);
    setName(hl.name);
    setColor(hl.color);
    setConfirmDeleteId(null);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, MAX_HIGHLIGHTER_NAME_LENGTH);
    const cleanColor = color.trim().toLowerCase();
    if (!isValidHexColor(cleanColor)) {
      setError('Choose a valid hex color (e.g., #a855f7).');
      return;
    }
    if (!editingId && customHighlighters.length >= MAX_CUSTOM_HIGHLIGHTERS) {
      setError(`You can create up to ${MAX_CUSTOM_HIGHLIGHTERS} custom highlighters.`);
      return;
    }

    if (cleanName.length > 0) {
      const duplicate = customHighlighters.some(
        (c) => c.id !== editingId && c.name.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (duplicate) {
        setError(`A highlighter named "${cleanName}" already exists.`);
        return;
      }
    }

    const id = editingId || createCustomHighlighterId();
    onSaveHighlighter({ id, name: cleanName, color: cleanColor }, !editingId);
    resetForm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Custom Highlighters"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <Highlighter className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Custom Highlighters
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {applyTargetLabel
                  ? `New highlighters will be applied directly to ${applyTargetLabel}.`
                  : 'Create your own highlight colors and study labels, and layer multiple highlights on any verse.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom highlighters"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 space-y-5">
          {/* Create / Edit Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-slate-50 dark:bg-[#1e293b]/80 border border-slate-200 dark:border-slate-700/70 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {editingId ? 'Edit Highlighter' : 'New Highlighter'}
              </span>
              <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                {customHighlighters.length >= 150 || atLimit
                  ? `${customHighlighters.length} / ${MAX_CUSTOM_HIGHLIGHTERS}`
                  : `${customHighlighters.length} created`}
              </span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="custom-highlighter-name"
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Label (optional)
              </label>
              <input
                id="custom-highlighter-name"
                type="text"
                maxLength={MAX_HIGHLIGHTER_NAME_LENGTH}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g., Grace, Word Study… or leave blank for color only"
                disabled={atLimit}
                className="w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 disabled:opacity-60"
              />
            </div>

            {/* Color swatches + native picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Color
                </span>
                <label className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
                  <span className="font-mono text-[11px] uppercase">{previewHl.color}</span>
                  <input
                    type="color"
                    value={previewHl.color}
                    onChange={(e) => setColor(e.target.value.toLowerCase())}
                    aria-label="Pick custom highlighter color"
                    className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border border-slate-300 dark:border-slate-600 p-0.5"
                  />
                </label>
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
                {HIGHLIGHTER_SWATCH_PRESETS.map((sw) => {
                  const selected = color.toLowerCase() === sw.color.toLowerCase();
                  return (
                    <button
                      key={sw.color}
                      type="button"
                      onClick={() => setColor(sw.color)}
                      title={sw.name}
                      aria-label={`Color ${sw.name}`}
                      className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform hover:scale-110 mx-auto ${
                        selected
                          ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-[#1e293b]'
                          : ''
                      }`}
                      style={{ backgroundColor: sw.color }}
                    >
                      {selected && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Verse Preview */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Live Preview
              </span>
              <p
                className="rounded-lg px-2.5 py-2 pl-3.5 text-sm font-serif text-slate-800 dark:text-slate-200 transition-all"
                style={getVerseHighlightStyle([previewHl], isDark)}
              >
                <sup className="text-[10px] font-sans font-semibold text-emerald-600/80 dark:text-emerald-400/80 mr-1.5">
                  16
                </sup>
                For God so loved the world, that he gave his only begotten Son…
                {previewHl.name && (
                  <span
                    className="inline-flex items-center gap-1 ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-sans font-medium align-middle border"
                    style={{
                      backgroundColor: hexToRgba(previewHl.color, isDark ? 0.2 : 0.14),
                      borderColor: hexToRgba(previewHl.color, 0.45),
                      color: isDark ? '#f1f5f9' : '#0f172a',
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: previewHl.color }}
                    />
                    {previewHl.name}
                  </span>
                )}
              </p>
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={atLimit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingId
                  ? 'Save Changes'
                  : applyTargetLabel
                    ? 'Create & Apply'
                    : 'Create Highlighter'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-200/80 dark:bg-slate-700/70 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          {/* Custom Highlighters List */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Your Highlighters
              </span>
              {customHighlighters.length >= 6 && (
                <div className="relative flex-1 max-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search labels or hex..."
                    aria-label="Search custom highlighters"
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              )}
            </div>

            {customHighlighters.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No highlighters yet. Pick a color above (with or without a label) to create your first one.
              </div>
            ) : filteredHighlighters.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                No highlighters match &ldquo;{searchQuery.trim()}&rdquo;.
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredHighlighters.map((hl) => {
                  const count = usageCounts.get(hl.id) ?? 0;
                  const confirming = confirmDeleteId === hl.id;
                  const hasLabel = hl.name.trim().length > 0;
                  return (
                    <div
                      key={hl.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1e293b]/70 border border-slate-200 dark:border-slate-700/70"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-4 h-4 rounded-full shrink-0 ring-1 ring-white/20"
                          style={{ backgroundColor: hl.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {hasLabel ? hl.name : 'Color Highlight'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {count} {count === 1 ? 'verse' : 'verses'} ·{' '}
                            <span className="font-mono uppercase">{hl.color}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {confirming ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteHighlighter(hl.id);
                                if (editingId === hl.id) resetForm();
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(hl)}
                              aria-label={`Edit ${hasLabel ? hl.name : hl.color}`}
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (count > 0) {
                                  setConfirmDeleteId(hl.id);
                                } else {
                                  onDeleteHighlighter(hl.id);
                                  if (editingId === hl.id) resetForm();
                                }
                              }}
                              aria-label={`Delete ${hasLabel ? hl.name : hl.color}`}
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
