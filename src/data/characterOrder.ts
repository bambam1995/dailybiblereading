import { ALL_CHAPTER_REFS, chapterKey, getBookById } from './bibleBooks';
import type { ChapterRef, Testament } from '../types/bible';

type Range = [bookId: string, start: number, end: number];

export interface CharacterArc {
  id: string;
  character: string;
  subtitle: string;
  testament: Testament;
  ranges: Range[];
}

export interface ResolvedCharacterArc {
  id: string;
  character: string;
  subtitle: string;
  testament: Testament;
  arcIndex: number; // 1-based
  startIndex: number; // 0-based index in CHARACTER_CHAPTER_REFS
  endIndex: number; // inclusive
  chapters: ChapterRef[];
}

/**
 * Bible in a Year by Characters — all 1,189 chapters organized into
 * 26 biblical character arcs from Adam & Noah to John the Beloved.
 */
export const CHARACTER_ARCS: CharacterArc[] = [
  {
    id: 'adam-noah',
    character: 'Adam, Eve & Noah',
    subtitle: 'Creation, the Fall & the Flood',
    testament: 'OT',
    ranges: [['GEN', 1, 11]],
  },
  {
    id: 'job',
    character: 'Job',
    subtitle: 'Faith Tested in Suffering',
    testament: 'OT',
    ranges: [['JOB', 1, 42]],
  },
  {
    id: 'abraham-isaac',
    character: 'Abraham & Isaac',
    subtitle: 'The Father of Faith & the Promised Son',
    testament: 'OT',
    ranges: [['GEN', 12, 26]],
  },
  {
    id: 'jacob-joseph',
    character: 'Jacob & Joseph',
    subtitle: 'From Deceiver to Israel & Providence in Egypt',
    testament: 'OT',
    ranges: [['GEN', 27, 50]],
  },
  {
    id: 'moses',
    character: 'Moses',
    subtitle: 'Deliverer, Lawgiver & Wilderness Intercessor',
    testament: 'OT',
    ranges: [
      ['EXO', 1, 40],
      ['LEV', 1, 27],
      ['NUM', 1, 36],
      ['PSA', 90, 90],
      ['DEU', 1, 34],
    ],
  },
  {
    id: 'joshua',
    character: 'Joshua',
    subtitle: 'Crossing Jordan & Taking the Promised Land',
    testament: 'OT',
    ranges: [['JOS', 1, 24]],
  },
  {
    id: 'judges',
    character: 'Deborah, Gideon & Samson',
    subtitle: 'The Judges — Deliverers in Dark Days',
    testament: 'OT',
    ranges: [['JDG', 1, 21]],
  },
  {
    id: 'ruth-boaz',
    character: 'Ruth & Boaz',
    subtitle: 'Loyalty, Love & the Kinsman-Redeemer',
    testament: 'OT',
    ranges: [['RUT', 1, 4]],
  },
  {
    id: 'samuel-saul',
    character: 'Hannah, Samuel & Saul',
    subtitle: 'The Prophet of Israel & the First King',
    testament: 'OT',
    ranges: [['1SA', 1, 15]],
  },
  {
    id: 'david',
    character: 'David',
    subtitle: 'Shepherd, Anointed Fugitive, King & Psalmist',
    testament: 'OT',
    ranges: [
      ['1SA', 16, 31],
      ['2SA', 1, 24],
      ['1CH', 1, 29],
      ['PSA', 1, 71],
    ],
  },
  {
    id: 'solomon',
    character: 'Solomon',
    subtitle: 'Wisdom, the Temple & Reflections on Life',
    testament: 'OT',
    ranges: [
      ['1KI', 1, 11],
      ['2CH', 1, 9],
      ['PSA', 72, 72],
      ['PSA', 127, 127],
      ['PRO', 1, 31],
      ['ECC', 1, 12],
      ['SNG', 1, 8],
    ],
  },
  {
    id: 'elijah-elisha',
    character: 'Elijah & Elisha',
    subtitle: 'Fire on Carmel, Double Portion & Early Kings',
    testament: 'OT',
    ranges: [
      ['1KI', 12, 22],
      ['2CH', 10, 20],
      ['2KI', 1, 13],
      ['2CH', 21, 24],
    ],
  },
  {
    id: 'jonah-amos-hosea',
    character: 'Jonah, Amos & Hosea',
    subtitle: 'Prophets to Israel & Nineveh',
    testament: 'OT',
    ranges: [
      ['OBA', 1, 1],
      ['JOL', 1, 3],
      ['JON', 1, 4],
      ['AMO', 1, 9],
      ['HOS', 1, 14],
      ['2KI', 14, 17],
      ['2CH', 25, 28],
    ],
  },
  {
    id: 'isaiah-hezekiah',
    character: 'Isaiah, Hezekiah & Micah',
    subtitle: 'The Prince of Prophets & the Righteous King',
    testament: 'OT',
    ranges: [
      ['2KI', 18, 20],
      ['2CH', 29, 32],
      ['ISA', 1, 66],
      ['MIC', 1, 7],
    ],
  },
  {
    id: 'josiah-watchmen',
    character: 'Josiah, Nahum, Habakkuk & Zephaniah',
    subtitle: "The Boy King's Revival & Watchmen Before Exile",
    testament: 'OT',
    ranges: [
      ['2KI', 21, 23],
      ['2CH', 33, 35],
      ['NAM', 1, 3],
      ['ZEP', 1, 3],
      ['HAB', 1, 3],
    ],
  },
  {
    id: 'jeremiah',
    character: 'Jeremiah',
    subtitle: 'The Weeping Prophet & the Fall of Jerusalem',
    testament: 'OT',
    ranges: [
      ['2KI', 24, 25],
      ['2CH', 36, 36],
      ['JER', 1, 52],
      ['LAM', 1, 5],
    ],
  },
  {
    id: 'ezekiel',
    character: 'Ezekiel',
    subtitle: 'Visions by the River Chebar & Dry Bones Living',
    testament: 'OT',
    ranges: [['EZK', 1, 48]],
  },
  {
    id: 'daniel',
    character: 'Daniel',
    subtitle: 'Uncompromising Faith in Babylon & Exilic Songs',
    testament: 'OT',
    ranges: [
      ['DAN', 1, 12],
      ['PSA', 73, 89],
    ],
  },
  {
    id: 'zerubbabel-haggai-zechariah',
    character: 'Zerubbabel, Haggai & Zechariah',
    subtitle: 'Rebuilding the Temple & Messianic Hope',
    testament: 'OT',
    ranges: [
      ['EZR', 1, 6],
      ['HAG', 1, 2],
      ['ZEC', 1, 14],
    ],
  },
  {
    id: 'esther-mordecai',
    character: 'Esther & Mordecai',
    subtitle: 'Courage for Such a Time as This',
    testament: 'OT',
    ranges: [['EST', 1, 10]],
  },
  {
    id: 'ezra-nehemiah',
    character: 'Ezra, Nehemiah & Malachi',
    subtitle: 'Rebuilding the Walls, the Law & Songs of Ascent',
    testament: 'OT',
    ranges: [
      ['EZR', 7, 10],
      ['NEH', 1, 13],
      ['MAL', 1, 4],
      ['PSA', 91, 126],
      ['PSA', 128, 150],
    ],
  },
  {
    id: 'jesus',
    character: 'Jesus Christ',
    subtitle: 'Incarnation, Ministry, Cross & Resurrection',
    testament: 'NT',
    ranges: [
      ['MAT', 1, 28],
      ['MRK', 1, 16],
      ['LUK', 1, 24],
      ['JHN', 1, 21],
    ],
  },
  {
    id: 'peter-early-church',
    character: 'Peter, Stephen & the Early Church',
    subtitle: 'Pentecost, the Name of Jesus & Bold Witness',
    testament: 'NT',
    ranges: [
      ['ACT', 1, 12],
      ['1PE', 1, 5],
      ['2PE', 1, 3],
    ],
  },
  {
    id: 'james-jude',
    character: 'James & Jude',
    subtitle: 'Brothers of the Lord — Living Faith & Contending',
    testament: 'NT',
    ranges: [
      ['JAS', 1, 5],
      ['JUD', 1, 1],
    ],
  },
  {
    id: 'paul',
    character: 'Paul the Apostle',
    subtitle: 'Missionary Journeys, Churches & Epistles',
    testament: 'NT',
    ranges: [
      ['ACT', 13, 28],
      ['ROM', 1, 16],
      ['1CO', 1, 16],
      ['2CO', 1, 13],
      ['GAL', 1, 6],
      ['EPH', 1, 6],
      ['PHP', 1, 4],
      ['COL', 1, 4],
      ['1TH', 1, 5],
      ['2TH', 1, 3],
      ['1TI', 1, 6],
      ['2TI', 1, 4],
      ['TIT', 1, 3],
      ['PHM', 1, 1],
      ['HEB', 1, 13],
    ],
  },
  {
    id: 'john',
    character: 'John the Beloved',
    subtitle: 'Letters of Love & the Revelation of Jesus Christ',
    testament: 'NT',
    ranges: [
      ['1JN', 1, 5],
      ['2JN', 1, 1],
      ['3JN', 1, 1],
      ['REV', 1, 22],
    ],
  },
];

