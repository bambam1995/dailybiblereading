import { BIBLE_BOOKS, getBookById, chapterKey } from '../data/bibleBooks';
import { SAMPLE_KJV_PASSAGES } from '../data/samplePassages';
import { getOfflineChapter } from './offlineBibles';
import { apiUrl } from './storage';
import type {
  ApiKeyConfig,
  BibleVerse,
  ChapterContent,
  SearchHit,
  ServerApiStatus,
  TranslationCode,
  TranslationMeta,
  VerseSegment,
} from '../types/bible';

const CACHE_KEY = 'dbr_chapter_cache_v2';
const MAX_CACHE_ENTRIES = 120;

export const TRANSLATIONS: TranslationMeta[] = [
  {
    code: 'KJV',
    name: 'King James Version',
    shortDesc: 'Public domain classic (1769)',
    requiresKey: false,
    providerLabel: 'bible-api.com (built-in) or API.Bible',
    setupHint: 'Works immediately with no API key. Includes offline sample passages.',
  },
  {
    code: 'NET',
    name: 'New English Translation',
    shortDesc: 'Modern scholarly translation',
    requiresKey: false,
    providerLabel: 'labs.bible.org (built-in)',
    setupHint: 'Works immediately through the app proxy with no API key.',
  },
  {
    code: 'ESV',
    name: 'English Standard Version',
    shortDesc: 'Essentially literal modern English',
    requiresKey: true,
    providerLabel: 'Crossway ESV API',
    setupHint: 'Add ESV_API_KEY in .env or enter it in Settings (free key at api.esv.org).',
  },
  {
    code: 'NKJV',
    name: 'New King James Version',
    shortDesc: 'Updated classic wording',
    requiresKey: true,
    providerLabel: 'API.Bible',
    setupHint: 'Add API_BIBLE_KEY and API_BIBLE_NKJV_ID in .env or Settings.',
  },
  {
    code: 'CSB',
    name: 'Christian Standard Bible',
    shortDesc: 'Optimal equivalence translation',
    requiresKey: true,
    providerLabel: 'API.Bible',
    setupHint: 'Add API_BIBLE_KEY and API_BIBLE_CSB_ID in .env or Settings.',
  },
  {
    code: 'NASB',
    name: 'New American Standard Bible (1995)',
    shortDesc: 'Literal word-for-word translation',
    requiresKey: true,
    providerLabel: 'API.Bible',
    setupHint: 'Add API_BIBLE_KEY and API_BIBLE_NASB_ID in .env or Settings.',
  },
  {
    code: 'BSB',
    name: 'Berean Standard Bible (2023)',
    shortDesc: 'Modern literal, smooth readability',
    requiresKey: false,
    providerLabel: 'bible.helloao.org (built-in) or API.Bible',
    setupHint: 'Works immediately with no API key.',
  },
  {
    code: 'WEB',
    name: 'World English Bible',
    shortDesc: 'Modern English update of the 1901 ASV',
    requiresKey: false,
    providerLabel: 'bible.helloao.org (built-in) or API.Bible',
    setupHint: 'Works immediately with no API key.',
  },
  {
    code: 'ASV',
    name: 'American Standard Version (1901)',
    shortDesc: 'Classic literal public-domain text',
    requiresKey: false,
    providerLabel: 'bible.helloao.org (built-in) or API.Bible',
    setupHint: 'Works immediately with no API key.',
  },
];

/**
 * Cloudflare Worker proxy URL for ESV text, search, and Studio Audio.
 * Holds ESV_API_KEY encrypted server-side in Cloudflare (never in Git or the APK).
 */
export const CLOUD_ESV_PROXY_URL = (
  import.meta.env.VITE_ESV_PROXY_URL || 'https://selah-esv-proxy.selah-tracker.workers.dev'
)
  .trim()
  .replace(/\/+$/, '');

let localServerHasEsv = false;
let cloudEsvProxyReady = false;

/**
 * Returns the translations ready to use in this environment:
 * Always includes the 5 zero-key translations (KJV, BSB, WEB, ASV, NET),
 * plus ESV when either the local server or the cloud ESV proxy is configured,
 * and any other server-configured licensed translations.
 */
