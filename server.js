try {
  require('dotenv').config();
} catch (_) {}
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const cors = require('cors');

// Brookshire Fleet Crash Resilience
process.on('uncaughtException', (err) => {
  console.error('⚠️ [uncaughtException]:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('⚠️ [unhandledRejection]:', reason);
});

const PORT = Number(process.env.PORT) || 4500;
let DATA_DIR = process.env.DBR_DATA_DIR || path.join(__dirname, 'data');
let DB_FILE = path.join(DATA_DIR, 'daily-bible-reading.json');
let BACKUP_FILE = path.join(DATA_DIR, 'daily-bible-reading.backup.json');

function setDataDir(dir) {
  DATA_DIR = dir;
  DB_FILE = path.join(DATA_DIR, 'daily-bible-reading.json');
  BACKUP_FILE = path.join(DATA_DIR, 'daily-bible-reading.backup.json');
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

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

const BOOK_ORDER = Object.keys(BOOK_NAMES);

const NAME_TO_BOOK_ID = {};
for (const [id, name] of Object.entries(BOOK_NAMES)) {
  NAME_TO_BOOK_ID[name.toLowerCase()] = id;
}
NAME_TO_BOOK_ID['psalm'] = 'PSA';
NAME_TO_BOOK_ID['song of songs'] = 'SNG';

const VALID_PROFILE_COLORS = new Set(['emerald', 'sky', 'amber', 'indigo', 'rose']);

function getLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getInitialSeedState() {
  return {
    version: 2,
    updatedAt: new Date(0).toISOString(),
    preferences: {
      theme: 'dark',
      startDate: `${new Date().getFullYear()}-01-01`,
      plan: 'canonical',
      translation: 'KJV',
      compareEnabled: false,
      compareTranslation: 'NET',
      compareLayout: 'split',
      fontFamily: 'serif',
      fontSize: 'md',
      customHighlighters: [],
      catchUp: { mode: 'none' },
      apiKeys: {
        esvApiKey: '',
        apiBibleKey: '',
        apiBibleNkjvId: '',
        apiBibleCsbId: '',
        apiBibleNasbId: '',
        apiBibleBsbId: '',
        apiBibleWebId: '',
        apiBibleAsvId: '',
        apiBibleKjvId: '',
      },
    },
    chapters: {},
    annotations: {},
    prayers: [],
    studyProgress: { completedLessons: {}, notes: {} },
    devotionalProgress: { readKeys: {}, notes: {} },
    lastOpened: { bookId: 'GEN', chapter: 1 },
  };
}

function getInitialMultiProfileDb() {
  const now = new Date().toISOString();
  return {
    schemaVersion: 2,
    profiles: {
      default: {
        id: 'default',
        name: 'My Reading',
        color: 'emerald',
        createdAt: now,
        state: getInitialSeedState(),
      },
    },
  };
}

function normalizeStateForDb(raw) {
  const base = getInitialSeedState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    version: 2,
    preferences: {
      ...base.preferences,
      ...(raw.preferences || {}),
      catchUp: {
        mode: raw.preferences?.catchUp?.mode === 'rebalance' ? 'rebalance' : 'none',
        ...(raw.preferences?.catchUp?.targetEndDate
          ? { targetEndDate: raw.preferences.catchUp.targetEndDate }
          : {}),
      },
      apiKeys: {
        ...base.preferences.apiKeys,
        ...(raw.preferences?.apiKeys || {}),
      },
    },
    chapters: raw.chapters && typeof raw.chapters === 'object' ? raw.chapters : {},
    annotations: raw.annotations && typeof raw.annotations === 'object' ? raw.annotations : {},
    prayers: Array.isArray(raw.prayers) ? raw.prayers : [],
    studyProgress:
      raw.studyProgress && typeof raw.studyProgress === 'object'
        ? {
            completedLessons: raw.studyProgress.completedLessons || {},
            notes: raw.studyProgress.notes || {},
          }
        : base.studyProgress,
    devotionalProgress:
      raw.devotionalProgress && typeof raw.devotionalProgress === 'object'
        ? {
            readKeys: raw.devotionalProgress.readKeys || {},
            notes: raw.devotionalProgress.notes || {},
          }
        : base.devotionalProgress,
    lastOpened:
      raw.lastOpened && typeof raw.lastOpened === 'object' ? raw.lastOpened : base.lastOpened,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
  };
}

function readDb() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const initial = getInitialMultiProfileDb();
      writeDb(initial);
      return initial;
    }
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));

    // Automatic lossless v1 -> v2 migration
    if (!raw.profiles || typeof raw.profiles !== 'object') {
      const now = new Date().toISOString();
      const migrated = {
        schemaVersion: 2,
        profiles: {
          default: {
            id: 'default',
            name: 'My Reading',
            color: 'emerald',
            createdAt: now,
            state: normalizeStateForDb(raw),
          },
        },
      };
      writeDb(migrated);
      console.log('✓ Migrated DB schema v1 -> v2 (multi-profile)');
      return migrated;
    }

    return raw;
  } catch (err) {
    console.error('Failed to read DB file, attempting backup:', err.message);
    try {
      if (fs.existsSync(BACKUP_FILE)) {
        const backup = JSON.parse(fs.readFileSync(BACKUP_FILE, 'utf8'));
        if (backup && backup.profiles) return backup;
      }
    } catch (_) {}
    return getInitialMultiProfileDb();
  }
}

