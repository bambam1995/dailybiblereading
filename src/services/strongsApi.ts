import { BIBLE_BOOKS } from '../data/bibleBooks';
import type {
  StrongsChapterData,
  StrongsEntry,
  StrongsOutlineItem,
  StrongsToken,
  Testament,
} from '../types/bible';
import { apiUrl } from './storage';

const CHAPTER_CACHE_KEY = 'dbr_strongs_chapters_v1';
const DEFS_CACHE_KEY = 'dbr_strongs_defs_v1';
const MAX_CACHED_CHAPTERS = 60;
const MAX_CACHED_DEFS = 300;

interface CacheMap<T> {
  order: string[];
  entries: Record<string, T>;
}

function readCache<T>(storageKey: string): CacheMap<T> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return { order: [], entries: {} };
    const parsed = JSON.parse(raw) as CacheMap<T>;
    if (parsed && Array.isArray(parsed.order) && parsed.entries && typeof parsed.entries === 'object') {
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return { order: [], entries: {} };
}

function writeCache<T>(storageKey: string, map: CacheMap<T>, maxItems: number): void {
  try {
    while (map.order.length > maxItems) {
      const oldest = map.order.shift();
      if (oldest) delete map.entries[oldest];
    }
    localStorage.setItem(storageKey, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function getCachedItem<T>(storageKey: string, key: string): T | null {
  const map = readCache<T>(storageKey);
  return map.entries[key] ?? null;
}

function setCachedItem<T>(storageKey: string, key: string, value: T, maxItems: number): void {
  const map = readCache<T>(storageKey);
  map.order = map.order.filter((k) => k !== key);
  map.order.push(key);
  map.entries[key] = value;
  writeCache(storageKey, map, maxItems);
}

export function clearStrongsCache(): void {
  try {
    localStorage.removeItem(CHAPTER_CACHE_KEY);
    localStorage.removeItem(DEFS_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function decodeHtmlEntities(input: string): string {
  return String(input || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;|&#8212;/gi, '—')
    .replace(/&ndash;|&#8211;/gi, '–')
    .replace(/&lsquo;|&#8216;/gi, '‘')
    .replace(/&rsquo;|&#8217;/gi, '’')
    .replace(/&ldquo;|&#8220;/gi, '“')
    .replace(/&rdquo;|&#8221;/gi, '”')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function stripTagsAndDecode(input: string): string {
  return decodeHtmlEntities(String(input || '').replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseStrongsVerseText(rawText: string, testament: Testament): StrongsToken[] {
  const prefix = testament === 'OT' ? 'H' : 'G';
  // Preserve <S>...</S> tags, turn <sup> into spaces, drop all other tags
  const cleaned = decodeHtmlEntities(
    String(rawText || '')
      .replace(/<\/?sup\b[^>]*>/gi, ' ')
      .replace(/<(?!\/?S>)[^>]*>/gi, '')
  );

  const segments = cleaned.split(/(<S>\d+<\/S>)/gi);
  const tokens: StrongsToken[] = [];
  const pendingCodes: string[] = [];

  for (const seg of segments) {
    if (!seg) continue;
    const tagMatch = seg.match(/^<S>(\d+)<\/S>$/i);
    if (tagMatch) {
      const code = `${prefix}${tagMatch[1]}`;
      let attached = false;
      for (let i = tokens.length - 1; i >= 0; i--) {
        const tok = tokens[i];
        if (!tok.isWord && /^\s+$/.test(tok.text)) continue;
        if (tok.isWord) {
          if (!tok.strongs.includes(code)) {
            tok.strongs.push(code);
          }
          attached = true;
          break;
        }
        // Keep searching left past punctuation like quotes/commas
      }
      if (!attached) {
        if (!pendingCodes.includes(code)) {
          pendingCodes.push(code);
        }
      }
      continue;
    }

    const parts = seg.split(/([A-Za-z][A-Za-z'’-]*)/g);
    for (const part of parts) {
      if (!part) continue;
      const isWord = /^[A-Za-z]/.test(part);
      const token: StrongsToken = {
        text: part,
        strongs: [],
        isWord,
      };
      if (isWord && pendingCodes.length > 0) {
        token.strongs.push(...pendingCodes);
        pendingCodes.length = 0;
      }
      tokens.push(token);
    }
  }

  // If trailing pending codes remain with no following word, attach to last word token
  if (pendingCodes.length > 0) {
    for (let i = tokens.length - 1; i >= 0; i--) {
      if (tokens[i].isWord) {
        for (const code of pendingCodes) {
          if (!tokens[i].strongs.includes(code)) {
            tokens[i].strongs.push(code);
          }
        }
        break;
      }
    }
  }

  return tokens;
}

function parseOlOutline(html: string): StrongsOutlineItem[] {
  const items: StrongsOutlineItem[] = [];
  const tokenRegex = /<ol\b[^>]*>|<\/ol>|<li\b[^>]*>|<\/li>/gi;
  let depth = 0;
  let activeLevel: number | null = null;
  let bufferStart = 0;
  let match: RegExpExecArray | null;

  const flushActive = (endIndex: number) => {
    if (activeLevel === null) return;
    const slice = html.slice(bufferStart, endIndex);
    const text = stripTagsAndDecode(slice);
    if (text) {
      items.push({ level: Math.max(0, Math.min(3, activeLevel)), text });
    }
    activeLevel = null;
  };

  while ((match = tokenRegex.exec(html)) !== null) {
    const tag = match[0].toLowerCase();
    if (tag.startsWith('<ol')) {
      flushActive(match.index);
      depth += 1;
    } else if (tag.startsWith('</ol')) {
      flushActive(match.index);
      depth = Math.max(0, depth - 1);
    } else if (tag.startsWith('<li')) {
      flushActive(match.index);
      activeLevel = Math.max(0, depth - 1);
      bufferStart = match.index + match[0].length;
    } else if (tag.startsWith('</li')) {
      flushActive(match.index);
    }
  }
  flushActive(html.length);
  return items;
}

function parseParagraphOutline(defHtml: string): StrongsOutlineItem[] {
  const startMatch = defHtml.match(/Definition:\s*(?:<\/p>)?/i);
  const startIdx = startMatch ? (startMatch.index ?? 0) + startMatch[0].length : 0;
  const rest = defHtml.slice(startIdx);
  const endMatch = rest.match(/<p\b[^>]*class=["']?origin["']?[^>]*\/?>|-\s*Origin:|<p\b[^>]*\/?>\s*-\s*TDNT|<p\b[^>]*\/?>\s*Origin:/i);
  const section = endMatch ? rest.slice(0, endMatch.index ?? rest.length) : rest;

  const items: StrongsOutlineItem[] = [];
  const pMatches = Array.from(section.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi));
  const rawChunks = pMatches.length > 0 ? pMatches.map((m) => m[1]) : section.split(/<p\s*\/>/gi);

  let lastLevel = 0;
  for (const chunk of rawChunks) {
    const text = stripTagsAndDecode(chunk);
    if (!text) continue;
    let level = lastLevel;
    if (/^\d+[a-z]?\./.test(text) && !/^\d+[a-z]?\)\s/.test(text)) {
      // Distinguish nested numbered sub-points after letters slightly cleanly
      if (/^[1-9]\./.test(text) && lastLevel === 0) {
        level = 0;
      } else if (/^\d+\./.test(text) && lastLevel >= 1) {
        // Thayer often uses 1., 2. at top level AND inside a., b. — keep top-level <= 2 clean
        level = /^1\./.test(text) ? Math.min(2, lastLevel + 1) : 0;
      }
    } else if (/^[a-z]\./i.test(text)) {
      level = 1;
    } else if (/^(?:[ivx]+\.|[0-9]+\))/i.test(text)) {
      level = 2;
    }
    items.push({ level, text });
    lastLevel = level;
  }
  return items;
}

export function parseStrongsDefinition(raw: Record<string, unknown>): StrongsEntry {
  const code = String(raw.topic || '').trim().toUpperCase();
  const testament: Testament = code.startsWith('H') ? 'OT' : 'NT';
  const language: 'Hebrew' | 'Greek' = testament === 'OT' ? 'Hebrew' : 'Greek';
  const defHtml = String(raw.definition || '');

  const lexemeMatch = defHtml.match(/<(?:he|el)\b[^>]*>([\s\S]*?)<\/(?:he|el)>/i);
  const lexeme = stripTagsAndDecode(String(raw.lexeme || (lexemeMatch ? lexemeMatch[1] : '')));

  const transMatch = defHtml.match(/Transliteration:\s*<b>([\s\S]*?)<\/b>/i);
  const transliteration = stripTagsAndDecode(
    String(raw.transliteration || (transMatch ? transMatch[1] : ''))
  );

  const pronMatch = defHtml.match(/Phonetic:\s*<b>([\s\S]*?)<\/b>/i);
  const pronunciation = stripTagsAndDecode(
    String(raw.pronunciation || (pronMatch ? pronMatch[1] : ''))
  );

  const shortDefinition = stripTagsAndDecode(String(raw.short_definition || ''))
    .replace(/^\[idiom\]\s*/i, '')
    .trim();

  const posMatch = defHtml.match(/Part\(s\)\s*of\s*speech:\s*([^<\n]+)/i);
  const partOfSpeech = posMatch ? stripTagsAndDecode(posMatch[1]) : '';

  const originMatch = defHtml.match(/Origin:\s*([\s\S]*?)(?=<p\b|$)/i);
  const origin = originMatch ? stripTagsAndDecode(originMatch[1]) : '';

  const strongsMatch = defHtml.match(/Strongs:\s*([\s\S]*?)(?=<p\b|$)/i);
  const strongsSummary = strongsMatch ? stripTagsAndDecode(strongsMatch[1]) : '';

  const relatedSet = new Set<string>();
  const refSource = `${originMatch ? originMatch[1] : ''} ${strongsMatch ? strongsMatch[1] : ''}`;
  for (const m of refSource.matchAll(/\b([HG]\d+)\b/gi)) {
    const refCode = m[1].toUpperCase();
    if (refCode !== code) {
      relatedSet.add(refCode);
    }
  }

  let outline: StrongsOutlineItem[] = [];
  if (/<ol\b/i.test(defHtml) && /<li\b/i.test(defHtml)) {
    const bdbIdx = defHtml.search(/BDB Definition/i);
    const olSlice = bdbIdx >= 0 ? defHtml.slice(bdbIdx) : defHtml;
    const endIdx = olSlice.search(/Origin:|TWOT entry:|Part\(s\)\s*of\s*speech:/i);
    outline = parseOlOutline(endIdx >= 0 ? olSlice.slice(0, endIdx) : olSlice);
  } else {
    outline = parseParagraphOutline(defHtml);
  }

  const rawFallback = outline.length === 0 ? stripTagsAndDecode(defHtml) : undefined;

  return {
    code,
    testament,
    language,
    lexeme,
    transliteration,
    pronunciation,
    shortDefinition,
    partOfSpeech,
    origin,
    relatedCodes: Array.from(relatedSet),
    strongsSummary,
    outline,
    rawFallback,
  };
}

function getBookNumber(bookId: string): number {
  const book = BIBLE_BOOKS.find((b) => b.id === bookId.toUpperCase());
  return book ? book.order : 0;
}

export async function fetchStrongsChapter(
  translation: 'KJV' | 'ASV',
  bookId: string,
  chapter: number
): Promise<StrongsChapterData | null> {
  const cleanBook = bookId.toUpperCase();
  const tr: 'KJV' | 'ASV' = translation === 'ASV' ? 'ASV' : 'KJV';
  const cacheKey = `${tr}:${cleanBook}:${chapter}`;

  const cached = getCachedItem<StrongsChapterData>(CHAPTER_CACHE_KEY, cacheKey);
  if (cached && cached.verses.length > 0) {
    return cached;
  }

  const bookNum = getBookNumber(cleanBook);
  if (bookNum < 1) return null;
  const testament: Testament = bookNum <= 39 ? 'OT' : 'NT';

  // 1. Try app backend proxy first
  try {
    const r = await fetch(
      apiUrl(`/api/bible/strongs/chapter/${tr}/${encodeURIComponent(cleanBook)}/${chapter}`)
    );
    if (r.ok) {
      const data = await r.json();
      if (Array.isArray(data?.verses) && data.verses.length > 0) {
        const result: StrongsChapterData = {
          translation: tr,
          bookId: cleanBook,
          chapter,
          testament: data.testament === 'OT' || data.testament === 'NT' ? data.testament : testament,
          verses: data.verses.map((v: { verse: number; rawText: string }) => ({
            verse: Number(v.verse),
            rawText: String(v.rawText || ''),
            tokens: parseStrongsVerseText(String(v.rawText || ''), testament),
          })),
          fetchedAt: new Date().toISOString(),
        };
        setCachedItem(CHAPTER_CACHE_KEY, cacheKey, result, MAX_CACHED_CHAPTERS);
        return result;
      }
    }
  } catch {
    // Fall through to direct CORS fetch for standalone Android / static builds
  }

  // 2. Direct bolls.life CORS fallback
  try {
    const r = await fetch(`https://bolls.life/get-text/${tr}/${bookNum}/${chapter}/`);
    if (r.ok) {
      const data = await r.json();
      if (Array.isArray(data) && data.length > 0) {
        const result: StrongsChapterData = {
          translation: tr,
          bookId: cleanBook,
          chapter,
          testament,
          verses: data
            .map((v: { verse: number; text: string }) => {
              const rawText = String(v.text || '');
              return {
                verse: Number(v.verse),
                rawText,
                tokens: parseStrongsVerseText(rawText, testament),
              };
            })
            .filter((v) => Number.isInteger(v.verse) && v.verse >= 1 && v.rawText),
          fetchedAt: new Date().toISOString(),
        };
        if (result.verses.length > 0) {
          setCachedItem(CHAPTER_CACHE_KEY, cacheKey, result, MAX_CACHED_CHAPTERS);
          return result;
        }
      }
    }
  } catch {
    // Offline or network failure
  }

  return null;
}

export async function lookupStrongs(query: string): Promise<StrongsEntry[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const isCode = /^[hg]\s*\d+$/i.test(trimmed);
  const normalizedQuery = isCode ? trimmed.replace(/\s+/g, '').toUpperCase() : trimmed;
  const cacheKey = isCode ? normalizedQuery : `WORD:${normalizedQuery.toUpperCase()}`;

  const cached = getCachedItem<StrongsEntry[]>(DEFS_CACHE_KEY, cacheKey);
  if (cached && cached.length > 0) {
    return cached;
  }

  let rawEntries: Record<string, unknown>[] | null = null;

  // 1. Try backend proxy first
  try {
    const r = await fetch(
      apiUrl(`/api/bible/strongs/define/${encodeURIComponent(normalizedQuery)}`)
    );
    if (r.ok) {
      const data = await r.json();
      if (Array.isArray(data?.entries)) {
        rawEntries = data.entries;
      }
    }
  } catch {
    // Fall through to direct bolls.life call
  }

  // 2. Direct bolls.life CORS fallback
  if (rawEntries === null) {
    try {
      const r = await fetch(
        `https://bolls.life/dictionary-definition/BDBT/${encodeURIComponent(normalizedQuery)}/`
      );
      if (r.ok) {
        const data = await r.json();
        if (Array.isArray(data)) {
          rawEntries = data;
        }
      }
    } catch {
      return [];
    }
  }

  if (!rawEntries || rawEntries.length === 0) {
    return [];
  }

  const parsed = rawEntries
    .map((item) => parseStrongsDefinition(item))
    .filter((entry) => entry.code);

  if (isCode) {
    parsed.sort((a, b) => {
      if (a.code === normalizedQuery && b.code !== normalizedQuery) return -1;
      if (b.code === normalizedQuery && a.code !== normalizedQuery) return 1;
      return 0;
    });
  }

  if (parsed.length > 0) {
    setCachedItem(DEFS_CACHE_KEY, cacheKey, parsed, MAX_CACHED_DEFS);
  }
  return parsed;
}
