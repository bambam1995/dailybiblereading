const BOOK_NAMES = {
  GEN: 'Genesis',
  EXO: 'Exodus',
  LEV: 'Leviticus',
  NUM: 'Numbers',
  DEU: 'Deuteronomy',
  JOS: 'Joshua',
  JDG: 'Judges',
  RUT: 'Ruth',
  '1SA': '1 Samuel',
  '2SA': '2 Samuel',
  '1KI': '1 Kings',
  '2KI': '2 Kings',
  '1CH': '1 Chronicles',
  '2CH': '2 Chronicles',
  EZR: 'Ezra',
  NEH: 'Nehemiah',
  EST: 'Esther',
  JOB: 'Job',
  PSA: 'Psalms',
  PRO: 'Proverbs',
  ECC: 'Ecclesiastes',
  SNG: 'Song of Solomon',
  ISA: 'Isaiah',
  JER: 'Jeremiah',
  LAM: 'Lamentations',
  EZK: 'Ezekiel',
  DAN: 'Daniel',
  HOS: 'Hosea',
  JOL: 'Joel',
  AMO: 'Amos',
  OBA: 'Obadiah',
  JON: 'Jonah',
  MIC: 'Micah',
  NAM: 'Nahum',
  HAB: 'Habakkuk',
  ZEP: 'Zephaniah',
  HAG: 'Haggai',
  ZEC: 'Zechariah',
  MAL: 'Malachi',
  MAT: 'Matthew',
  MRK: 'Mark',
  LUK: 'Luke',
  JHN: 'John',
  ACT: 'Acts',
  ROM: 'Romans',
  '1CO': '1 Corinthians',
  '2CO': '2 Corinthians',
  GAL: 'Galatians',
  EPH: 'Ephesians',
  PHP: 'Philippians',
  COL: 'Colossians',
  '1TH': '1 Thessalonians',
  '2TH': '2 Thessalonians',
  '1TI': '1 Timothy',
  '2TI': '2 Timothy',
  TIT: 'Titus',
  PHM: 'Philemon',
  HEB: 'Hebrews',
  JAS: 'James',
  '1PE': '1 Peter',
  '2PE': '2 Peter',
  '1JN': '1 John',
  '2JN': '2 John',
  '3JN': '3 John',
  JUD: 'Jude',
  REV: 'Revelation',
};