function writeDb(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      fs.copyFileSync(DB_FILE, BACKUP_FILE);
    } catch (_) {}
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

function resolveProfileId(db, requestedId) {
  const clean = String(requestedId || 'default').trim();
  if (clean && db.profiles[clean]) return clean;
  const firstKey = Object.keys(db.profiles)[0];
  return firstKey || 'default';
}

function summarizeProfile(p) {
  const chapters = p.state?.chapters || {};
  let chaptersRead = 0;
  for (const val of Object.values(chapters)) {
    if (val && val.completed) chaptersRead += 1;
  }
  return {
    id: p.id,
    name: p.name,
    color: p.color,
    createdAt: p.createdAt,
    chaptersRead,
    plan: p.state?.preferences?.plan || 'canonical',
  };
}

function getNetworkInfo(port) {
  const hostname = os.hostname().toLowerCase();
  const nets = os.networkInterfaces();
  let tailscaleIp = null;
  let lanIp = null;

  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        if (name.toLowerCase().includes('tailscale') || net.address.startsWith('100.')) {
          tailscaleIp = net.address;
        } else if (!lanIp) {
          lanIp = net.address;
        }
      }
    }
  }

  return {
    hostname,
    port,
    localUrl: `http://localhost:${port}`,
    lanUrl: lanIp ? `http://${lanIp}:${port}` : null,
    tailscaleUrl: tailscaleIp ? `http://${tailscaleIp}:${port}` : null,
    hostUrl: `http://${hostname}:${port}`,
  };
}

function decodeHtmlEntities(input) {
  return String(input || '')
    .replace(/<[^>]*>/g, '')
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
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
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
  const m = String(refStr || '').trim().match(/^([1-3]?\s*[A-Za-z\s]+?)\s+(\d+)(?::(\d+))?/);
  if (!m) return null;
  const bookKey = m[1].trim().toLowerCase().replace(/\s+/g, ' ');
  const bookId = NAME_TO_BOOK_ID[bookKey];
  if (!bookId) return null;
  const chapter = Number(m[2]);
  const verse = m[3] ? Number(m[3]) : undefined;
  return {
    bookId,
    bookName: BOOK_NAMES[bookId],
    chapter,
    verse,
  };
}

const HELLOAO_IDS = {
  BSB: 'BSB',
  WEB: 'eng_web',
  ASV: 'eng_asv',
  KJV: 'eng_kjv',
};

const HELLOAO_COPYRIGHT = {
  BSB: 'The Holy Bible, Berean Standard Bible (BSB) — Public Domain',
  WEB: 'World English Bible (WEB) — Public Domain',
  ASV: 'American Standard Version (ASV, 1901) — Public Domain',
  KJV: 'Public Domain (King James Version)',
};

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
  let spanStack = [];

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

  // Match verse markers first, then HTML tags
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
      // Reset stack only if the verse marker wasn't wrapped inside a still-open span
      // (check ESV b.verse-num woc case: keep current stack untouched)
    } else if (/^<span\b/i.test(token)) {
      const isSelfClosing = /\/>$/.test(token);
      if (!isSelfClosing) {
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

function parseApiBibleHtmlVerses(html) {
  return parseHtmlVersesWithRedClass(
    html,
    /<span[^>]*class="[^"]*\bv\b[^"]*"[^>]*>(\d+)<\/span>/,
    /\bwj\b/i
  );
}

function parseHelloAoVerses(data) {
  const items = Array.isArray(data?.chapter?.content) ? data.chapter.content : [];
  const verses = [];
  for (const item of items) {
    if (!item || item.type !== 'verse' || !Number.isInteger(Number(item.number))) continue;
    const parts = Array.isArray(item.content) ? item.content : [];
    const rawSegments = [];
    let prevText = '';
    for (const part of parts) {
      let chunk = '';
      let isJesus = false;
      if (typeof part === 'string') {
        chunk = part;
      } else if (part && typeof part.text === 'string') {
        chunk = part.text;
        isJesus = Boolean(part.wordsOfJesus);
      } else if (part && part.lineBreak) {
        chunk = ' ';
      } else {
        continue; // Skip { noteId } footnote markers
      }
      if (!chunk) continue;
      if (
        prevText &&
        !/\s$/.test(prevText) &&
        !/^[\s.,;:!?)\]”’—–]/.test(chunk)
      ) {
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

function getApiBibleEnvIds() {
  return {
    NKJV: process.env.API_BIBLE_NKJV_ID,
    CSB: process.env.API_BIBLE_CSB_ID,
    NASB: process.env.API_BIBLE_NASB_ID,
    BSB: process.env.API_BIBLE_BSB_ID,
    WEB: process.env.API_BIBLE_WEB_ID,
    ASV: process.env.API_BIBLE_ASV_ID,
    KJV: process.env.API_BIBLE_KJV_ID,
  };
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'Daily Bible Reading',
    port: PORT,
    time: new Date().toISOString(),
  });
});

app.get('/api/network', (req, res) => {
  res.json(getNetworkInfo(PORT));
});

// --- Profile Management Endpoints ---
app.get('/api/profiles', (req, res) => {
  const db = readDb();
  const list = Object.values(db.profiles).map(summarizeProfile);
  res.json({ profiles: list });
});

app.post('/api/profiles', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 40);
  const rawColor = String(req.body?.color || 'emerald').toLowerCase();
  const color = VALID_PROFILE_COLORS.has(rawColor) ? rawColor : 'emerald';
  if (!name) {
    return res.status(400).json({ error: 'Profile name is required' });
  }
  const db = readDb();
  const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'member';
  let id = slugBase;
  let counter = 2;
  while (db.profiles[id]) {
    id = `${slugBase}-${counter}`;
    counter += 1;
  }
  const profile = {
    id,
    name,
    color,
    createdAt: new Date().toISOString(),
    state: getInitialSeedState(),
  };
  db.profiles[id] = profile;
  writeDb(db);
  res.status(201).json({ profile: summarizeProfile(profile) });
});

