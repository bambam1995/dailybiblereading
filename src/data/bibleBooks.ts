import type { BibleBook, ChapterRef } from '../types/bible';

export const BIBLE_BOOKS: BibleBook[] = [
  // Old Testament — Pentateuch (5)
  { id: 'GEN', name: 'Genesis', shortName: 'Gen', aliases: ['gen', 'ge', 'gn', 'genesis'], testament: 'OT', category: 'Law', chapters: 50, order: 1 },
  { id: 'EXO', name: 'Exodus', shortName: 'Exo', aliases: ['exo', 'ex', 'exod', 'exodus'], testament: 'OT', category: 'Law', chapters: 40, order: 2 },
  { id: 'LEV', name: 'Leviticus', shortName: 'Lev', aliases: ['lev', 'le', 'lv', 'leviticus'], testament: 'OT', category: 'Law', chapters: 27, order: 3 },
  { id: 'NUM', name: 'Numbers', shortName: 'Num', aliases: ['num', 'nu', 'nm', 'nb', 'numbers'], testament: 'OT', category: 'Law', chapters: 36, order: 4 },
  { id: 'DEU', name: 'Deuteronomy', shortName: 'Deu', aliases: ['deu', 'deut', 'dt', 'de', 'deuteronomy'], testament: 'OT', category: 'Law', chapters: 34, order: 5 },

  // Old Testament — History (12)
  { id: 'JOS', name: 'Joshua', shortName: 'Jos', aliases: ['jos', 'josh', 'joshua'], testament: 'OT', category: 'History', chapters: 24, order: 6 },
  { id: 'JDG', name: 'Judges', shortName: 'Jdg', aliases: ['jdg', 'judg', 'jg', 'judges'], testament: 'OT', category: 'History', chapters: 21, order: 7 },
  { id: 'RUT', name: 'Ruth', shortName: 'Rut', aliases: ['rut', 'ruth', 'ru', 'rth'], testament: 'OT', category: 'History', chapters: 4, order: 8 },
  { id: '1SA', name: '1 Samuel', shortName: '1 Sam', aliases: ['1sa', '1sam', '1 sam', '1 samuel', '1samuel', 'i samuel', 'i sam'], testament: 'OT', category: 'History', chapters: 31, order: 9 },
  { id: '2SA', name: '2 Samuel', shortName: '2 Sam', aliases: ['2sa', '2sam', '2 sam', '2 samuel', '2samuel', 'ii samuel', 'ii sam'], testament: 'OT', category: 'History', chapters: 24, order: 10 },
  { id: '1KI', name: '1 Kings', shortName: '1 Kgs', aliases: ['1ki', '1kgs', '1 kgs', '1 king', '1 kings', '1kings', 'i kings'], testament: 'OT', category: 'History', chapters: 22, order: 11 },
  { id: '2KI', name: '2 Kings', shortName: '2 Kgs', aliases: ['2ki', '2kgs', '2 kgs', '2 king', '2 kings', '2kings', 'ii kings'], testament: 'OT', category: 'History', chapters: 25, order: 12 },
  { id: '1CH', name: '1 Chronicles', shortName: '1 Chr', aliases: ['1ch', '1chr', '1 chr', '1 chron', '1 chronicles', '1chronicles'], testament: 'OT', category: 'History', chapters: 29, order: 13 },
  { id: '2CH', name: '2 Chronicles', shortName: '2 Chr', aliases: ['2ch', '2chr', '2 chr', '2 chron', '2 chronicles', '2chronicles'], testament: 'OT', category: 'History', chapters: 36, order: 14 },
  { id: 'EZR', name: 'Ezra', shortName: 'Ezr', aliases: ['ezr', 'ezra'], testament: 'OT', category: 'History', chapters: 10, order: 15 },
  { id: 'NEH', name: 'Nehemiah', shortName: 'Neh', aliases: ['neh', 'ne', 'nehemiah'], testament: 'OT', category: 'History', chapters: 13, order: 16 },
  { id: 'EST', name: 'Esther', shortName: 'Est', aliases: ['est', 'esth', 'es', 'esther'], testament: 'OT', category: 'History', chapters: 10, order: 17 },

  // Old Testament — Poetry & Wisdom (5)
  { id: 'JOB', name: 'Job', shortName: 'Job', aliases: ['job', 'jb'], testament: 'OT', category: 'Poetry', chapters: 42, order: 18 },
  { id: 'PSA', name: 'Psalms', shortName: 'Ps', aliases: ['psa', 'ps', 'psalm', 'psalms', 'pslm', 'psm'], testament: 'OT', category: 'Poetry', chapters: 150, order: 19 },
  { id: 'PRO', name: 'Proverbs', shortName: 'Prov', aliases: ['pro', 'prov', 'pr', 'prv', 'proverbs'], testament: 'OT', category: 'Poetry', chapters: 31, order: 20 },
  { id: 'ECC', name: 'Ecclesiastes', shortName: 'Eccl', aliases: ['ecc', 'eccl', 'eccles', 'ec', 'ecclesiastes'], testament: 'OT', category: 'Poetry', chapters: 12, order: 21 },
  { id: 'SNG', name: 'Song of Solomon', shortName: 'Song', aliases: ['sng', 'song', 'sos', 'so', 'song of solomon', 'song of songs', 'canticles'], testament: 'OT', category: 'Poetry', chapters: 8, order: 22 },

  // Old Testament — Major Prophets (5)
  { id: 'ISA', name: 'Isaiah', shortName: 'Isa', aliases: ['isa', 'is', 'isaiah'], testament: 'OT', category: 'Major Prophets', chapters: 66, order: 23 },
  { id: 'JER', name: 'Jeremiah', shortName: 'Jer', aliases: ['jer', 'je', 'jr', 'jeremiah'], testament: 'OT', category: 'Major Prophets', chapters: 52, order: 24 },
  { id: 'LAM', name: 'Lamentations', shortName: 'Lam', aliases: ['lam', 'la', 'lamentations'], testament: 'OT', category: 'Major Prophets', chapters: 5, order: 25 },
  { id: 'EZK', name: 'Ezekiel', shortName: 'Ezek', aliases: ['ezk', 'ezek', 'eze', 'ezekiel'], testament: 'OT', category: 'Major Prophets', chapters: 48, order: 26 },
  { id: 'DAN', name: 'Daniel', shortName: 'Dan', aliases: ['dan', 'da', 'dn', 'daniel'], testament: 'OT', category: 'Major Prophets', chapters: 12, order: 27 },

  // Old Testament — Minor Prophets (12)
  { id: 'HOS', name: 'Hosea', shortName: 'Hos', aliases: ['hos', 'ho', 'hosea'], testament: 'OT', category: 'Minor Prophets', chapters: 14, order: 28 },
  { id: 'JOL', name: 'Joel', shortName: 'Joel', aliases: ['jol', 'joel', 'jl'], testament: 'OT', category: 'Minor Prophets', chapters: 3, order: 29 },
  { id: 'AMO', name: 'Amos', shortName: 'Amos', aliases: ['amo', 'amos', 'am'], testament: 'OT', category: 'Minor Prophets', chapters: 9, order: 30 },
  { id: 'OBA', name: 'Obadiah', shortName: 'Obad', aliases: ['oba', 'obad', 'ob', 'obadiah'], testament: 'OT', category: 'Minor Prophets', chapters: 1, order: 31 },
  { id: 'JON', name: 'Jonah', shortName: 'Jonah', aliases: ['jon', 'jonah', 'jnh'], testament: 'OT', category: 'Minor Prophets', chapters: 4, order: 32 },
  { id: 'MIC', name: 'Micah', shortName: 'Mic', aliases: ['mic', 'mc', 'micah'], testament: 'OT', category: 'Minor Prophets', chapters: 7, order: 33 },
  { id: 'NAM', name: 'Nahum', shortName: 'Nah', aliases: ['nam', 'nah', 'na', 'nahum'], testament: 'OT', category: 'Minor Prophets', chapters: 3, order: 34 },
  { id: 'HAB', name: 'Habakkuk', shortName: 'Hab', aliases: ['hab', 'hb', 'habakkuk'], testament: 'OT', category: 'Minor Prophets', chapters: 3, order: 35 },
  { id: 'ZEP', name: 'Zephaniah', shortName: 'Zeph', aliases: ['zep', 'zeph', 'zp', 'zephaniah'], testament: 'OT', category: 'Minor Prophets', chapters: 3, order: 36 },
  { id: 'HAG', name: 'Haggai', shortName: 'Hag', aliases: ['hag', 'hg', 'haggai'], testament: 'OT', category: 'Minor Prophets', chapters: 2, order: 37 },
  { id: 'ZEC', name: 'Zechariah', shortName: 'Zech', aliases: ['zec', 'zech', 'zc', 'zechariah'], testament: 'OT', category: 'Minor Prophets', chapters: 14, order: 38 },
  { id: 'MAL', name: 'Malachi', shortName: 'Mal', aliases: ['mal', 'ml', 'malachi'], testament: 'OT', category: 'Minor Prophets', chapters: 4, order: 39 },

  // New Testament — Gospels (4)
  { id: 'MAT', name: 'Matthew', shortName: 'Matt', aliases: ['mat', 'matt', 'mt', 'matthew'], testament: 'NT', category: 'Gospels', chapters: 28, order: 40 },
  { id: 'MRK', name: 'Mark', shortName: 'Mark', aliases: ['mrk', 'mark', 'mk', 'mr'], testament: 'NT', category: 'Gospels', chapters: 16, order: 41 },
  { id: 'LUK', name: 'Luke', shortName: 'Luke', aliases: ['luk', 'luke', 'lk'], testament: 'NT', category: 'Gospels', chapters: 24, order: 42 },
  { id: 'JHN', name: 'John', shortName: 'John', aliases: ['jhn', 'john', 'jn', 'jhn'], testament: 'NT', category: 'Gospels', chapters: 21, order: 43 },

  // New Testament — History (1)
  { id: 'ACT', name: 'Acts', shortName: 'Acts', aliases: ['act', 'acts', 'ac'], testament: 'NT', category: 'History', chapters: 28, order: 44 },

  // New Testament — Pauline Epistles (13)
  { id: 'ROM', name: 'Romans', shortName: 'Rom', aliases: ['rom', 'ro', 'rm', 'romans'], testament: 'NT', category: 'Epistles', chapters: 16, order: 45 },
  { id: '1CO', name: '1 Corinthians', shortName: '1 Cor', aliases: ['1co', '1cor', '1 cor', '1 corinthians', '1corinthians'], testament: 'NT', category: 'Epistles', chapters: 16, order: 46 },
  { id: '2CO', name: '2 Corinthians', shortName: '2 Cor', aliases: ['2co', '2cor', '2 cor', '2 corinthians', '2corinthians'], testament: 'NT', category: 'Epistles', chapters: 13, order: 47 },
  { id: 'GAL', name: 'Galatians', shortName: 'Gal', aliases: ['gal', 'ga', 'galatians'], testament: 'NT', category: 'Epistles', chapters: 6, order: 48 },
  { id: 'EPH', name: 'Ephesians', shortName: 'Eph', aliases: ['eph', 'ep', 'ephesians'], testament: 'NT', category: 'Epistles', chapters: 6, order: 49 },
  { id: 'PHP', name: 'Philippians', shortName: 'Phil', aliases: ['php', 'phil', 'phl', 'philippians'], testament: 'NT', category: 'Epistles', chapters: 4, order: 50 },
  { id: 'COL', name: 'Colossians', shortName: 'Col', aliases: ['col', 'co', 'colossians'], testament: 'NT', category: 'Epistles', chapters: 4, order: 51 },
  { id: '1TH', name: '1 Thessalonians', shortName: '1 Thess', aliases: ['1th', '1thess', '1 thess', '1 thes', '1 thessalonians', '1thessalonians'], testament: 'NT', category: 'Epistles', chapters: 5, order: 52 },
  { id: '2TH', name: '2 Thessalonians', shortName: '2 Thess', aliases: ['2th', '2thess', '2 thess', '2 thes', '2 thessalonians', '2thessalonians'], testament: 'NT', category: 'Epistles', chapters: 3, order: 53 },
  { id: '1TI', name: '1 Timothy', shortName: '1 Tim', aliases: ['1ti', '1tim', '1 tim', '1 timothy', '1timothy'], testament: 'NT', category: 'Epistles', chapters: 6, order: 54 },
  { id: '2TI', name: '2 Timothy', shortName: '2 Tim', aliases: ['2ti', '2tim', '2 tim', '2 timothy', '2timothy'], testament: 'NT', category: 'Epistles', chapters: 4, order: 55 },
  { id: 'TIT', name: 'Titus', shortName: 'Titus', aliases: ['tit', 'ti', 'titus'], testament: 'NT', category: 'Epistles', chapters: 3, order: 56 },
  { id: 'PHM', name: 'Philemon', shortName: 'Phlm', aliases: ['phm', 'phlm', 'philemon', 'philem'], testament: 'NT', category: 'Epistles', chapters: 1, order: 57 },

  // New Testament — General Epistles (8)
  { id: 'HEB', name: 'Hebrews', shortName: 'Heb', aliases: ['heb', 'he', 'hebrews'], testament: 'NT', category: 'General Epistles', chapters: 13, order: 58 },
  { id: 'JAS', name: 'James', shortName: 'Jas', aliases: ['jas', 'jm', 'james', 'jam'], testament: 'NT', category: 'General Epistles', chapters: 5, order: 59 },
  { id: '1PE', name: '1 Peter', shortName: '1 Pet', aliases: ['1pe', '1pet', '1 pet', '1 peter', '1peter'], testament: 'NT', category: 'General Epistles', chapters: 5, order: 60 },
  { id: '2PE', name: '2 Peter', shortName: '2 Pet', aliases: ['2pe', '2pet', '2 pet', '2 peter', '2peter'], testament: 'NT', category: 'General Epistles', chapters: 3, order: 61 },
  { id: '1JN', name: '1 John', shortName: '1 John', aliases: ['1jn', '1jhn', '1 jn', '1 john', '1john'], testament: 'NT', category: 'General Epistles', chapters: 5, order: 62 },
  { id: '2JN', name: '2 John', shortName: '2 John', aliases: ['2jn', '2jhn', '2 jn', '2 john', '2john'], testament: 'NT', category: 'General Epistles', chapters: 1, order: 63 },
  { id: '3JN', name: '3 John', shortName: '3 John', aliases: ['3jn', '3jhn', '3 jn', '3 john', '3john'], testament: 'NT', category: 'General Epistles', chapters: 1, order: 64 },
  { id: 'JUD', name: 'Jude', shortName: 'Jude', aliases: ['jud', 'jd', 'jude'], testament: 'NT', category: 'General Epistles', chapters: 1, order: 65 },

  // New Testament — Prophecy (1)
  { id: 'REV', name: 'Revelation', shortName: 'Rev', aliases: ['rev', 're', 'revelation', 'revelations'], testament: 'NT', category: 'Prophecy', chapters: 22, order: 66 },
];

