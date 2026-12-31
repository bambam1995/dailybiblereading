import { ALL_CHAPTER_REFS, chapterKey, getBookById } from './bibleBooks';
import type { ChapterRef } from '../types/bible';

type Range = [bookId: string, start: number, end: number];

/**
 * Historical / chronological reading sequence covering all 1,189 chapters
 * (Genesis–Revelation arranged by era: Patriarchs, Exodus, Conquest,
 * United Kingdom + David/Solomon writings, Divided Kingdom + Prophets,
 * Exile, Post-Exilic Return, Gospels, Acts + Epistles, Revelation).
 */
const CHRONO_RANGES: Range[] = [
  // Creation & Primeval History
  ['GEN', 1, 11],
  // Patriarchal Era (Job placed alongside Abraham/Patriarchs)
  ['JOB', 1, 42],
  ['GEN', 12, 50],

  // Exodus & Wilderness
  ['EXO', 1, 40],
  ['LEV', 1, 27],
  ['NUM', 1, 36],
  ['PSA', 90, 90], // Prayer of Moses
  ['DEU', 1, 34],

  // Conquest & Judges
  ['JOS', 1, 24],
  ['JDG', 1, 21],
  ['RUT', 1, 4],

  // United Kingdom — Saul & David
  ['1SA', 1, 31],
  ['PSA', 1, 2],
  ['PSA', 3, 9],
  ['PSA', 10, 18],
  ['PSA', 19, 31],
  ['PSA', 32, 41],
  ['2SA', 1, 24],
  ['1CH', 1, 29],
  ['PSA', 51, 70],
  ['PSA', 42, 50],

  // United Kingdom — Solomon
  ['1KI', 1, 11],
  ['2CH', 1, 9],
  ['SNG', 1, 8],
  ['PRO', 1, 31],
  ['ECC', 1, 12],
  ['PSA', 72, 72],
  ['PSA', 127, 127],

  // Divided Kingdom (Early) & 9th-8th Century Prophets
  ['1KI', 12, 22],
  ['2CH', 10, 20],
  ['OBA', 1, 1],
  ['JOL', 1, 3],
  ['2KI', 1, 14],
  ['2CH', 21, 25],
  ['JON', 1, 4],
  ['AMO', 1, 9],
  ['HOS', 1, 14],
  ['2KI', 15, 17],
  ['2CH', 26, 28],
  ['ISA', 1, 39],
  ['MIC', 1, 7],

  // Judah Alone & 7th Century Prophets
  ['2KI', 18, 20],
  ['2CH', 29, 32],
  ['ISA', 40, 66],
  ['NAM', 1, 3],
  ['2KI', 21, 23],
  ['2CH', 33, 35],
  ['ZEP', 1, 3],
  ['HAB', 1, 3],
  ['JER', 1, 29],
  ['2KI', 24, 25],
  ['2CH', 36, 36],
  ['JER', 30, 52],
  ['LAM', 1, 5],

  // Exile (Babylon)
  ['EZK', 1, 48],
  ['DAN', 1, 12],
  ['PSA', 71, 71],
  ['PSA', 73, 89],

  // Return & Post-Exilic Restoration
  ['EZR', 1, 6],
  ['HAG', 1, 2],
  ['ZEC', 1, 14],
  ['EST', 1, 10],
  ['EZR', 7, 10],
  ['NEH', 1, 13],
  ['MAL', 1, 4],
  ['PSA', 91, 126],
  ['PSA', 128, 150],

  // The Gospels
  ['LUK', 1, 2],
  ['MAT', 1, 2],
  ['JHN', 1, 4],
  ['MRK', 1, 6],
  ['MAT', 3, 14],
  ['LUK', 3, 9],
  ['JHN', 5, 11],
  ['MRK', 7, 10],
  ['MAT', 15, 20],
  ['LUK', 10, 19],
  ['MRK', 11, 16],
  ['MAT', 21, 28],
  ['LUK', 20, 24],
  ['JHN', 12, 21],

  // Early Church & Epistles
  ['ACT', 1, 12],
  ['JAS', 1, 5],
  ['ACT', 13, 15],
  ['GAL', 1, 6],
  ['ACT', 16, 18],
  ['1TH', 1, 5],
  ['2TH', 1, 3],
  ['ACT', 19, 19],
  ['1CO', 1, 16],
  ['2CO', 1, 13],
  ['ACT', 20, 20],
  ['ROM', 1, 16],
  ['ACT', 21, 28],
  ['EPH', 1, 6],
  ['COL', 1, 4],
  ['PHM', 1, 1],
  ['PHP', 1, 4],
  ['1TI', 1, 6],
  ['TIT', 1, 3],
  ['1PE', 1, 5],
  ['2TI', 1, 4],
  ['2PE', 1, 3],
  ['HEB', 1, 13],
  ['JUD', 1, 1],
  ['1JN', 1, 5],
  ['2JN', 1, 1],
  ['3JN', 1, 1],

  // Revelation
  ['REV', 1, 22],
];

function buildChronologicalRefs(): ChapterRef[] {
  const seen = new Set<string>();
  const refs: ChapterRef[] = [];

  for (const [bookId, start, end] of CHRONO_RANGES) {
    const book = getBookById(bookId);
    if (!book) continue;
    for (let ch = start; ch <= end && ch <= book.chapters; ch++) {
      const key = chapterKey(book.id, ch);
      if (seen.has(key)) continue;
      seen.add(key);
      refs.push({
        bookId: book.id,
        bookName: book.name,
        chapter: ch,
        testament: book.testament,
        key,
      });
    }
  }

  // Safety guarantee: append any chapter not explicitly listed so total is always 1,189
  for (const ref of ALL_CHAPTER_REFS) {
    if (!seen.has(ref.key)) {
      seen.add(ref.key);
      refs.push(ref);
    }
  }

  return refs;
}

export const CHRONOLOGICAL_CHAPTER_REFS: ChapterRef[] = buildChronologicalRefs();