app.patch('/api/profiles/:id', (req, res) => {
  const id = String(req.params.id || '').trim();
  const db = readDb();
  const target = db.profiles[id];
  if (!target) {
    return res.status(404).json({ error: 'Profile not found' });
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    target.name = req.body.name.trim().slice(0, 40);
  }
  if (typeof req.body?.color === 'string' && VALID_PROFILE_COLORS.has(req.body.color)) {
    target.color = req.body.color;
  }
  writeDb(db);
  res.json({ profile: summarizeProfile(target) });
});

app.delete('/api/profiles/:id', (req, res) => {
  const id = String(req.params.id || '').trim();
  const db = readDb();
  if (!db.profiles[id]) {
    return res.status(404).json({ error: 'Profile not found' });
  }
  if (Object.keys(db.profiles).length <= 1) {
    return res.status(400).json({ error: 'Cannot delete the last remaining profile' });
  }
  delete db.profiles[id];
  writeDb(db);
  res.json({ status: 'ok' });
});

// --- Per-Profile State Endpoints ---
app.get('/api/state', (req, res) => {
  const db = readDb();
  const profileId = resolveProfileId(db, req.query.profileId);
  res.json(db.profiles[profileId]?.state || getInitialSeedState());
});

app.put('/api/state', (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object' || !payload.preferences) {
    return res.status(400).json({ error: 'Invalid state payload' });
  }
  const db = readDb();
  const profileId = resolveProfileId(db, req.query.profileId);
  const next = normalizeStateForDb({
    ...payload,
    updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : new Date().toISOString(),
  });
  db.profiles[profileId].state = next;
  writeDb(db);
  res.json({ status: 'ok', profileId, updatedAt: next.updatedAt });
});

app.get('/api/export-backup', (req, res) => {
  const db = readDb();
  const profileId = resolveProfileId(db, req.query.profileId);
  const profile = db.profiles[profileId];
  const stamp = getLocalDateString();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="daily-bible-reading_${profileId}_backup_${stamp}.json"`
  );
  res.send(JSON.stringify(profile.state, null, 2));
});

app.post('/api/import-backup', (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object') {
    return res.status(400).json({ error: 'Invalid backup JSON payload' });
  }
  const db = readDb();
  const profileId = resolveProfileId(db, req.query.profileId);
  const merged = normalizeStateForDb({
    ...payload,
    updatedAt: new Date().toISOString(),
  });
  db.profiles[profileId].state = merged;
  writeDb(db);
  res.json({ status: 'ok', profileId, state: merged });
});

app.post('/api/reset', (req, res) => {
  const db = readDb();
  const profileId = resolveProfileId(db, req.query.profileId);
  const fresh = getInitialSeedState();
  fresh.updatedAt = new Date().toISOString();
  db.profiles[profileId].state = fresh;
  writeDb(db);
  res.json({ status: 'ok', profileId, state: fresh });
});

// --- Bible API Status ---
app.get('/api/bible/status', (req, res) => {
  res.json({
    esvConfigured: Boolean(process.env.ESV_API_KEY && process.env.ESV_API_KEY.trim()),
    apiBibleConfigured: Boolean(process.env.API_BIBLE_KEY && process.env.API_BIBLE_KEY.trim()),
    nkjvIdConfigured: Boolean(process.env.API_BIBLE_NKJV_ID && process.env.API_BIBLE_NKJV_ID.trim()),
    csbIdConfigured: Boolean(process.env.API_BIBLE_CSB_ID && process.env.API_BIBLE_CSB_ID.trim()),
    nasbIdConfigured: Boolean(process.env.API_BIBLE_NASB_ID && process.env.API_BIBLE_NASB_ID.trim()),
    bsbIdConfigured: Boolean(process.env.API_BIBLE_BSB_ID && process.env.API_BIBLE_BSB_ID.trim()),
    webIdConfigured: Boolean(process.env.API_BIBLE_WEB_ID && process.env.API_BIBLE_WEB_ID.trim()),
    asvIdConfigured: Boolean(process.env.API_BIBLE_ASV_ID && process.env.API_BIBLE_ASV_ID.trim()),
    kjvIdConfigured: Boolean(process.env.API_BIBLE_KJV_ID && process.env.API_BIBLE_KJV_ID.trim()),
  });
});

// --- ESV Studio Audio Streaming Proxy (with Range support for mobile seeking) ---
app.get('/api/bible/audio/ESV/:bookId/:chapter', async (req, res) => {
  const bookId = String(req.params.bookId || '').toUpperCase();
  const chapter = Number(req.params.chapter);
  const bookName = BOOK_NAMES[bookId];
  if (!bookName || !Number.isInteger(chapter) || chapter < 1) {
    return res.status(400).json({ error: 'Invalid bookId or chapter' });
  }
  const esvKey = String(req.headers['x-esv-api-key'] || process.env.ESV_API_KEY || '').trim();
  if (!esvKey) {
    return res.status(401).json({ error: 'ESV_API_KEY not configured' });
  }
  try {
    const reference = `${bookName} ${chapter}`;
    const url = `https://api.esv.org/v3/passage/audio/?q=${encodeURIComponent(reference)}`;
    const upstream = await fetch(url, {
      headers: { Authorization: `Token ${esvKey}` },
    });
    if (!upstream.ok) {
      return res.status(502).json({ error: `ESV Audio API returned HTTP ${upstream.status}` });
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    const total = buf.length;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(total - 1, Number(m[2])) : total - 1;
        if (start <= end && start < total) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', end - start + 1);
          return res.send(buf.subarray(start, end + 1));
        }
      }
    }

    res.setHeader('Content-Length', total);
    return res.send(buf);
  } catch (err) {
    console.error('ESV audio proxy error:', err.message);
    return res.status(502).json({ error: 'Unable to fetch ESV studio audio' });
  }
});

