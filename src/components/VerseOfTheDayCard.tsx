import React, { useEffect, useState } from 'react';
import { BookOpen, Share2, SunMedium } from 'lucide-react';
import { getVerseOfTheDay } from '../data/verseOfTheDay';
import { fetchChapter } from '../services/bibleApi';
import type { ApiKeyConfig, TranslationCode } from '../types/bible';
import type { VerseCardTarget } from './VerseCardModal';

interface VerseOfTheDayCardProps {
  translation: TranslationCode;
  apiKeys: ApiKeyConfig;
  onOpenPassage: (bookId: string, chapter: number, verse: number) => void;
  onOpenVerseCard: (target: VerseCardTarget) => void;
}

export const VerseOfTheDayCard: React.FC<VerseOfTheDayCardProps> = ({
  translation,
  apiKeys,
  onOpenPassage,
  onOpenVerseCard,
}) => {
  const votd = getVerseOfTheDay();
  const [verseText, setVerseText] = useState(votd.fallbackText);
  const [shownTranslation, setShownTranslation] = useState<string>('KJV');

  useEffect(() => {
    let cancelled = false;
    fetchChapter(translation, votd.bookId, votd.chapter, apiKeys).then((res) => {
      if (cancelled) return;
      const match = res.verses.find((v) => v.verse === votd.verse);
      if (match && match.text) {
        setVerseText(match.text);
        setShownTranslation(translation);
      } else {
        setVerseText(votd.fallbackText);
        setShownTranslation('KJV');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [translation, apiKeys, votd.bookId, votd.chapter, votd.verse, votd.fallbackText]);

  return (
    <section className="rounded-2xl bg-gradient-to-br from-sky-500/10 via-white to-indigo-500/5 dark:from-[#1e293b] dark:via-[#1e293b] dark:to-indigo-500/10 border border-slate-200 dark:border-slate-700/70 p-5 flex flex-col justify-between gap-4 shadow-sm">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            <SunMedium className="w-3.5 h-3.5" />
            Verse of the Day
          </div>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {shownTranslation}
          </span>
        </div>

        <blockquote className="font-serif text-base sm:text-[17px] leading-relaxed text-slate-800 dark:text-slate-100">
          “{verseText}”
        </blockquote>
        <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          — {votd.reference}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onOpenPassage(votd.bookId, votd.chapter, votd.verse)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
        >
          <BookOpen className="w-3.5 h-3.5" />
          Read Chapter
        </button>
        <button
          type="button"
          onClick={() =>
            onOpenVerseCard({
              reference: votd.reference,
              text: verseText,
              translation: shownTranslation,
            })
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500/40 transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" />
          Share Card
        </button>
      </div>
    </section>
  );
};
