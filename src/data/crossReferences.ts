import { getBookById } from './bibleBooks';

export interface CrossReference {
  bookId: string;
  chapter: number;
  verse: number;
  label: string;
  note?: string;
}

const RAW_CROSS_REFS: Record<string, string[]> = {
  'GEN:1:1': ['JHN:1:1', 'HEB:11:3', 'PSA:33:6', 'ISA:45:18'],
  'GEN:1:3': ['2CO:4:6', 'JHN:1:4', 'PSA:33:9'],
  'GEN:1:26': ['GEN:5:1', 'EPH:4:24', 'COL:3:10'],
  'GEN:1:27': ['MAT:19:4', 'GAL:3:28', 'PSA:139:14'],
  'GEN:3:15': ['GAL:4:4', '1JN:3:8', 'REV:12:9'],
  'GEN:12:3': ['GAL:3:8', 'ACT:3:25', 'MAT:1:1'],
  'GEN:15:6': ['ROM:4:3', 'GAL:3:6', 'JAS:2:23'],
  'EXO:12:13': ['1CO:5:7', 'JHN:1:29', '1PE:1:19'],
  'EXO:14:14': ['DEU:1:30', '2CH:20:17', 'PSA:46:1'],
  'EXO:20:3': ['DEU:5:7', 'MAT:4:10', '1JN:5:21'],
  'LEV:19:18': ['MAT:22:39', 'ROM:13:9', 'GAL:5:14'],
  'NUM:6:24': ['PSA:67:1', '2CO:13:14', 'EPH:1:3'],
  'DEU:6:4': ['MRK:12:29', '1CO:8:6', 'EPH:4:6'],
  'DEU:6:5': ['MAT:22:37', 'MRK:12:30', 'LUK:10:27'],
  'DEU:31:6': ['JOS:1:9', 'HEB:13:5', 'ISA:41:10'],
  'JOS:1:8': ['PSA:1:2', '2TI:3:16', 'COL:3:16'],
  'JOS:1:9': ['ISA:41:10', 'DEU:31:6', 'PSA:27:1'],
  'JOS:24:15': ['MAT:6:24', '1KI:18:21', 'JHN:6:68'],
  '2CH:7:14': ['JAS:4:10', '1JN:1:9', 'JER:29:12'],
  'JOB:19:25': ['1CO:15:20', 'JHN:11:25', 'ROM:8:11'],
  'PSA:1:1': ['PSA:119:1', 'JER:17:7', 'PRO:4:14'],
  'PSA:1:2': ['JOS:1:8', 'PSA:119:97', 'PSA:19:10'],
  'PSA:1:3': ['JER:17:8', 'EZK:47:12', 'JHN:15:5'],
  'PSA:19:1': ['ROM:1:20', 'GEN:1:1', 'PSA:97:6'],
  'PSA:22:1': ['MAT:27:46', 'MRK:15:34'],
  'PSA:23:1': ['JHN:10:11', 'EZK:34:11', 'ISA:40:11', '1PE:2:25'],
  'PSA:23:4': ['ISA:43:2', 'MAT:28:20', 'PSA:118:6'],
  'PSA:23:6': ['PSA:27:4', 'JHN:14:2', 'REV:21:3'],
  'PSA:27:1': ['ISA:12:2', 'ROM:8:31', 'JHN:8:12'],
  'PSA:34:8': ['1PE:2:3', 'PSA:16:11', 'MAT:5:6'],
  'PSA:37:4': ['MAT:6:33', 'PSA:145:19', 'JHN:15:7'],
  'PSA:46:1': ['ISA:41:10', 'NAM:1:7', 'ROM:8:31'],
  'PSA:46:10': ['EXO:14:14', 'ISA:30:15', 'PHP:4:7'],
  'PSA:51:10': ['2CO:5:17', 'EZK:36:26', 'EPH:4:24'],
  'PSA:91:1': ['PSA:27:5', 'PSA:121:7', 'JHN:15:4'],
  'PSA:103:12': ['MIC:7:19', 'ISA:43:25', '1JN:1:9'],
  'PSA:119:105': ['PRO:6:23', 'JHN:8:12', '2PE:1:19'],
  'PSA:121:1': ['PSA:124:8', 'HEB:12:2', 'ISA:40:26'],
  'PSA:139:14': ['GEN:1:27', 'EPH:2:10', 'JER:1:5'],
  'PRO:3:5': ['JER:17:7', 'ISA:26:3', 'PSA:37:5', 'ROM:8:28'],
  'PRO:3:6': ['PSA:25:5', 'PRO:16:9', 'JAS:1:5'],
  'PRO:3:11': ['HEB:12:5', 'REV:3:19', 'JOB:5:17'],
  'PRO:4:23': ['MAT:15:19', 'PHP:4:7', 'LUK:6:45'],
  'PRO:16:9': ['PRO:19:21', 'JER:10:23', 'PSA:37:23'],
  'PRO:18:10': ['PSA:61:3', 'PSA:91:2', 'NAM:1:7'],
  'ECC:3:1': ['GAL:6:9', 'DAN:2:21', 'ACT:1:7'],
  'ISA:7:14': ['MAT:1:23', 'LUK:1:31'],
  'ISA:9:6': ['LUK:2:11', 'JHN:14:27', 'MAT:28:18'],
  'ISA:26:3': ['PHP:4:7', 'JHN:14:27', 'PRO:3:5'],
  'ISA:40:31': ['PHP:4:13', '2CO:12:9', 'PSA:27:14'],
  'ISA:41:10': ['JOS:1:9', 'ROM:8:31', 'HEB:13:6'],
  'ISA:43:2': ['PSA:23:4', 'DAN:3:25', 'MAT:28:20'],
  'ISA:53:5': ['1PE:2:24', 'ROM:4:25', '2CO:5:21'],
  'JER:29:11': ['ROM:8:28', 'EPH:2:10', 'PRO:3:6'],
  'LAM:3:22': ['PSA:103:8', '2CO:1:3', 'TIT:3:5'],
  'LAM:3:23': ['HEB:13:8', 'PSA:36:5', '2TI:2:13'],
  'EZK:36:26': ['2CO:5:17', 'PSA:51:10', 'JHN:3:5'],
  'MIC:6:8': ['DEU:10:12', 'MAT:23:23', 'JAS:1:27'],
  'MAT:5:3': ['LUK:6:20', 'ISA:66:2', 'PSA:51:17'],
  'MAT:5:14': ['JHN:8:12', 'PHP:2:15', 'EPH:5:8'],
  'MAT:6:33': ['LUK:12:31', 'PSA:37:4', 'PRO:3:6'],
  'MAT:11:28': ['JHN:7:37', 'PSA:55:22', '1PE:5:7'],
  'MAT:22:37': ['DEU:6:5', 'MRK:12:30', '1JN:4:19'],
  'MAT:28:19': ['MRK:16:15', 'ACT:2:38', 'LUK:24:47'],
  'MAT:28:20': ['HEB:13:5', 'PSA:23:4', 'ISA:41:10'],
  'LUK:2:11': ['ISA:9:6', 'JHN:3:16', 'ACT:4:12'],
  'LUK:9:23': ['GAL:2:20', 'MAT:16:24', 'ROM:12:1'],
  'JHN:1:1': ['GEN:1:1', '1JN:1:1', 'REV:19:13', 'COL:1:16'],
  'JHN:1:4': ['JHN:8:12', 'PSA:36:9', '1JN:5:11'],
  'JHN:1:12': ['GAL:3:26', 'ROM:8:15', '1JN:3:1'],
  'JHN:1:14': ['PHP:2:7', 'HEB:2:14', '1TI:3:16'],
  'JHN:3:3': ['JHN:3:5', '2CO:5:17', '1PE:1:23'],
  'JHN:3:5': ['ACT:2:38', 'TIT:3:5', 'EZK:36:25'],
  'JHN:3:16': ['ROM:5:8', '1JN:4:9', 'EPH:2:8', 'JHN:1:12'],
  'JHN:3:17': ['JHN:12:47', 'LUK:19:10', 'ROM:8:1'],
  'JHN:8:12': ['PSA:27:1', 'JHN:1:4', 'MAT:5:14'],
  'JHN:10:10': ['PSA:23:1', 'JHN:6:35', '1JN:5:12'],
  'JHN:10:11': ['PSA:23:1', 'HEB:13:20', '1PE:5:4'],
  'JHN:14:6': ['ACT:4:12', '1TI:2:5', 'JHN:1:17'],
  'JHN:14:27': ['PHP:4:7', 'ISA:26:3', 'JHN:16:33'],
  'JHN:15:5': ['GAL:5:22', 'PHP:4:13', 'PSA:1:3'],
  'JHN:16:33': ['ROM:8:37', '1JN:5:4', 'JHN:14:27'],
  'ACT:1:8': ['ACT:2:4', 'LUK:24:49', '2TI:1:7'],
  'ACT:2:38': ['JHN:3:5', 'ACT:10:48', 'ROM:6:4'],
  'ACT:4:12': ['JHN:14:6', '1TI:2:5', 'ROM:10:9'],
  'ROM:3:23': ['ROM:6:23', 'ECC:7:20', '1JN:1:8'],
  'ROM:5:8': ['JHN:3:16', '1JN:4:10', 'EPH:2:4'],
  'ROM:6:23': ['ROM:3:23', 'JHN:10:10', 'EPH:2:8'],
  'ROM:8:1': ['JHN:3:18', 'JHN:5:24', '2CO:5:17'],
  'ROM:8:28': ['GEN:50:20', 'JER:29:11', 'PRO:3:5'],
  'ROM:8:31': ['PSA:118:6', 'ISA:54:17', 'PSA:27:1'],
  'ROM:8:38': ['JHN:10:28', 'EPH:3:18', '1JN:4:16'],
  'ROM:12:1': ['1CO:6:20', 'LUK:9:23', 'HEB:13:15'],
  'ROM:12:2': ['EPH:4:23', 'COL:3:10', '1JN:2:15'],
  '1CO:10:13': ['2PE:2:9', 'HEB:2:18', 'PHP:4:13'],
  '1CO:13:4': ['COL:3:12', 'GAL:5:22', 'EPH:4:32'],
  '1CO:13:13': ['COL:3:14', '1TH:1:3', '1JN:4:8'],
  '2CO:5:17': ['GAL:6:15', 'EPH:4:24', 'REV:21:5'],
  '2CO:12:9': ['PHP:4:13', 'ISA:40:29', 'HEB:4:16'],
  'GAL:2:20': ['ROM:6:6', '2CO:5:15', 'PHP:1:21'],
  'GAL:5:22': ['COL:3:12', 'EPH:5:9', '1CO:13:4'],
  'EPH:2:8': ['ROM:3:24', 'TIT:3:5', 'JHN:3:16'],
  'EPH:2:10': ['2CO:5:17', 'MAT:5:16', 'TIT:2:14'],
  'EPH:3:20': ['MAT:19:26', 'LUK:1:37', 'ROM:16:25'],
  'PHP:4:6': ['1PE:5:7', 'MAT:6:25', 'PSA:55:22'],
  'PHP:4:7': ['ISA:26:3', 'JHN:14:27', 'COL:3:15'],
  'PHP:4:8': ['COL:3:2', 'ROM:12:2', 'PSA:19:14'],
  'PHP:4:13': ['2CO:12:9', 'ISA:40:31', 'JHN:15:5'],
  'PHP:4:19': ['2CO:9:8', 'PSA:23:1', 'MAT:6:33'],
  'COL:3:23': ['EPH:6:7', '1CO:10:31', 'ECC:9:10'],
  '1TH:5:16': ['PHP:4:4', 'PSA:100:4', 'EPH:5:20'],
  '2TI:1:7': ['ROM:8:15', 'ISA:41:10', 'ACT:1:8'],
  '2TI:3:16': ['2PE:1:21', 'PSA:119:105', 'HEB:4:12'],
  'HEB:4:12': ['EPH:6:17', '2TI:3:16', 'ISA:55:11'],
  'HEB:11:1': ['2CO:5:7', 'ROM:8:24', 'JHN:20:29'],
  'HEB:12:2': ['PHP:2:8', 'COL:3:1', 'PSA:121:1'],
  'HEB:13:8': ['MAL:3:6', 'REV:1:8', 'LAM:3:23'],
  'JAS:1:5': ['PRO:2:6', 'PRO:3:6', 'MAT:7:7'],
  'JAS:1:17': ['MAL:3:6', 'JHN:3:27', 'ROM:11:36'],
  '1PE:5:7': ['PSA:55:22', 'PHP:4:6', 'MAT:6:25'],
  '1JN:1:9': ['PSA:103:12', 'PRO:28:13', 'ISA:1:18'],
  '1JN:4:8': ['JHN:3:16', 'ROM:5:8', '1CO:13:4'],
  '1JN:4:19': ['ROM:5:8', 'EPH:2:4', 'JHN:15:16'],
  'REV:21:4': ['ISA:25:8', 'REV:7:17', '1CO:15:54'],
  'REV:21:5': ['2CO:5:17', 'ISA:43:19', 'ISA:65:17'],
};