// --- Full-Bible Keyword Search Proxy ---
app.get('/api/bible/search/:translation', async (req, res) => {
  const requestedTr = String(req.params.translation || 'ESV').toUpperCase();
  const query = String(req.query.q || '').trim();
  const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 25));
  const page = Math.max(1, Math.min(200, Number(req.query.page) || 1));
  const offset = (page - 1) * limit;

  if (!query) {
    return res.json({ hits: [], total: 0, page: 1, pageSize: limit, searchedTranslation: requestedTr });
  }

  let effectiveTr = requestedTr;
  let noteMessage = undefined;

  try {
    // 1. Official ESV search when ESV_API_KEY is configured
    if (effectiveTr === 'ESV') {
      const esvKey = String(req.headers['x-esv-api-key'] || process.env.ESV_API_KEY || '').trim();
      if (!esvKey) {
        return res.status(400).json({ error: 'ESV_API_KEY is not configured.' });
      }
      const params = new URLSearchParams({
        q: query,
        'page-size': String(limit),
        page: String(page),
      });
      const r = await fetch(`https://api.esv.org/v3/passage/search/?${params.toString()}`, {
        headers: { Authorization: `Token ${esvKey}` },
      });
      if (!r.ok) {
        return res.status(502).json({ error: `ESV search returned HTTP ${r.status}` });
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
      return res.json({
        hits,
        total: Number(data.total_results ?? hits.length),
        page,
        pageSize: limit,
        searchedTranslation: 'ESV',
        message: noteMessage,
      });
    }

    // 2. Official API.Bible search when API_BIBLE_KEY + Bible ID are configured
    const envIds = getApiBibleEnvIds();
    const apiBibleKey = String(
      req.headers['x-api-bible-key'] || process.env.API_BIBLE_KEY || ''
    ).trim();
    const bibleId = String(req.headers['x-api-bible-id'] || envIds[effectiveTr] || '').trim();
    if (apiBibleKey && bibleId && effectiveTr !== 'NET') {
      const url =
        `https://rest.api.bible/v1/bibles/${encodeURIComponent(bibleId)}/search` +
        `?query=${encodeURIComponent(query)}&limit=${limit}&offset=${offset}&sort=relevance`;
      const r = await fetch(url, {
        headers: { 'api-key': apiBibleKey, Accept: 'application/json' },
      });
      if (r.ok) {
        const data = await r.json();
        const verses = Array.isArray(data?.data?.verses) ? data.data.verses : [];
        const hits = verses
          .map((v) => {
            const parts = String(v.id || '').split('.');
            const bookId = String(v.bookId || parts[0] || '').toUpperCase();
            const bookName = BOOK_NAMES[bookId];
            const chapter = Number(parts[1] || String(v.chapterId || '').split('.')[1] || 1);
            const verse = Number(parts[2] || 0) || undefined;
            if (!bookName || !Number.isInteger(chapter)) return null;
            return {
              bookId,
              bookName,
              chapter,
              verse,
              reference: v.reference || `${bookName} ${chapter}${verse ? `:${verse}` : ''}`,
              text: decodeHtmlEntities(v.text || ''),
              translation: effectiveTr,
            };
          })
          .filter(Boolean);

        return res.json({
          hits,
          total: Number(data?.data?.total ?? hits.length),
          page,
          pageSize: limit,
          searchedTranslation: effectiveTr,
          message: noteMessage,
        });
      }
    }

    // 3. Zero-key full-Bible keyword search via Bolls.life (BSB, KJV, WEB, ASV, NET)
    const BOLLS_SEARCH_TR = { BSB: 'BSB', KJV: 'KJV', WEB: 'WEB', ASV: 'ASV', NET: 'NET' };
    const bollsTr = BOLLS_SEARCH_TR[effectiveTr] || 'BSB';
    if (!BOLLS_SEARCH_TR[effectiveTr]) {
      noteMessage = `Showing matches from ${bollsTr} for keyword search.`;
    }
    const bollsUrl = `https://bolls.life/v2/find/${bollsTr}?search=${encodeURIComponent(query)}&limit=${limit}&page=${page}`;
    const br = await fetch(bollsUrl, { headers: { 'User-Agent': 'DailyBibleReading/1.0' } });
    if (!br.ok) {
      return res.status(502).json({ error: `Scripture search returned HTTP ${br.status}` });
    }
    const bdata = await br.json();
    const rawResults = Array.isArray(bdata?.results) ? bdata.results : [];
    const hits = rawResults
      .map((item) => {
        const bookIdx = Number(item.book) - 1;
        const bookId = BOOK_ORDER[bookIdx];
        const bookName = bookId ? BOOK_NAMES[bookId] : null;
        const chapter = Number(item.chapter);
        const verse = Number(item.verse) || undefined;
        if (!bookId || !bookName || !Number.isInteger(chapter)) return null;
        const cleanText = decodeHtmlEntities(
          String(item.text || '').replace(/<S>\d+<\/S>/gi, '')
        );
        return {
          bookId,
          bookName,
          chapter,
          verse,
          reference: `${bookName} ${chapter}${verse ? `:${verse}` : ''}`,
          text: cleanText,
          translation: bollsTr,
        };
      })
      .filter(Boolean);

    return res.json({
      hits,
      total: Number(bdata?.total ?? hits.length),
      page,
      pageSize: limit,
      searchedTranslation: bollsTr,
      message: noteMessage,
    });
  } catch (err) {
    console.error(`Search error (${effectiveTr} "${query}"):`, err.message);
    return res.status(502).json({ error: 'Unable to complete scripture search right now' });
  }
});