function buildCharacterOrder(): {
  arcs: ResolvedCharacterArc[];
  refs: ChapterRef[];
  map: Map<string, ResolvedCharacterArc>;
} {
  const seen = new Set<string>();
  const refs: ChapterRef[] = [];
  const arcs: ResolvedCharacterArc[] = [];
  const map = new Map<string, ResolvedCharacterArc>();

  CHARACTER_ARCS.forEach((arcDef, idx) => {
    const startIndex = refs.length;
    const arcChapters: ChapterRef[] = [];

    for (const [bookId, start, end] of arcDef.ranges) {
      const book = getBookById(bookId);
      if (!book) continue;
      for (let ch = start; ch <= end; ch++) {
        if (ch < 1 || ch > book.chapters) continue;
        const key = chapterKey(book.id, ch);
        if (seen.has(key)) continue;
        seen.add(key);
        const ref: ChapterRef = {
          bookId: book.id,
          bookName: book.name,
          chapter: ch,
          testament: book.testament,
          key,
        };
        refs.push(ref);
        arcChapters.push(ref);
      }
    }

    const resolved: ResolvedCharacterArc = {
      id: arcDef.id,
      character: arcDef.character,
      subtitle: arcDef.subtitle,
      testament: arcDef.testament,
      arcIndex: idx + 1,
      startIndex,
      endIndex: Math.max(startIndex, refs.length - 1),
      chapters: arcChapters,
    };

    arcs.push(resolved);
    for (const ref of arcChapters) {
      map.set(ref.key, resolved);
    }
  });

  // Safety guarantee: append any unreferenced chapter (should always be 0)
  for (const ref of ALL_CHAPTER_REFS) {
    if (!seen.has(ref.key)) {
      seen.add(ref.key);
      refs.push(ref);
    }
  }

  return { arcs, refs, map };
}

const BUILT = buildCharacterOrder();

export const RESOLVED_CHARACTER_ARCS: ResolvedCharacterArc[] = BUILT.arcs;
export const CHARACTER_CHAPTER_REFS: ChapterRef[] = BUILT.refs;
export const CHAPTER_TO_CHARACTER_ARC: Map<string, ResolvedCharacterArc> = BUILT.map;

export function getArcDayRange(
  arc: ResolvedCharacterArc,
  totalDays: number
): { startDay: number; endDay: number } {
  const total = CHARACTER_CHAPTER_REFS.length || 1;
  const safeDays = Math.max(1, totalDays);
  const startDay = Math.max(1, Math.min(safeDays, Math.floor((arc.startIndex * safeDays) / total) + 1));
  const endDay = Math.max(
    startDay,
    Math.min(safeDays, Math.ceil(((arc.endIndex + 1) * safeDays) / total))
  );
  return { startDay, endDay };
}