const BOOK_DEFAULT_PARALLELS: Record<string, { refs: string[]; note: string }> = {
  GEN: { refs: ['JHN:1:1', 'HEB:11:3', 'ROM:4:3'], note: 'Foundations & Faith' },
  EXO: { refs: ['1CO:5:7', 'HEB:11:28', 'JHN:1:29'], note: 'Redemption & Deliverance' },
  LEV: { refs: ['HEB:9:14', 'HEB:10:10', 'MAT:22:39'], note: 'Holiness & Sacrifice' },
  PSA: { refs: ['EPH:5:19', 'COL:3:16', 'JAS:5:13'], note: 'Worship & Prayer' },
  PRO: { refs: ['JAS:1:5', 'COL:2:3', 'MAT:7:24'], note: 'Wisdom for Daily Life' },
  ISA: { refs: ['1PE:2:24', 'LUK:4:18', 'MAT:1:23'], note: 'Prophetic Promise' },
  MAT: { refs: ['MRK:1:1', 'LUK:1:1', 'ISA:53:5'], note: 'Gospel Parallel' },
  MRK: { refs: ['MAT:1:1', 'LUK:1:1', 'ACT:1:1'], note: 'Gospel Parallel' },
  LUK: { refs: ['MAT:1:1', 'ACT:1:1', 'JHN:1:1'], note: 'Gospel Parallel' },
  JHN: { refs: ['1JN:1:1', 'GEN:1:1', 'ROM:5:8'], note: 'Life & Light in Christ' },
  ACT: { refs: ['MAT:28:19', 'LUK:24:47', 'EPH:4:1'], note: 'Early Church Mission' },
  ROM: { refs: ['GAL:2:20', 'EPH:2:8', 'JHN:3:16'], note: 'Grace & Faith' },
  REV: { refs: ['DAN:7:13', 'ISA:65:17', 'GEN:1:1'], note: 'New Creation & Hope' },
};