// --- Strong's Concordance & Lexicon Proxy (zero API key via bolls.life) ---
app.get('/api/bible/strongs/chapter/:translation/:bookId/:chapter', async (req, res) => {
  const rawTr = String(req.params.translation || 'KJV').toUpperCase();
  const tr = rawTr === 'ASV' ? 'ASV' : 'KJV';
  const bookId = String(req.params.bookId || '').toUpperCase();
  const chapter = Number(req.params.chapter);
  const bookName = BOOK_NAMES[bookId];

  if (!bookName || !Number.isInteger(chapter) || chapter < 1) {
    return res.status(400).json({ error: 'Invalid bookId or chapter' });
  }

  const bookIdx = BOOK_ORDER.indexOf(bookId);
  if (bookIdx < 0) {
    return res.status(400).json({ error: 'Unknown bookId' });
  }
  const bookNum = bookIdx + 1;
  const testament = bookNum <= 39 ? 'OT' : 'NT';

  try {
    const r = await fetch(`https://bolls.life/get-text/${tr}/${bookNum}/${chapter}/`);
    if (!r.ok) {
      return res.status(502).json({ error: `Strong's chapter provider returned HTTP ${r.status}` });
    }
    const data = await r.json();
    const verses = Array.isArray(data)
      ? data
          .map((v) => ({
            verse: Number(v.verse),
            rawText: String(v.text || ''),
          }))
          .filter((v) => Number.isInteger(v.verse) && v.verse >= 1 && v.rawText)
      : [];
    return res.json({
      translation: tr,
      bookId,
      bookName,
      chapter,
      testament,
      verses,
    });
  } catch (err) {
    console.error(`Strong's chapter error (${tr} ${bookId} ${chapter}):`, err.message);
    return res.status(502).json({ error: "Unable to load Strong's chapter data right now" });
  }
});

app.get('/api/bible/strongs/define/:query', async (req, res) => {
  const query = String(req.params.query || '').trim().slice(0, 60);
  if (!query) {
    return res.status(400).json({ error: 'Missing Strongs query' });
  }

  try {
    const r = await fetch(
      `https://bolls.life/dictionary-definition/BDBT/${encodeURIComponent(query)}/`
    );
    if (!r.ok) {
      return res.status(502).json({ error: `Strong's lexicon provider returned HTTP ${r.status}` });
    }
    const data = await r.json();
    return res.json({
      query,
      entries: Array.isArray(data) ? data : [],
    });
  } catch (err) {
    console.error(`Strong's define error ("${query}"):`, err.message);
    return res.status(502).json({ error: "Unable to load Strong's definition right now" });
  }
});