export const OT_BOOKS = BIBLE_BOOKS.filter((b) => b.testament === 'OT');
export const NT_BOOKS = BIBLE_BOOKS.filter((b) => b.testament === 'NT');

export const OT_CHAPTERS = OT_BOOKS.reduce((sum, b) => sum + b.chapters, 0); // 929
export const NT_CHAPTERS = NT_BOOKS.reduce((sum, b) => sum + b.chapters, 0); // 260
export const TOTAL_CHAPTERS = OT_CHAPTERS + NT_CHAPTERS; // 1189

const BOOK_MAP = new Map<string, BibleBook>(BIBLE_BOOKS.map((b) => [b.id, b]));

export function getBookById(bookId: string): BibleBook | undefined {
  return BOOK_MAP.get(bookId.toUpperCase());
}

export function chapterKey(bookId: string, chapter: number): string {
  return `${bookId.toUpperCase()}:${chapter}`;
}

export function verseKey(bookId: string, chapter: number, verse: number): string {
  return `${bookId.toUpperCase()}:${chapter}:${verse}`;
}

export function parseChapterKey(key: string): { bookId: string; chapter: number } | null {
  const parts = key.split(':');
  if (parts.length !== 2) return null;
  const chapter = Number(parts[1]);
  if (!Number.isInteger(chapter) || chapter < 1) return null;
  if (!getBookById(parts[0])) return null;
  return { bookId: parts[0].toUpperCase(), chapter };
}