function parseRefString(refStr: string, note?: string): CrossReference | null {
  const [bookId, chStr, vStr] = refStr.split(':');
  const book = getBookById(bookId);
  const chapter = Number(chStr);
  const verse = Number(vStr);
  if (!book || !Number.isInteger(chapter) || !Number.isInteger(verse)) return null;
  return {
    bookId: book.id,
    chapter,
    verse,
    label: `${book.shortName} ${chapter}:${verse}`,
    note,
  };
}

export function getCrossReferences(
  bookId: string,
  chapter: number,
  verse: number
): { refs: CrossReference[]; isChapterLevel: boolean } {
  const exactKey = `${bookId.toUpperCase()}:${chapter}:${verse}`;
  const exactList = RAW_CROSS_REFS[exactKey];
  if (exactList && exactList.length > 0) {
    return {
      refs: exactList
        .map((s) => parseRefString(s))
        .filter((x): x is CrossReference => x !== null),
      isChapterLevel: false,
    };
  }

  // Fallback to curated book thematic parallels (excluding exact self reference)
  const fallback = BOOK_DEFAULT_PARALLELS[bookId.toUpperCase()] ?? {
    refs: ['PSA:119:105', 'ROM:15:4', '2TI:3:16'],
    note: 'Connected Scripture',
  };
  return {
    refs: fallback.refs
      .map((s) => parseRefString(s, fallback.note))
      .filter((x): x is CrossReference => x !== null && !(x.bookId === bookId && x.chapter === chapter && x.verse === verse)),
    isChapterLevel: true,
  };
}