// --- Bible Chapter Proxy ---
app.get('/api/bible/:translation/:bookId/:chapter', async (req, res) => {
  const translation = String(req.params.translation || '').toUpperCase();
  const bookId = String(req.params.bookId || '').toUpperCase();
  const chapter = Number(req.params.chapter);
  const bookName = BOOK_NAMES[bookId];

  if (!bookName || !Number.isInteger(chapter) || chapter < 1) {
    return res.status(400).json({ error: 'Invalid bookId or chapter' });
  }

  const reference = `${bookName} ${chapter}`;

  try {
    // --- ESV (Crossway API) ---
    if (translation === 'ESV') {
      const esvKey = String(req.headers['x-esv-api-key'] || process.env.ESV_API_KEY || '').trim();
      if (!esvKey) {
        return res.json({
          status: 'needs-key',
          translation: 'ESV',
          reference,
          message:
            'Add ESV_API_KEY to .env (or paste your key in Settings) to load ESV. Free keys are available at api.esv.org.',
        });
      }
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
      } catch (_) {}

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
          return res.status(502).json({ error: `ESV API returned HTTP ${r.status}` });
        }
        const data = await r.json();
        const passage = Array.isArray(data.passages) ? data.passages.join('\n') : '';
        verses = parseBracketedVerses(passage);
      }
      return res.json({
        translation: 'ESV',
        bookId,
        bookName,
        chapter,
        reference,
        verses,
        copyright: 'Scripture quotations are from the ESV® Bible (Crossway).',
      });
    }

    // --- BSB / WEB / ASV (Zero-Key via HelloAO, optional API.Bible override) ---
    const envIds = getApiBibleEnvIds();
    const zeroKeyHelloAoSet = ['BSB', 'WEB', 'ASV'];
    if (zeroKeyHelloAoSet.includes(translation)) {
      const apiBibleKey = String(
        req.headers['x-api-bible-key'] || process.env.API_BIBLE_KEY || ''
      ).trim();
      const bibleId = String(req.headers['x-api-bible-id'] || envIds[translation] || '').trim();

      // Prefer HelloAO for BSB (has native Red Letters); use API.Bible for WEB/ASV or explicit header overrides
      const explicitBibleId = String(req.headers['x-api-bible-id'] || '').trim();
      if (apiBibleKey && bibleId && (translation !== 'BSB' || explicitBibleId)) {
        try {
          const url =
            `https://rest.api.bible/v1/bibles/${encodeURIComponent(bibleId)}/chapters/${bookId}.${chapter}` +
            '?content-type=html&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true';
          const r = await fetch(url, { headers: { 'api-key': apiBibleKey } });
          if (r.ok) {
            const data = await r.json();
            const verses = parseApiBibleHtmlVerses(String(data?.data?.content || ''));
            if (verses.length > 0) {
              return res.json({
                translation,
                bookId,
                bookName,
                chapter,
                reference,
                verses,
                copyright: data?.data?.copyright || HELLOAO_COPYRIGHT[translation],
              });
            }
          }
        } catch (_) {
          // Fall through cleanly to zero-key HelloAO source
        }
      }

      const helloId = HELLOAO_IDS[translation];
      const r = await fetch(
        `https://bible.helloao.org/api/${helloId}/${encodeURIComponent(bookId)}/${chapter}.json`
      );
      if (!r.ok) {
        return res.status(502).json({ error: `Public-domain API returned HTTP ${r.status}` });
      }
      const data = await r.json();
      const verses = parseHelloAoVerses(data);
      return res.json({
        translation,
        bookId,
        bookName,
        chapter,
        reference,
        verses,
        copyright: HELLOAO_COPYRIGHT[translation],
      });
    }

    // --- NKJV / CSB / NASB (API.Bible key required) ---
    const keyedSet = ['NKJV', 'CSB', 'NASB'];
    if (keyedSet.includes(translation)) {
      const apiBibleKey = String(
        req.headers['x-api-bible-key'] || process.env.API_BIBLE_KEY || ''
      ).trim();
      const bibleId = String(req.headers['x-api-bible-id'] || envIds[translation] || '').trim();

      if (!apiBibleKey || !bibleId) {
        return res.json({
          status: 'needs-key',
          translation,
          reference,
          message: `Add API_BIBLE_KEY and API_BIBLE_${translation}_ID to .env (or enter them in Settings) to load ${translation}.`,
        });
      }

      const url =
        `https://rest.api.bible/v1/bibles/${encodeURIComponent(bibleId)}/chapters/${bookId}.${chapter}` +
        '?content-type=html&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true';
      const r = await fetch(url, { headers: { 'api-key': apiBibleKey } });
      if (!r.ok) {
        return res.status(502).json({ error: `API.Bible returned HTTP ${r.status}` });
      }
      const data = await r.json();
      let verses = parseApiBibleHtmlVerses(String(data?.data?.content || ''));
      if (verses.length === 0) {
        const tr = await fetch(
          `https://rest.api.bible/v1/bibles/${encodeURIComponent(bibleId)}/chapters/${bookId}.${chapter}` +
            '?content-type=text&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true',
          { headers: { 'api-key': apiBibleKey } }
        );
        if (tr.ok) {
          const tdata = await tr.json();
          verses = parseBracketedVerses(String(tdata?.data?.content || ''));
        }
      }
      return res.json({
        translation,
        bookId,
        bookName,
        chapter,
        reference,
        verses,
        copyright: data?.data?.copyright || translation,
      });
    }

    // --- NET (labs.bible.org, no key required) ---
    if (translation === 'NET') {
      const netBookName = bookId === 'SNG' ? 'Song of Songs' : bookName;
      const netPassage = `${netBookName} ${chapter}`;
      const url = `https://labs.bible.org/api/?passage=${encodeURIComponent(netPassage)}&type=json&formatting=plain`;
      const r = await fetch(url);
      if (!r.ok) {
        return res.status(502).json({ error: `NET API returned HTTP ${r.status}` });
      }
      const data = await r.json();
      const verses = Array.isArray(data)
        ? data
            .map((v) => ({
              verse: Number(v.verse),
              text: decodeHtmlEntities(v.text),
            }))
            .filter((v) => Number.isInteger(v.verse) && v.verse >= 1 && v.text)
        : [];
      return res.json({
        translation: 'NET',
        bookId,
        bookName,
        chapter,
        reference,
        verses,
        copyright: 'NET Bible® copyright ©1996-2017 by Biblical Studies Press, L.L.C.',
      });
    }

    // --- KJV (HelloAO Red Letter primary, optional API.Bible override, bible-api.com fallback) ---
    if (translation === 'KJV') {
      const apiBibleKey = String(
        req.headers['x-api-bible-key'] || process.env.API_BIBLE_KEY || ''
      ).trim();
      const kjvId = String(req.headers['x-api-bible-id'] || envIds.KJV || '').trim();

      if (apiBibleKey && kjvId) {
        try {
          const url =
            `https://rest.api.bible/v1/bibles/${encodeURIComponent(kjvId)}/chapters/${bookId}.${chapter}` +
            '?content-type=html&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true';
          const r = await fetch(url, { headers: { 'api-key': apiBibleKey } });
          if (r.ok) {
            const data = await r.json();
            const verses = parseApiBibleHtmlVerses(String(data?.data?.content || ''));
            if (verses.length > 0) {
              return res.json({
                translation: 'KJV',
                bookId,
                bookName,
                chapter,
                reference,
                verses,
                copyright: data?.data?.copyright || 'Public Domain (KJV)',
              });
            }
          }
        } catch (_) {}
      }

      try {
        const hr = await fetch(
          `https://bible.helloao.org/api/eng_kjv/${encodeURIComponent(bookId)}/${chapter}.json`
        );
        if (hr.ok) {
          const hdata = await hr.json();
          const verses = parseHelloAoVerses(hdata);
          if (verses.length > 0) {
            return res.json({
              translation: 'KJV',
              bookId,
              bookName,
              chapter,
              reference,
              verses,
              copyright: HELLOAO_COPYRIGHT.KJV,
            });
          }
        }
      } catch (_) {}

      const r = await fetch(
        `https://bible-api.com/${encodeURIComponent(reference)}?translation=kjv`
      );
      if (!r.ok) {
        return res.status(502).json({ error: `KJV API returned HTTP ${r.status}` });
      }
      const data = await r.json();
      const verses = Array.isArray(data.verses)
        ? data.verses.map((v) => ({
            verse: Number(v.verse),
            text: String(v.text || '').replace(/\s+/g, ' ').trim(),
          }))
        : [];
      return res.json({
        translation: 'KJV',
        bookId,
        bookName,
        chapter,
        reference: data.reference || reference,
        verses,
        copyright: 'Public Domain (King James Version)',
      });
    }

    return res.status(400).json({ error: `Unsupported translation: ${translation}` });
  } catch (err) {
    console.error(`Bible API error (${translation} ${reference}):`, err.message);
    return res.status(502).json({ error: 'Unable to fetch chapter from scripture provider' });
  }
});

