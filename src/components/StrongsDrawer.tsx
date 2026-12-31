import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Languages,
  Loader2,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { fetchStrongsChapter, lookupStrongs } from '../services/strongsApi';
import type {
  StrongsEntry,
  StrongsToken,
  TranslationCode,
} from '../types/bible';

export interface StrongsVerseContext {
  bookId: string;
  bookName: string;
  chapter: number;
  verse: number;
  translation: TranslationCode;
  verseText: string;
}

interface StrongsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialCode?: string | null;
  initialSiblingCodes?: string[];
  wordInContext?: string | null;
  verseContext?: StrongsVerseContext | null;
  onSearchWord: (keyword: string) => void;
}

function cleanKeyword(raw: string | null | undefined): string {
  return String(raw || '')
    .replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')
    .trim();
}

export const StrongsDrawer: React.FC<StrongsDrawerProps> = ({
  isOpen,
  onClose,
  initialCode,
  initialSiblingCodes = [],
  wordInContext,
  verseContext,
  onSearchWord,
}) => {
  const [codeHistory, setCodeHistory] = useState<string[]>([]);
  const [activeWord, setActiveWord] = useState<string | null>(null);
  const [siblingCodes, setSiblingCodes] = useState<string[]>([]);
  const [entry, setEntry] = useState<StrongsEntry | null>(null);
  const [loadingDef, setLoadingDef] = useState(false);
  const [defError, setDefError] = useState<string | null>(null);

  const [verseTokens, setVerseTokens] = useState<StrongsToken[]>([]);
  const [verseSourceTr, setVerseSourceTr] = useState<'KJV' | 'ASV'>('KJV');
  const [loadingVerse, setLoadingVerse] = useState(false);

  const currentCode = codeHistory.length > 0 ? codeHistory[codeHistory.length - 1] : null;

  // Reset state whenever drawer opens with a new target
  useEffect(() => {
    if (!isOpen) return;
    if (initialCode) {
      setCodeHistory([initialCode.toUpperCase()]);
      setSiblingCodes(initialSiblingCodes.map((c) => c.toUpperCase()));
      setActiveWord(wordInContext ?? null);
    } else {
      setCodeHistory([]);
      setSiblingCodes([]);
      setActiveWord(null);
      setEntry(null);
    }
    setDefError(null);
  }, [isOpen, initialCode, initialSiblingCodes, wordInContext, verseContext?.bookId, verseContext?.chapter, verseContext?.verse]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Load verse Strong's tokens when verseContext is provided
  useEffect(() => {
    if (!isOpen || !verseContext) {
      setVerseTokens([]);
      return;
    }
    let cancelled = false;
    const sourceTr: 'KJV' | 'ASV' = verseContext.translation === 'ASV' ? 'ASV' : 'KJV';
    setVerseSourceTr(sourceTr);
    setLoadingVerse(true);

    fetchStrongsChapter(sourceTr, verseContext.bookId, verseContext.chapter)
      .then((chapterData) => {
        if (cancelled) return;
        const matched = chapterData?.verses.find((v) => v.verse === verseContext.verse);
        const tokens = matched?.tokens ?? [];
        setVerseTokens(tokens);

        // Auto-select first substantive Strong's word when opened via Word Study button
        if (!initialCode && tokens.length > 0) {
          const tagged = tokens.filter((t) => t.isWord && t.strongs.length > 0);
          const substantive =
            tagged.find((t) => t.text.replace(/[^A-Za-z]/g, '').length >= 4) ?? tagged[0];
          if (substantive) {
            setCodeHistory((prev) => (prev.length === 0 ? [substantive.strongs[0]] : prev));
            setSiblingCodes((prev) => (prev.length === 0 ? substantive.strongs : prev));
            setActiveWord((prev) => prev ?? substantive.text);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingVerse(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, verseContext?.bookId, verseContext?.chapter, verseContext?.verse, verseContext?.translation, initialCode]);

  // Load Strong's lexicon entry whenever currentCode changes
  useEffect(() => {
    if (!isOpen || !currentCode) {
      setEntry(null);
      return;
    }
    let cancelled = false;
    setLoadingDef(true);
    setDefError(null);
    lookupStrongs(currentCode)
      .then((results) => {
        if (cancelled) return;
        if (results.length > 0) {
          const exact = results.find((r) => r.code === currentCode) ?? results[0];
          setEntry(exact);
        } else {
          setEntry(null);
          setDefError(`No lexicon entry found for ${currentCode}.`);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEntry(null);
          setDefError(`Unable to load definition for ${currentCode} right now.`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDef(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, currentCode]);

  const handleJumpToCode = (code: string) => {
    const upper = code.toUpperCase();
    if (upper === currentCode) return;
    setCodeHistory((prev) => [...prev, upper]);
  };

  const handleBack = () => {
    setCodeHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const handleSelectVerseToken = (tok: StrongsToken) => {
    if (!tok.strongs.length) return;
    setCodeHistory([tok.strongs[0]]);
    setSiblingCodes(tok.strongs);
    setActiveWord(tok.text);
  };

  const searchTerm = useMemo(() => {
    const fromWord = cleanKeyword(activeWord);
    if (fromWord && fromWord.length >= 2) return fromWord;
    const fromShort = cleanKeyword(entry?.shortDefinition?.split(',')[0]);
    if (fromShort && fromShort.length >= 2) return fromShort;
    const fromTrans = cleanKeyword(entry?.transliteration);
    return fromTrans;
  }, [activeWord, entry?.shortDefinition, entry?.transliteration]);

  if (!isOpen) return null;

  const isHebrew = entry ? entry.language === 'Hebrew' : currentCode?.startsWith('H');

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Strong's Concordance & Word Study"
    >
      <div
        className="w-full max-w-lg h-full bg-white dark:bg-[#0f172a] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {codeHistory.length > 1 ? (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Languages className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {verseContext
                  ? `${verseContext.bookName} ${verseContext.chapter}:${verseContext.verse} · Word Study`
                  : "Strong's Lexicon"}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Hebrew &amp; Greek Concordance · BDB / Thayer
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Word Study"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Interactive Verse Word Study Strip */}
          {verseContext && (
            <section className="rounded-2xl bg-slate-50 dark:bg-[#1e293b]/80 border border-slate-200 dark:border-slate-700/80 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                  {verseContext.bookName} {verseContext.chapter}:{verseContext.verse} ({verseContext.translation})
                </span>
                {verseContext.translation !== verseSourceTr && (
                  <span className="text-[10px] font-medium normal-case text-amber-600 dark:text-amber-400">
                    Words tagged via {verseSourceTr}
                  </span>
                )}
              </div>

              {verseContext.translation !== verseSourceTr && (
                <p className="text-sm font-serif text-slate-700 dark:text-slate-300 leading-relaxed pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                  {verseContext.verseText}
                </p>
              )}

              {loadingVerse ? (
                <div className="py-4 flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                  Loading Strong’s word tags…
                </div>
              ) : verseTokens.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {verseTokens
                    .filter((t) => t.isWord)
                    .map((tok, idx) => {
                      const hasCode = tok.strongs.length > 0;
                      const isSelected =
                        hasCode && currentCode !== null && tok.strongs.includes(currentCode);
                      if (!hasCode) {
                        return (
                          <span
                            key={`${tok.text}-${idx}`}
                            className="px-2 py-1 text-xs text-slate-400 dark:text-slate-500"
                          >
                            {tok.text}
                          </span>
                        );
                      }
                      const primary = tok.strongs[0];
                      const isHebTok = primary.startsWith('H');
                      return (
                        <button
                          key={`${tok.text}-${primary}-${idx}`}
                          type="button"
                          onClick={() => handleSelectVerseToken(tok)}
                          className={`inline-flex items-baseline gap-1 px-2.5 py-1 rounded-xl text-xs font-medium border transition-all ${
                            isSelected
                              ? isHebTok
                                ? 'bg-amber-500 border-amber-500 text-slate-950 font-semibold shadow-sm'
                                : 'bg-sky-500 border-sky-500 text-white font-semibold shadow-sm'
                              : 'bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-amber-500/50 dark:hover:border-sky-500/50'
                          }`}
                        >
                          <span>{tok.text}</span>
                          <span
                            className={`text-[10px] tabular-nums font-mono ${
                              isSelected
                                ? 'opacity-90'
                                : isHebTok
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-sky-600 dark:text-sky-400'
                            }`}
                          >
                            {primary}
                          </span>
                        </button>
                      );
                    })}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Could not load Strong’s word tags for this verse while offline.
                </p>
              )}
            </section>
          )}

          {/* Sibling Codes Picker (when one English word maps to 2+ Strong's numbers) */}
          {siblingCodes.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                Linked words:
              </span>
              {siblingCodes.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCodeHistory([c])}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                    currentCode === c
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500/40'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}

          {/* Lexicon Entry Card */}
          {loadingDef ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
              <span className="text-xs">Looking up {currentCode}…</span>
            </div>
          ) : defError ? (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#1e293b]/70 border border-slate-200 dark:border-slate-700 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {defError}
            </div>
          ) : entry ? (
            <article className="rounded-2xl bg-slate-50 dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700/80 p-5 space-y-4">
              {/* Top Badges */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold ${
                      isHebrew
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                        : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                    }`}
                  >
                    {entry.code} · {entry.language}
                  </span>
                  {entry.partOfSpeech && (
                    <span className="px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {entry.partOfSpeech}
                    </span>
                  )}
                </div>
                {activeWord && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    In verse: <strong className="text-slate-800 dark:text-slate-200">“{activeWord}”</strong>
                  </span>
                )}
              </div>

              {/* Original Script + Pronunciation */}
              <div className="space-y-1">
                {entry.lexeme && (
                  <div
                    dir={isHebrew ? 'rtl' : 'ltr'}
                    className={`text-3xl sm:text-4xl font-serif font-semibold text-slate-900 dark:text-slate-50 leading-snug ${
                      isHebrew ? 'text-right sm:text-left' : ''
                    }`}
                  >
                    {entry.lexeme}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  {entry.transliteration && (
                    <span className="font-semibold italic text-slate-700 dark:text-slate-200">
                      {entry.transliteration}
                    </span>
                  )}
                  {entry.pronunciation && (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                      <Volume2 className="w-3.5 h-3.5" />
                      {entry.pronunciation}
                    </span>
                  )}
                </div>
                {entry.shortDefinition && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 pt-0.5">
                    Gloss: {entry.shortDefinition}
                  </p>
                )}
              </div>

              {/* Outline Definition */}
              {entry.outline.length > 0 ? (
                <div className="space-y-1.5 pt-3 border-t border-slate-200/80 dark:border-slate-700/70">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isHebrew ? 'BDB Definition' : 'Thayer’s Definition'}
                  </div>
                  <div className="space-y-1 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {entry.outline.map((item, idx) => (
                      <div
                        key={idx}
                        style={{ paddingLeft: `${item.level * 14}px` }}
                        className={item.level === 0 ? 'font-medium' : 'text-slate-600 dark:text-slate-300 text-[13px]'}
                      >
                        {item.level > 0 && (
                          <span className="text-slate-400 mr-1.5 select-none">•</span>
                        )}
                        {item.text}
                      </div>
                    ))}
                  </div>
                </div>
              ) : entry.rawFallback ? (
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed pt-3 border-t border-slate-200/80 dark:border-slate-700/70">
                  {entry.rawFallback}
                </p>
              ) : null}

              {/* Strong's Concise Summary */}
              {entry.strongsSummary && (
                <div className="p-3 rounded-xl bg-white/80 dark:bg-[#0f172a]/80 border border-slate-200/80 dark:border-slate-700/70 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Strong’s Summary
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {entry.strongsSummary}
                  </p>
                </div>
              )}

              {/* Origin & Clickable Root Codes */}
              {(entry.origin || entry.relatedCodes.length > 0) && (
                <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Origin &amp; Root Words
                  </div>
                  {entry.origin && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">{entry.origin}</p>
                  )}
                  {entry.relatedCodes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {entry.relatedCodes.map((rc) => (
                        <button
                          key={rc}
                          type="button"
                          onClick={() => handleJumpToCode(rc)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                            rc.startsWith('H')
                              ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                              : 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20'
                          }`}
                        >
                          {rc} →
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </article>
          ) : (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#1e293b]/70 border border-slate-200 dark:border-slate-700 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Tap any tagged word above to view its Hebrew or Greek definition.
            </div>
          )}
        </div>

        {/* Footer Action */}
        {entry && searchTerm && (
          <div className="shrink-0 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f19]/60">
            <button
              type="button"
              onClick={() => {
                onSearchWord(searchTerm);
                onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
            >
              <Search className="w-4 h-4" />
              Find other verses for “{searchTerm}”
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