export const ALL_CHAPTER_REFS: ChapterRef[] = BIBLE_BOOKS.flatMap((book) =>
  Array.from({ length: book.chapters }, (_, i) => ({
    bookId: book.id,
    bookName: book.name,
    chapter: i + 1,
    testament: book.testament,
    key: chapterKey(book.id, i + 1),
  }))
);

export const OT_CHAPTER_REFS: ChapterRef[] = ALL_CHAPTER_REFS.filter((c) => c.testament === 'OT');
export const NT_CHAPTER_REFS: ChapterRef[] = ALL_CHAPTER_REFS.filter((c) => c.testament === 'NT');

export function getChapterIndex(bookId: string, chapter: number): number {
  const targetKey = chapterKey(bookId, chapter);
  return ALL_CHAPTER_REFS.findIndex((c) => c.key === targetKey);
}

export function getNextChapter(bookId: string, chapter: number): ChapterRef | null {
  const idx = getChapterIndex(bookId, chapter);
  if (idx < 0 || idx >= ALL_CHAPTER_REFS.length - 1) return null;
  return ALL_CHAPTER_REFS[idx + 1];
}

export function getPrevChapter(bookId: string, chapter: number): ChapterRef | null {
  const idx = getChapterIndex(bookId, chapter);
  if (idx <= 0) return null;
  return ALL_CHAPTER_REFS[idx - 1];
}