export function getAvailableTranslations(
  serverStatus?: ServerApiStatus | null
): TranslationMeta[] {
  return TRANSLATIONS.filter((tr) => {
    if (!tr.requiresKey) return true;
    if (tr.code === 'ESV') return Boolean(serverStatus?.esvConfigured);
    if (!serverStatus?.available) return false;
    if (tr.code === 'NKJV') {
      return serverStatus.apiBibleConfigured && serverStatus.nkjvIdConfigured;
    }
    if (tr.code === 'CSB') {
      return serverStatus.apiBibleConfigured && serverStatus.csbIdConfigured;
    }
    if (tr.code === 'NASB') {
      return serverStatus.apiBibleConfigured && serverStatus.nasbIdConfigured;
    }
    return false;
  });
}

interface CachedChapterMap {
  [cacheKey: string]: ChapterContent;
}

function makeCacheKey(translation: TranslationCode, bookId: string, chapter: number): string {
  return `${translation}:${chapterKey(bookId, chapter)}`;
}

function loadCacheMap(): CachedChapterMap {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as CachedChapterMap;
  } catch {
    return {};
  }
}

function saveCacheMap(map: CachedChapterMap): void {
  try {
    const keys = Object.keys(map);
    if (keys.length > MAX_CACHE_ENTRIES) {
      keys
        .sort((a, b) => (map[a]?.fetchedAt || '').localeCompare(map[b]?.fetchedAt || ''))
        .slice(0, keys.length - MAX_CACHE_ENTRIES)
        .forEach((k) => delete map[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
}

export function getCachedChapter(
  translation: TranslationCode,
  bookId: string,
  chapter: number
): ChapterContent | null {
  const map = loadCacheMap();
  const entry = map[makeCacheKey(translation, bookId, chapter)];
  if (!entry || !entry.verses || entry.verses.length === 0) return null;
  return { ...entry, source: 'cache' };
}

function writeCachedChapter(content: ChapterContent): void {
  if (content.verses.length === 0) return;
  if (content.source === 'needs-key' || content.source === 'offline') return;
  const map = loadCacheMap();
  map[makeCacheKey(content.translation, content.bookId, content.chapter)] = {
    ...content,
    fetchedAt: new Date().toISOString(),
  };
  saveCacheMap(map);
}

export function getCacheStats(): { count: number; max: number } {
  const map = loadCacheMap();
  return { count: Object.keys(map).length, max: MAX_CACHE_ENTRIES };
}

export function clearChapterCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // Ignore
  }
}

async function probeCloudEsvProxy(): Promise<boolean> {
  if (!CLOUD_ESV_PROXY_URL) return false;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${CLOUD_ESV_PROXY_URL}/api/bible/status`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const data = await res.json();
    cloudEsvProxyReady = Boolean(data?.esvConfigured);
    return cloudEsvProxyReady;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchServerApiStatus(): Promise<ServerApiStatus> {
  let result: ServerApiStatus = {
    available: false,
    esvConfigured: false,
    apiBibleConfigured: false,
    nkjvIdConfigured: false,
    csbIdConfigured: false,
    nasbIdConfigured: false,
    bsbIdConfigured: false,
    webIdConfigured: false,
    asvIdConfigured: false,
    kjvIdConfigured: false,
  };
  try {
    const res = await fetch(apiUrl('/api/bible/status'), { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('Unavailable');
    const data = await res.json();
    localServerHasEsv = Boolean(data.esvConfigured);
    result = {
      available: true,
      esvConfigured: localServerHasEsv,
      apiBibleConfigured: Boolean(data.apiBibleConfigured),
      nkjvIdConfigured: Boolean(data.nkjvIdConfigured),
      csbIdConfigured: Boolean(data.csbIdConfigured),
      nasbIdConfigured: Boolean(data.nasbIdConfigured),
      bsbIdConfigured: Boolean(data.bsbIdConfigured),
      webIdConfigured: Boolean(data.webIdConfigured),
      asvIdConfigured: Boolean(data.asvIdConfigured),
      kjvIdConfigured: Boolean(data.kjvIdConfigured),
    };
  } catch {
    localServerHasEsv = false;
  }

  if (!localServerHasEsv && CLOUD_ESV_PROXY_URL) {
    const cloudOk = await probeCloudEsvProxy();
    if (cloudOk) {
      result = { ...result, esvConfigured: true };
    }
  }
  return result;
}

function parseBracketedVerses(rawText: string): BibleVerse[] {
  const cleaned = rawText.replace(/\r/g, '').trim();
  const verses: BibleVerse[] = [];
  const regex = /\[(\d+)\]\s*/g;
  const matches = Array.from(cleaned.matchAll(regex));
  if (matches.length === 0) return verses;
  for (let i = 0; i < matches.length; i++) {
    const verseNum = Number(matches[i][1]);
    const start = (matches[i].index ?? 0) + matches[i][0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? cleaned.length) : cleaned.length;
    const text = cleaned
      .slice(start, end)
      .replace(/\s*\(ESV\)\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (verseNum >= 1 && text) {
      verses.push({ verse: verseNum, text });
    }
  }
  return verses;
}

const DEFAULT_API_BIBLE_IDS: Partial<Record<TranslationCode, string>> = {
  KJV: 'de4e12af7f28f599-02',
  NKJV: '63097d2a0a2f7db3-01',
  CSB: 'a556c5305ee15c3f-01',
  NASB: 'b8ee27bcd1cae43a-01',
  BSB: 'bba9f40183526463-01',
  WEB: '32664dc3288a28df-02',
  ASV: '06125adad2d5898a-01',
};

function getApiBibleIdForTranslation(
  translation: TranslationCode,
  apiKeys?: ApiKeyConfig
): string {
  const map: Partial<Record<TranslationCode, string>> = apiKeys
    ? {
        NKJV: apiKeys.apiBibleNkjvId,
        CSB: apiKeys.apiBibleCsbId,
        NASB: apiKeys.apiBibleNasbId,
        BSB: apiKeys.apiBibleBsbId,
        WEB: apiKeys.apiBibleWebId,
        ASV: apiKeys.apiBibleAsvId,
        KJV: apiKeys.apiBibleKjvId,
      }
    : {};
  return (map[translation] || DEFAULT_API_BIBLE_IDS[translation] || '').trim();
}

const HELLOAO_IDS: Partial<Record<TranslationCode, string>> = {
  BSB: 'BSB',
  WEB: 'eng_web',
  ASV: 'eng_asv',
  KJV: 'eng_kjv',
};

const HELLOAO_COPYRIGHT: Partial<Record<TranslationCode, string>> = {
  BSB: 'The Holy Bible, Berean Standard Bible (BSB) — Public Domain',
  WEB: 'World English Bible (WEB) — Public Domain',
  ASV: 'American Standard Version (ASV, 1901) — Public Domain',
  KJV: 'Public Domain (King James Version)',
};

function finalizeSegments(rawSegments: VerseSegment[]): { text: string; segments?: VerseSegment[] } {
  const cleaned: VerseSegment[] = [];
  for (const seg of rawSegments) {
    if (!seg || typeof seg.text !== 'string') continue;
    const text = seg.text.replace(/\s+/g, ' ');
    if (!text) continue;
    const wordsOfJesus = Boolean(seg.wordsOfJesus);
    const prev = cleaned[cleaned.length - 1];
    if (prev && Boolean(prev.wordsOfJesus) === wordsOfJesus) {
      prev.text += text;
    } else {
      cleaned.push(wordsOfJesus ? { text, wordsOfJesus: true } : { text });
    }
  }
  while (cleaned.length > 0) {
    cleaned[0].text = cleaned[0].text.replace(/^\s*¶\s*/, '').replace(/^\s+/, '');
    if (!cleaned[0].text) cleaned.shift();
    else break;
  }
  while (cleaned.length > 0) {
    cleaned[cleaned.length - 1].text = cleaned[cleaned.length - 1].text.replace(/\s+$/, '');
    if (!cleaned[cleaned.length - 1].text) cleaned.pop();
    else break;
  }
  const fullText = cleaned.map((s) => s.text).join('').replace(/\s+/g, ' ').trim();
  const hasRed = cleaned.some((s) => s.wordsOfJesus);
  return hasRed ? { text: fullText, segments: cleaned } : { text: fullText };
}

function parseHelloAoVerses(data: unknown): BibleVerse[] {
  const root = data as { chapter?: { content?: Array<{ type?: string; number?: number; content?: unknown[] }> } };
  const items = Array.isArray(root?.chapter?.content) ? root.chapter!.content! : [];
  const verses: BibleVerse[] = [];
  for (const item of items) {
    if (!item || item.type !== 'verse' || !Number.isInteger(Number(item.number))) continue;
    const parts = Array.isArray(item.content) ? item.content : [];
    const rawSegments: VerseSegment[] = [];
    let prevText = '';
    for (const part of parts) {
      let chunk = '';
      let isJesus = false;
      if (typeof part === 'string') {
        chunk = part;
      } else if (part && typeof part === 'object' && 'text' in part && typeof (part as { text: unknown }).text === 'string') {
        chunk = (part as { text: string }).text;
        isJesus = Boolean((part as { wordsOfJesus?: boolean }).wordsOfJesus);
      } else if (part && typeof part === 'object' && 'lineBreak' in part) {
        chunk = ' ';
      } else {
        continue;
      }
      if (!chunk) continue;
      if (prevText && !/\s$/.test(prevText) && !/^[\s.,;:!?)\]”’—–]/.test(chunk)) {
        chunk = ` ${chunk}`;
      }
      rawSegments.push({ text: chunk, wordsOfJesus: isJesus });
      prevText = chunk;
    }
    const finalized = finalizeSegments(rawSegments);
    if (finalized.text) {
      verses.push({ verse: Number(item.number), ...finalized });
    }
  }
  return verses;
}

const API_BIBLE_KEYED_TRANSLATIONS: TranslationCode[] = [
  'NKJV',
  'CSB',
  'NASB',
];

function buildKeyHeaders(translation: TranslationCode, apiKeys?: ApiKeyConfig): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (!apiKeys) return headers;
  if (translation === 'ESV' && apiKeys.esvApiKey.trim()) {
    headers['x-esv-api-key'] = apiKeys.esvApiKey.trim();
  }
  if (API_BIBLE_KEYED_TRANSLATIONS.includes(translation) || translation === 'KJV') {
    if (apiKeys.apiBibleKey.trim()) {
      headers['x-api-bible-key'] = apiKeys.apiBibleKey.trim();
    }
    const bibleId = getApiBibleIdForTranslation(translation, apiKeys);
    if (bibleId) {
      headers['x-api-bible-id'] = bibleId;
    }
  }
  return headers;
}

async function tryDirectFetch(
  translation: TranslationCode,
  bookId: string,
  bookName: string,
  chapter: number,
  apiKeys?: ApiKeyConfig
): Promise<ChapterContent | null> {
  const reference = `${bookName} ${chapter}`;
  const now = new Date().toISOString();

  // Direct KJV fetch via HelloAO (includes Red Letter wordsOfJesus tags), fallback to bible-api.com
  if (translation === 'KJV') {
    try {
      const hres = await fetch(
        `https://bible.helloao.org/api/eng_kjv/${encodeURIComponent(bookId)}/${chapter}.json`
      );
      if (hres.ok) {
        const hdata = await hres.json();
        const verses = parseHelloAoVerses(hdata);
        if (verses.length > 0) {
          return {
            translation: 'KJV',
            bookId,
            bookName,
            chapter,
            reference,
            verses,
            source: 'api',
            copyright: HELLOAO_COPYRIGHT.KJV,
            fetchedAt: now,
          };
        }
      }
    } catch {
      // Fall through to bible-api.com
    }
    const res = await fetch(`https://bible-api.com/${encodeURIComponent(reference)}?translation=kjv`);
    if (!res.ok) return null;
    const data = await res.json();
    const verses: BibleVerse[] = Array.isArray(data.verses)
      ? data.verses.map((v: { verse: number; text: string }) => ({
          verse: Number(v.verse),
          text: String(v.text || '').replace(/\s+/g, ' ').trim(),
        }))
      : [];
    if (verses.length === 0) return null;
    return {
      translation: 'KJV',
      bookId,
      bookName,
      chapter,
      reference,
      verses,
      source: 'api',
      copyright: 'Public Domain (KJV)',
      fetchedAt: now,
    };
  }

  // Direct zero-key public-domain fetch via HelloAO for BSB, WEB, ASV (CORS: *)
  const helloId = HELLOAO_IDS[translation];
  if (helloId && (translation === 'BSB' || translation === 'WEB' || translation === 'ASV')) {
    const res = await fetch(
      `https://bible.helloao.org/api/${helloId}/${encodeURIComponent(bookId)}/${chapter}.json`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const verses = parseHelloAoVerses(data);
    if (verses.length === 0) return null;
    return {
      translation,
      bookId,
      bookName,
      chapter,
      reference,
      verses,
      source: 'api',
      copyright: HELLOAO_COPYRIGHT[translation],
      fetchedAt: now,
    };
  }

  // Direct NET fetch: prefer CORS-friendly Bolls.life first, fallback to labs.bible.org
  if (translation === 'NET') {
    const bookOrder = getBookById(bookId)?.order ?? 0;
    if (bookOrder >= 1) {
      try {
        const bres = await fetch(`https://bolls.life/get-text/NET/${bookOrder}/${chapter}/`);
        if (bres.ok) {
          const bdata = await bres.json();
          const verses: BibleVerse[] = Array.isArray(bdata)
            ? bdata
                .map((v: { verse: number; text: string }) => ({
                  verse: Number(v.verse),
                  text: String(v.text || '')
                    .replace(/<S>\d+<\/S>/gi, '')
                    .replace(/<[^>]*>/g, '')
                    .replace(/&nbsp;/gi, ' ')
                    .replace(/&amp;/gi, '&')
                    .replace(/&quot;/gi, '"')
                    .replace(/&#39;|&apos;/gi, "'")
                    .replace(/&rsquo;/gi, '’')
                    .replace(/&lsquo;/gi, '‘')
                    .replace(/&rdquo;/gi, '”')
                    .replace(/&ldquo;/gi, '“')
                    .replace(/&mdash;/gi, '—')
                    .replace(/&ndash;/gi, '–')
                    .replace(/\s+/g, ' ')
                    .trim(),
                }))
                .filter((v: BibleVerse) => Number.isInteger(v.verse) && v.verse >= 1 && v.text)
            : [];
          if (verses.length > 0) {
            return {
              translation: 'NET',
              bookId,
              bookName,
              chapter,
              reference,
              verses,
              source: 'api',
              copyright: 'NET Bible® copyright ©1996-2017 by Biblical Studies Press, L.L.C.',
              fetchedAt: now,
            };
          }
        }
      } catch {
        // Fall through to labs.bible.org
      }
    }
    const netBookName = bookId === 'SNG' ? 'Song of Songs' : bookName;
    const res = await fetch(
      `https://labs.bible.org/api/?passage=${encodeURIComponent(`${netBookName} ${chapter}`)}&type=json&formatting=plain`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const verses: BibleVerse[] = Array.isArray(data)
      ? data
          .map((v: { verse: number; text: string }) => ({
            verse: Number(v.verse),
            text: String(v.text || '')
              .replace(/<[^>]*>/g, '')
              .replace(/\s+/g, ' ')
              .trim(),
          }))
          .filter((v: BibleVerse) => Number.isInteger(v.verse) && v.verse >= 1 && v.text)
      : [];
    if (verses.length === 0) return null;
    return {
      translation: 'NET',
      bookId,
      bookName,
      chapter,
      reference,
      verses,
      source: 'api',
      copyright: 'NET Bible® copyright ©1996-2017 by Biblical Studies Press, L.L.C.',
      fetchedAt: now,
    };
  }

  // Direct ESV fetch if user provided a key locally
  if (translation === 'ESV' && apiKeys?.esvApiKey.trim()) {
    const params = new URLSearchParams({
      q: reference,
      'include-passage-references': 'false',
      'include-verse-numbers': 'true',
      'include-footnotes': 'false',
      'include-headings': 'false',
      'include-short-copyright': 'true',
    });
    const res = await fetch(`https://api.esv.org/v3/passage/text/?${params.toString()}`, {
      headers: { Authorization: `Token ${apiKeys.esvApiKey.trim()}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const passage = Array.isArray(data.passages) ? data.passages.join('\n') : '';
    const verses = parseBracketedVerses(passage);
    if (verses.length === 0) return null;
    return {
      translation: 'ESV',
      bookId,
      bookName,
      chapter,
      reference,
      verses,
      source: 'api',
      copyright: 'ESV® (Crossway)',
      fetchedAt: now,
    };
  }

  // Direct API.Bible fetch if user provided key + Bible ID
  const apiBibleKey = apiKeys?.apiBibleKey.trim();
  const bibleId = getApiBibleIdForTranslation(translation, apiKeys);
  if (API_BIBLE_KEYED_TRANSLATIONS.includes(translation) && apiBibleKey && bibleId) {
    const url =
      `https://rest.api.bible/v1/bibles/${encodeURIComponent(bibleId)}/chapters/${bookId}.${chapter}` +
      '?content-type=text&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true';
    const res = await fetch(url, { headers: { 'api-key': apiBibleKey } });
    if (!res.ok) return null;
    const data = await res.json();
    const verses = parseBracketedVerses(String(data?.data?.content || ''));
    if (verses.length === 0) return null;
    return {
      translation,
      bookId,
      bookName,
      chapter,
      reference,
      verses,
      source: 'api',
      copyright: data?.data?.copyright || translation,
      fetchedAt: now,
    };
  }

  return null;
}

export async function fetchChapter(
  translation: TranslationCode,
  bookId: string,
  chapter: number,
  apiKeys?: ApiKeyConfig,
  options?: { forceRefresh?: boolean }
): Promise<ChapterContent> {
  const book = getBookById(bookId);
  const bookName = book?.name ?? bookId;
  const normalizedId = book?.id ?? bookId.toUpperCase();
  const reference = `${bookName} ${chapter}`;
  const now = new Date().toISOString();

  // 1. Instant localStorage or full IndexedDB offline pack hit
  if (!options?.forceRefresh) {
    const cached = getCachedChapter(translation, normalizedId, chapter);
    if (cached) return cached;
    const offlinePack = await getOfflineChapter(translation, normalizedId, chapter);
    if (offlinePack) return offlinePack;
  }

  // 2. Try backend proxy (/api/bible/...)
  try {
    const res = await fetch(
      apiUrl(`/api/bible/${encodeURIComponent(translation)}/${encodeURIComponent(normalizedId)}/${chapter}`),
      { headers: buildKeyHeaders(translation, apiKeys) }
    );
    if (res.ok) {
      const data = await res.json();
      if (data.status === 'needs-key') {
        if (!(translation === 'ESV' && CLOUD_ESV_PROXY_URL)) {
          return {
            translation,
            bookId: normalizedId,
            bookName,
            chapter,
            reference,
            verses: [],
            source: 'needs-key',
            message:
              data.message ||
              `${translation} requires an API key. Configure it in Settings or .env to load live text.`,
            fetchedAt: now,
          };
        }
      } else if (Array.isArray(data.verses) && data.verses.length > 0) {
        const content: ChapterContent = {
          translation,
          bookId: normalizedId,
          bookName,
          chapter,
          reference: data.reference || reference,
          verses: data.verses,
          source: 'api',
          copyright: data.copyright,
          fetchedAt: now,
        };
        writeCachedChapter(content);
        return content;
      }
    }
  } catch {
    // Proxy unavailable — fall through to cloud ESV proxy / direct fetch / bundled samples
  }

  // 2b. Cloud ESV Worker proxy for standalone Android/iOS/Desktop/Web builds
  if (translation === 'ESV' && CLOUD_ESV_PROXY_URL) {
    try {
      const res = await fetch(
        `${CLOUD_ESV_PROXY_URL}/api/bible/ESV/${encodeURIComponent(normalizedId)}/${chapter}`,
        { headers: { Accept: 'application/json' } }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.verses) && data.verses.length > 0) {
          cloudEsvProxyReady = true;
          const content: ChapterContent = {
            translation: 'ESV',
            bookId: normalizedId,
            bookName,
            chapter,
            reference: data.reference || reference,
            verses: data.verses,
            source: 'api',
            copyright: data.copyright,
            fetchedAt: now,
          };
          writeCachedChapter(content);
          return content;
        }
      }
    } catch {
      // Fall through to direct key fetch / needs-key
    }
  }

  // 3. Direct CORS-compatible browser fallback
  try {
    const direct = await tryDirectFetch(translation, normalizedId, bookName, chapter, apiKeys);
    if (direct) {
      writeCachedChapter(direct);
      return direct;
    }
  } catch {
    // Offline or blocked — fall through
  }

  // 4. Safe fallback for keyed translations
  if (translation === 'ESV' || API_BIBLE_KEYED_TRANSLATIONS.includes(translation)) {
    const meta = TRANSLATIONS.find((t) => t.code === translation);
    return {
      translation,
      bookId: normalizedId,
      bookName,
      chapter,
      reference,
      verses: [],
      source: 'needs-key',
      message: meta?.setupHint || `${translation} requires an API key.`,
      fetchedAt: now,
    };
  }

  // 5. Bundled KJV sample fallback
  const bundled = SAMPLE_KJV_PASSAGES[chapterKey(normalizedId, chapter)];
  if (translation === 'KJV' && bundled) {
    return {
      translation: 'KJV',
      bookId: normalizedId,
      bookName,
      chapter,
      reference,
      verses: bundled,
      source: 'bundled',
      copyright: 'Public Domain (KJV · bundled offline sample)',
      fetchedAt: now,
    };
  }

  // 6. Clean offline state
  return {
    translation,
    bookId: normalizedId,
    bookName,
    chapter,
    reference,
    verses: [],
    source: 'offline',
    message:
      translation === 'KJV' && bundled
        ? 'Loaded from offline sample.'
        : `Unable to load ${reference} (${translation}) right now. Check your internet connection or try KJV for bundled offline chapters.`,
    fetchedAt: now,
  };
}

export function getEsvAudioUrl(bookId: string, chapter: number): string {
  const path = `/api/bible/audio/ESV/${encodeURIComponent(bookId.toUpperCase())}/${chapter}`;
  if (localServerHasEsv) {
    return apiUrl(path);
  }
  if (CLOUD_ESV_PROXY_URL && (cloudEsvProxyReady || !localServerHasEsv)) {
    return `${CLOUD_ESV_PROXY_URL}${path}`;
  }
  return apiUrl(path);
}

export interface ScriptureSearchResponse {
  hits: SearchHit[];
  total: number;
  page: number;
  pageSize: number;
  searchedTranslation: TranslationCode;
  message?: string;
}

export async function searchScripture(
  translation: TranslationCode,
  query: string,
  apiKeys?: ApiKeyConfig,
  limit: number = 25,
  page: number = 1
): Promise<ScriptureSearchResponse> {
  const safePage = Math.max(1, Math.min(200, Math.floor(page) || 1));
  const offset = (safePage - 1) * limit;
  const trimmed = query.trim();
  if (!trimmed) {
    return { hits: [], total: 0, page: 1, pageSize: limit, searchedTranslation: translation };
  }
  try {
    const params = new URLSearchParams({
      q: trimmed,
      limit: String(limit),
      page: String(safePage),
    });
    const res = await fetch(
      apiUrl(`/api/bible/search/${encodeURIComponent(translation)}?${params.toString()}`),
      { headers: buildKeyHeaders(translation, apiKeys) }
    );
    if (res.ok) {
      const data = await res.json();
      return {
        hits: Array.isArray(data.hits) ? data.hits : [],
        total: Number(data.total ?? 0),
        page: Number(data.page ?? safePage),
        pageSize: Number(data.pageSize ?? limit),
        searchedTranslation: (data.searchedTranslation as TranslationCode) || translation,
        message: typeof data.message === 'string' ? data.message : undefined,
      };
    }
  } catch {
    // Fall through to cloud ESV proxy / direct API search for standalone Android/web builds
  }

  // Cloud ESV Worker search proxy
  if (translation === 'ESV' && CLOUD_ESV_PROXY_URL) {
    try {
      const params = new URLSearchParams({
        q: trimmed,
        limit: String(limit),
        page: String(safePage),
      });
      const res = await fetch(`${CLOUD_ESV_PROXY_URL}/api/bible/search/ESV?${params.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        return {
          hits: Array.isArray(data.hits) ? data.hits : [],
          total: Number(data.total ?? 0),
          page: Number(data.page ?? safePage),
          pageSize: Number(data.pageSize ?? limit),
          searchedTranslation: 'ESV',
          message: typeof data.message === 'string' ? data.message : undefined,
        };
      }
    } catch {
      // Fall through
    }
  }

  // Direct API.Bible search fallback
  const apiBibleKey = apiKeys?.apiBibleKey.trim();
  const bibleId = getApiBibleIdForTranslation(translation, apiKeys);
  if (apiBibleKey && bibleId) {
    const url =
      `https://rest.api.bible/v1/bibles/${encodeURIComponent(bibleId)}/search` +
      `?query=${encodeURIComponent(trimmed)}&limit=${limit}&offset=${offset}&sort=relevance`;
    const r = await fetch(url, { headers: { 'api-key': apiBibleKey, Accept: 'application/json' } });
    if (r.ok) {
      const data = await r.json();
      const verses = Array.isArray(data?.data?.verses) ? data.data.verses : [];
      const hits: SearchHit[] = verses
        .map((v: { id?: string; bookId?: string; chapterId?: string; reference?: string; text?: string }) => {
          const parts = String(v.id || '').split('.');
          const bookId = String(v.bookId || parts[0] || '').toUpperCase();
          const book = getBookById(bookId);
          const chapter = Number(parts[1] || String(v.chapterId || '').split('.')[1] || 1);
          const verse = Number(parts[2] || 0) || undefined;
          if (!book) return null;
          return {
            bookId: book.id,
            bookName: book.name,
            chapter,
            verse,
            reference: v.reference || `${book.name} ${chapter}${verse ? `:${verse}` : ''}`,
            text: String(v.text || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(),
            translation,
          };
        })
        .filter((x: SearchHit | null): x is SearchHit => x !== null);
      return {
        hits,
        total: Number(data?.data?.total ?? hits.length),
        page: safePage,
        pageSize: limit,
        searchedTranslation: translation,
      };
    }
  }

  // Zero-key full-Bible keyword search fallback via Bolls.life (CORS: *)
  const bollsMap: Partial<Record<TranslationCode, TranslationCode>> = {
    BSB: 'BSB',
    KJV: 'KJV',
    WEB: 'WEB',
    ASV: 'ASV',
    NET: 'NET',
  };
  const bollsTr = bollsMap[translation] || 'BSB';
  const noteMessage = bollsMap[translation]
    ? undefined
    : `Showing matches from ${bollsTr} for keyword search.`;
  const bollsRes = await fetch(
    `https://bolls.life/v2/find/${bollsTr}?search=${encodeURIComponent(trimmed)}&limit=${limit}&page=${safePage}`
  );
  if (bollsRes.ok) {
    const bdata = await bollsRes.json();
    const rawResults = Array.isArray(bdata?.results) ? bdata.results : [];
    const hits: SearchHit[] = rawResults
      .map((item: { book?: number; chapter?: number; verse?: number; text?: string }) => {
        const book = BIBLE_BOOKS[Number(item.book) - 1];
        const chapter = Number(item.chapter);
        const verse = Number(item.verse) || undefined;
        if (!book || !Number.isInteger(chapter)) return null;
        const cleanText = String(item.text || '')
          .replace(/<S>\d+<\/S>/gi, '')
          .replace(/<[^>]*>/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        return {
          bookId: book.id,
          bookName: book.name,
          chapter,
          verse,
          reference: `${book.name} ${chapter}${verse ? `:${verse}` : ''}`,
          text: cleanText,
          translation: bollsTr,
        };
      })
      .filter((x: SearchHit | null): x is SearchHit => x !== null);
    return {
      hits,
      total: Number(bdata?.total ?? hits.length),
      page: safePage,
      pageSize: limit,
      searchedTranslation: bollsTr,
      message: noteMessage,
    };
  }

  throw new Error('Unable to search Scripture right now. Check your internet connection and try again.');
}