const NAME_TO_BOOK_ID = {};
for (const [id, name] of Object.entries(BOOK_NAMES)) {
  NAME_TO_BOOK_ID[name.toLowerCase()] = id;
}
NAME_TO_BOOK_ID.psalm = 'PSA';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
};

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function finalizeSegments(rawSegments) {
  const cleaned = [];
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

function decodeEntitiesOnly(input) {
  return String(input || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&mdash;|&#8212;/g, '—')
    .replace(/&ndash;|&#8211;/g, '–')
    .replace(/&lsquo;|&#8216;/g, '‘')
    .replace(/&rsquo;|&#8217;/g, '’')
    .replace(/&ldquo;|&#8220;/g, '“')
    .replace(/&rdquo;|&#8221;/g, '”')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function parseHtmlVersesWithRedClass(html, verseNumRegex, redClassRegex) {
  const src = String(html || '');
  const verses = [];
  let currentVerse = null;
  let currentSegments = [];
  const spanStack = [];

  const flushVerse = () => {
    if (currentVerse !== null && currentVerse >= 1) {
      const finalized = finalizeSegments(currentSegments);
      if (finalized.text) {
        verses.push({ verse: currentVerse, ...finalized });
      }
    }
    currentSegments = [];
  };

  const pushText = (rawText) => {
    if (currentVerse === null || !rawText) return;
    const decoded = decodeEntitiesOnly(rawText);
    if (!decoded) return;
    const inRed = spanStack.some(Boolean);
    currentSegments.push({ text: decoded, wordsOfJesus: inRed });
  };

  const combinedRegex = new RegExp(
    `${verseNumRegex.source}|<\\/?span\\b[^>]*>|<\\/?p\\b[^>]*>|<br\\s*\\/?>|<[^>]+>`,
    'gi'
  );
  let lastIdx = 0;
  let match;
  while ((match = combinedRegex.exec(src)) !== null) {
    if (match.index > lastIdx) {
      pushText(src.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (match[1] !== undefined) {
      flushVerse();
      currentVerse = Number(match[1]);
    } else if (/^<span\b/i.test(token)) {
      if (!/\/>$/.test(token)) {
        const classMatch = token.match(/\bclass=["']([^"']*)["']/i);
        const isRed = Boolean(classMatch && redClassRegex.test(classMatch[1]));
        spanStack.push(isRed);
      }
    } else if (/^<\/span>/i.test(token)) {
      if (spanStack.length > 0) spanStack.pop();
    } else if (/^<\/?p\b/i.test(token) || /^<br\b/i.test(token)) {
      pushText(' ');
    }
    lastIdx = match.index + token.length;
  }
  if (lastIdx < src.length) {
    pushText(src.slice(lastIdx));
  }
  flushVerse();
  return verses;
}

function parseEsvHtmlVerses(html) {
  return parseHtmlVersesWithRedClass(
    html,
    /<b[^>]*class="[^"]*\b(?:verse-num|chapter-num)\b[^"]*"[^>]*>(?:\d+:)?(\d+)(?:&nbsp;|\s)*<\/b>/,
    /\bwoc\b/i
  );
}

function parseBracketedVerses(rawText) {
  const cleaned = String(rawText || '').replace(/\r/g, '').trim();
  const verses = [];
  const regex = /\[(\d+)\]\s*/g;
  const matches = Array.from(cleaned.matchAll(regex));
  if (matches.length === 0) return verses;
  for (let i = 0; i < matches.length; i++) {
    const verseNum = Number(matches[i][1]);
    const start = (matches[i].index || 0) + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index || cleaned.length : cleaned.length;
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

function parseReferenceString(refStr) {
  const m = String(refStr || '')
    .trim()
    .match(/^([1-3]?\s*[A-Za-z\s]+?)\s+(\d+)(?::(\d+))?/);
  if (!m) return null;
  const bookKey = m[1].trim().toLowerCase().replace(/\s+/g, ' ');
  const bookId = NAME_TO_BOOK_ID[bookKey];
  if (!bookId) return null;
  return {
    bookId,
    bookName: BOOK_NAMES[bookId],
    chapter: Number(m[2]),
    verse: m[3] ? Number(m[3]) : undefined,
  };
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const esvKey = String(env.ESV_API_KEY || '').trim();
    const cache = caches.default;

    // GET /api/bible/status
    if (path === '/api/bible/status') {
      return jsonResponse(
        {
          esvConfigured: Boolean(esvKey),
          proxy: 'selah-esv-proxy',
        },
        200,
        { 'Cache-Control': 'public, max-age=300' }
      );
    }

    // GET /api/bible/search/ESV?q=...&limit=...&page=...
    if (path === '/api/bible/search/ESV') {
      if (!esvKey) {
        return jsonResponse({ error: 'ESV_API_KEY is not configured.' }, 503);
      }
      const query = String(url.searchParams.get('q') || '').trim();
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit')) || 25));
      const page = Math.max(1, Math.min(200, Number(url.searchParams.get('page')) || 1));
      if (!query) {
        return jsonResponse({
          hits: [],
          total: 0,
          page: 1,
          pageSize: limit,
          searchedTranslation: 'ESV',
        });
      }

      const cacheKey = new Request(
        `${url.origin}/api/bible/search/ESV?q=${encodeURIComponent(query)}&limit=${limit}&page=${page}`,
        { method: 'GET' }
      );
      const cached = await cache.match(cacheKey);
      if (cached) return cached;

      const params = new URLSearchParams({
        q: query,
        'page-size': String(limit),
        page: String(page),
      });
      const r = await fetch(`https://api.esv.org/v3/passage/search/?${params.toString()}`, {
        headers: { Authorization: `Token ${esvKey}` },
      });
      if (!r.ok) {
        return jsonResponse({ error: `ESV search returned HTTP ${r.status}` }, 502);
      }
      const data = await r.json();
      const hits = (Array.isArray(data.results) ? data.results : [])
        .map((item) => {
          const parsed = parseReferenceString(item.reference);
          if (!parsed) return null;
          return {
            bookId: parsed.bookId,
            bookName: parsed.bookName,
            chapter: parsed.chapter,
            verse: parsed.verse,
            reference: item.reference,
            text: String(item.content || '').replace(/\s+/g, ' ').trim(),
            translation: 'ESV',
          };
        })
        .filter(Boolean);

      const response = jsonResponse(
        {
          hits,
          total: Number(data.total_results ?? hits.length),
          page,
          pageSize: limit,
          searchedTranslation: 'ESV',
        },
        200,
        { 'Cache-Control': 'public, max-age=600' }
      );
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }

    // GET / HEAD /api/bible/audio/ESV/:bookId/:chapter
    const audioMatch = path.match(/^\/api\/bible\/audio\/ESV\/([A-Za-z0-9]{3})\/(\d+)$/);
    if (audioMatch) {
      const bookId = audioMatch[1].toUpperCase();
      const chapter = Number(audioMatch[2]);
      const bookName = BOOK_NAMES[bookId];
      if (!bookName || !Number.isInteger(chapter) || chapter < 1) {
        return jsonResponse({ error: 'Invalid bookId or chapter' }, 400);
      }
      if (!esvKey) {
        return jsonResponse({ error: 'ESV_API_KEY is not configured.' }, 503);
      }

      // Canonical cache key (no Range header) so every user shares the cached chapter MP3
      const cacheKey = new Request(`${url.origin}/api/bible/audio/ESV/${bookId}/${chapter}`, {
        method: 'GET',
      });
      let fullResp = await cache.match(cacheKey);
      if (!fullResp) {
        const reference = `${bookName} ${chapter}`;
        const upstream = await fetch(
          `https://api.esv.org/v3/passage/audio/?q=${encodeURIComponent(reference)}`,
          { headers: { Authorization: `Token ${esvKey}` } }
        );
        if (!upstream.ok) {
          return jsonResponse({ error: `ESV Audio API returned HTTP ${upstream.status}` }, 502);
        }
        const buf = await upstream.arrayBuffer();
        fullResp = new Response(buf, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=86400',
            'Content-Length': String(buf.byteLength),
            ...CORS_HEADERS,
          },
        });
        ctx.waitUntil(cache.put(cacheKey, fullResp.clone()));
      }

      const fullBuf = await fullResp.arrayBuffer();
      const total = fullBuf.byteLength;

      if (request.method === 'HEAD') {
        return new Response(null, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=86400',
            'Content-Length': String(total),
            ...CORS_HEADERS,
          },
        });
      }

      const range = request.headers.get('range');
      if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        if (m) {
          const start = m[1] ? Number(m[1]) : 0;
          const end = m[2] ? Math.min(total - 1, Number(m[2])) : total - 1;
          if (start <= end && start < total) {
            const slice = fullBuf.slice(start, end + 1);
            return new Response(slice, {
              status: 206,
              headers: {
                'Content-Type': 'audio/mpeg',
                'Accept-Ranges': 'bytes',
                'Cache-Control': 'public, max-age=86400',
                'Content-Range': `bytes ${start}-${end}/${total}`,
                'Content-Length': String(slice.byteLength),
                ...CORS_HEADERS,
              },
            });
          }
        }
      }

      return new Response(fullBuf, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=86400',
          'Content-Length': String(total),
          ...CORS_HEADERS,
        },
      });
    }

    // GET /api/bible/ESV/:bookId/:chapter
    const chapterMatch = path.match(/^\/api\/bible\/ESV\/([A-Za-z0-9]{3})\/(\d+)$/);
    if (chapterMatch) {
      const bookId = chapterMatch[1].toUpperCase();
      const chapter = Number(chapterMatch[2]);
      const bookName = BOOK_NAMES[bookId];
      if (!bookName || !Number.isInteger(chapter) || chapter < 1) {
        return jsonResponse({ error: 'Invalid bookId or chapter' }, 400);
      }
      if (!esvKey) {
        return jsonResponse(
          {
            status: 'needs-key',
            translation: 'ESV',
            reference: `${bookName} ${chapter}`,
            message: 'ESV proxy is not configured yet.',
          },
          200
        );
      }

      const cacheKey = new Request(`${url.origin}/api/bible/ESV/${bookId}/${chapter}`, {
        method: 'GET',
      });
      const cached = await cache.match(cacheKey);
      if (cached) return cached;

      const reference = `${bookName} ${chapter}`;
      const htmlParams = new URLSearchParams({
        q: reference,
        'include-passage-references': 'false',
        'include-verse-numbers': 'true',
        'include-first-verse-numbers': 'true',
        'include-footnotes': 'false',
        'include-headings': 'false',
        'include-short-copyright': 'false',
        'include-audio-link': 'false',
      });

      let verses = [];
      try {
        const hr = await fetch(`https://api.esv.org/v3/passage/html/?${htmlParams.toString()}`, {
          headers: { Authorization: `Token ${esvKey}` },
        });
        if (hr.ok) {
          const hdata = await hr.json();
          const passageHtml = Array.isArray(hdata.passages) ? hdata.passages.join('\n') : '';
          verses = parseEsvHtmlVerses(passageHtml);
        }
      } catch {
        // Fall through to plain text fallback
      }

      if (verses.length === 0) {
        const params = new URLSearchParams({
          q: reference,
          'include-passage-references': 'false',
          'include-verse-numbers': 'true',
          'include-footnotes': 'false',
          'include-headings': 'false',
          'include-short-copyright': 'true',
        });
        const r = await fetch(`https://api.esv.org/v3/passage/text/?${params.toString()}`, {
          headers: { Authorization: `Token ${esvKey}` },
        });
        if (!r.ok) {
          return jsonResponse({ error: `ESV API returned HTTP ${r.status}` }, 502);
        }
        const data = await r.json();
        const passage = Array.isArray(data.passages) ? data.passages.join('\n') : '';
        verses = parseBracketedVerses(passage);
      }

      const response = jsonResponse(
        {
          translation: 'ESV',
          bookId,
          bookName,
          chapter,
          reference,
          verses,
          copyright: 'Scripture quotations are from the ESV® Bible (Crossway).',
        },
        200,
        { 'Cache-Control': 'public, max-age=86400' }
      );
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }

    return jsonResponse({ error: 'Not found' }, 404);
  },
};