export interface ParsedSearchQuery {
  matchedBooks: BibleBook[];
  exactReference: { book: BibleBook; chapter: number } | null;
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

export function parseReferenceQuery(rawQuery: string): ParsedSearchQuery {
  const query = normalizeText(rawQuery);
  if (!query) {
    return { matchedBooks: BIBLE_BOOKS, exactReference: null };
  }

  // Match optional chapter number at the end, e.g., "John 3", "Ps 23", "1jn 4", "song of solomon 2"
  const match = query.match(/^([1-3]?\s*[a-z][a-z\s]*?)(?:\s+(\d{1,3}))$/);
  const bookPart = match ? normalizeText(match[1]) : query;
  const chapterNum = match ? Number(match[2]) : null;
  const bookPartCompact = bookPart.replace(/\s+/g, '');

  const scoreBook = (book: BibleBook): number => {
    const name = normalizeText(book.name);
    const nameCompact = name.replace(/\s+/g, '');
    const id = book.id.toLowerCase();
    const short = normalizeText(book.shortName);
    const aliases = book.aliases.map((a) => normalizeText(a));
    const aliasesCompact = aliases.map((a) => a.replace(/\s+/g, ''));

    if (name === bookPart || nameCompact === bookPartCompact || id === bookPartCompact) return 100;
    if (aliases.includes(bookPart) || aliasesCompact.includes(bookPartCompact)) return 95;
    if (name.startsWith(bookPart) || nameCompact.startsWith(bookPartCompact)) return 85;
    if (short.startsWith(bookPart) || aliasesCompact.some((a) => a.startsWith(bookPartCompact))) return 75;
    if (name.includes(bookPart) || nameCompact.includes(bookPartCompact)) return 60;
    if (aliases.some((a) => a.includes(bookPart))) return 50;
    if (normalizeText(book.category).includes(bookPart)) return 30;
    return 0;
  };

  const scored = BIBLE_BOOKS.map((book) => ({ book, score: scoreBook(book) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.book.order - b.book.order);

  const matchedBooks = scored.map((item) => item.book);

  let exactReference: { book: BibleBook; chapter: number } | null = null;
  if (chapterNum && chapterNum >= 1 && scored.length > 0) {
    const topBook = scored.find((s) => s.score >= 70 && chapterNum <= s.book.chapters)?.book
      ?? scored.find((s) => chapterNum <= s.book.chapters)?.book;
    if (topBook) {
      exactReference = { book: topBook, chapter: chapterNum };
    }
  } else if (scored.length > 0 && scored[0].score >= 85 && query.length >= 2) {
    exactReference = null;
  }

  return { matchedBooks, exactReference };
}

export function formatReferenceRange(refs: ChapterRef[]): string {
  if (refs.length === 0) return 'No reading assigned';
  const groups: { bookName: string; start: number; end: number }[] = [];
  for (const r of refs) {
    const last = groups[groups.length - 1];
    if (last && last.bookName === r.bookName && r.chapter === last.end + 1) {
      last.end = r.chapter;
    } else {
      groups.push({ bookName: r.bookName, start: r.chapter, end: r.chapter });
    }
  }
  return groups
    .map((g) => (g.start === g.end ? `${g.bookName} ${g.start}` : `${g.bookName} ${g.start}–${g.end}`))
    .join('; ');
}