// --- Microsoft Edge Free Neural TTS Proxy ---
let edgeTtsLib = null;
try {
  edgeTtsLib = require('msedge-tts');
} catch (err) {
  console.warn('msedge-tts not installed; /api/tts/edge disabled:', err.message);
}

const EDGE_VOICES = [
  { id: 'en-US-AndrewNeural', label: 'Andrew (US)', region: 'US', trait: 'Warm, rich narrator' },
  { id: 'en-US-AvaNeural', label: 'Ava (US)', region: 'US', trait: 'Expressive, clear' },
  { id: 'en-US-BrianNeural', label: 'Brian (US)', region: 'US', trait: 'Smooth storytelling' },
  { id: 'en-US-EmmaNeural', label: 'Emma (US)', region: 'US', trait: 'Friendly, crisp' },
  { id: 'en-US-GuyNeural', label: 'Guy (US)', region: 'US', trait: 'Classic deep narrator' },
  { id: 'en-US-JennyNeural', label: 'Jenny (US)', region: 'US', trait: 'Warm, conversational' },
  { id: 'en-US-ChristopherNeural', label: 'Christopher (US)', region: 'US', trait: 'Authoritative, steady' },
  { id: 'en-US-EricNeural', label: 'Eric (US)', region: 'US', trait: 'Calm, measured' },
  { id: 'en-US-SteffanNeural', label: 'Steffan (US)', region: 'US', trait: 'Mature, steady' },
  { id: 'en-US-AriaNeural', label: 'Aria (US)', region: 'US', trait: 'Crisp, confident' },
  { id: 'en-GB-RyanNeural', label: 'Ryan (UK)', region: 'UK', trait: 'Polished British' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia (UK)', region: 'UK', trait: 'Clear British' },
  { id: 'en-GB-LibbyNeural', label: 'Libby (UK)', region: 'UK', trait: 'Friendly British' },
  { id: 'en-GB-ThomasNeural', label: 'Thomas (UK)', region: 'UK', trait: 'Soft, gentle British' },
  { id: 'en-AU-WilliamNeural', label: 'William (AU)', region: 'AU', trait: 'Relaxed, engaging' },
  { id: 'en-AU-NatashaNeural', label: 'Natasha (AU)', region: 'AU', trait: 'Smooth, expressive' },
];

const EDGE_TTS_CACHE_MAX = 80;
const edgeTtsCache = new Map();
const edgeTtsInFlight = new Map();
let edgeTtsQueue = Promise.resolve();

function enqueueEdgeSynth(fn) {
  const run = edgeTtsQueue.then(fn, fn);
  edgeTtsQueue = run.catch(() => {});
  return run;
}

function sanitizeForEdgeTts(rawText) {
  const t = String(rawText || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\S+@\S+\.\S+/g, ' ')
    .replace(/&amp;/gi, ' and ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;|&gt;/gi, ' ')
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’‚‛`´]/g, "'")
    .replace(/[—–―]/g, ', ')
    .replace(/…/g, '. ')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s.,!?;:'"-]/gu, ' ')
    .replace(/([.,!?;:'"-])\1{2,}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return /[\p{L}\p{N}]/u.test(t) ? t : '';
}

function normalizeEdgeVoice(voice) {
  const raw = String(voice || 'en-US-AndrewNeural').replace('MultilingualNeural', 'Neural');
  return /^[a-z]{2,3}-[A-Z]{2}-[A-Za-z0-9]+Neural$/.test(raw) ? raw : 'en-US-AndrewNeural';
}

async function synthesizeEdgeOnce(cleanText, voice) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = edgeTtsLib;
  const tts = new MsEdgeTTS();
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      try { tts.close(); } catch (_) {}
      reject(new Error('Edge TTS timed out after 30s'));
    }, 30000);
  });

  const synthPromise = (async () => {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(cleanText);
    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    if (buffer.length < 128) {
      throw new Error('Edge TTS returned empty audio');
    }
    return buffer;
  })();

  try {
    return await Promise.race([synthPromise, timeoutPromise]);
  } finally {
    clearTimeout(timer);
    try { tts.close(); } catch (_) {}
  }
}

async function synthesizeEdgeMp3(rawText, rawVoice) {
  if (!edgeTtsLib || !edgeTtsLib.MsEdgeTTS) {
    throw new Error('msedge-tts is not available on this server.');
  }
  const cleanText = sanitizeForEdgeTts(rawText).slice(0, 2500);
  if (!cleanText) {
    throw new Error('No speakable text provided.');
  }
  const voice = normalizeEdgeVoice(rawVoice);
  const key = `${voice}::${cleanText}`;

  const cached = edgeTtsCache.get(key);
  if (cached) {
    edgeTtsCache.delete(key);
    edgeTtsCache.set(key, cached);
    return cached;
  }

  if (edgeTtsInFlight.has(key)) {
    return edgeTtsInFlight.get(key);
  }

  const job = enqueueEdgeSynth(async () => {
    const retryDelays = [450, 1100];
    let lastErr = null;
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        const buffer = await synthesizeEdgeOnce(cleanText, voice);
        if (edgeTtsCache.size >= EDGE_TTS_CACHE_MAX) {
          const oldest = edgeTtsCache.keys().next().value;
          if (oldest) edgeTtsCache.delete(oldest);
        }
        edgeTtsCache.set(key, buffer);
        return buffer;
      } catch (err) {
        lastErr = err;
        if (attempt < retryDelays.length) {
          await new Promise((r) => setTimeout(r, retryDelays[attempt]));
        }
      }
    }
    throw lastErr || new Error('Edge TTS synthesis failed.');
  });

  edgeTtsInFlight.set(key, job);
  try {
    return await job;
  } finally {
    edgeTtsInFlight.delete(key);
  }
}

app.get('/api/tts/voices', (_req, res) => {
  res.json({
    available: Boolean(edgeTtsLib && edgeTtsLib.MsEdgeTTS),
    voices: EDGE_VOICES,
  });
});

app.post('/api/tts/edge', async (req, res) => {
  try {
    const text = String(req.body?.text || '').trim();
    const voice = String(req.body?.voice || 'en-US-AndrewNeural').trim();
    if (!text) {
      return res.status(400).json({ error: 'Missing text to synthesize.' });
    }
    const mp3 = await synthesizeEdgeMp3(text, voice);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', mp3.length);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(mp3);
  } catch (err) {
    console.error('Edge TTS proxy error:', err.message);
    return res.status(502).json({ error: err.message || 'Unable to synthesize Edge TTS audio.' });
  }
});

// Serve static Vite production build (includes public/manifest.json & public/icon.svg)
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

function startServer(options = {}) {
  if (options.dataDir) {
    setDataDir(options.dataDir);
  } else {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const listenPort = options.port !== undefined ? Number(options.port) : PORT;
  const listenHost = options.host || '0.0.0.0';

  return new Promise((resolve, reject) => {
    const server = app.listen(listenPort, listenHost, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : listenPort;
      if (!options.silent) {
        const info = getNetworkInfo(actualPort);
        console.log('');
        console.log('====================================================');
        console.log('   Daily Bible Reading & Tracker is LIVE');
        console.log('====================================================');
        console.log(`   Local Access:          ${info.localUrl}`);
        if (info.lanUrl) {
          console.log(`   LAN:                   ${info.lanUrl}`);
        }
        if (info.tailscaleUrl) {
          console.log(`   Tailscale:             ${info.tailscaleUrl}`);
        }
        console.log('====================================================');
        console.log('');
      }
      resolve({ server, port: actualPort, url: `http://${listenHost === '0.0.0.0' ? 'localhost' : listenHost}:${actualPort}` });
    });
    server.on('error', reject);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
