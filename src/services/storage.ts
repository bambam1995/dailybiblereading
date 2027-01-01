import { ALL_CHAPTER_REFS, BIBLE_BOOKS, chapterKey, getBookById } from '../data/bibleBooks';
import {
  getAnnotationHighlightIds,
  MAX_HIGHLIGHTS_PER_VERSE,
  migrateLegacyHighlighters,
  sanitizeCustomHighlighters,
} from '../data/highlighters';
import type {
  ApiKeyConfig,
  ApostolicStudyProgress,
  AppPreferences,
  AppState,
  CatchUpConfig,
  ChapterProgress,
  CompareLayout,
  DevotionalProgress,
  FontFamily,
  FontSize,
  PrayerItem,
  ProfileColor,
  ProfileSummary,
  ReadingPlanId,
  ReminderConfig,
  TranslationCode,
  VerseAnnotation,
} from '../types/bible';
import { getJan1OfYear, toLocalDateString } from '../utils/dateStats';

export const LEGACY_STORAGE_KEY = 'dbr_app_state_v1';
export const ACTIVE_PROFILE_KEY = 'dbr_active_profile_v1';
export const PROFILES_LIST_KEY = 'dbr_profiles_v1';
export const SYNC_SERVER_KEY = 'dbr_sync_server_url_v1';
export const STATE_VERSION = 2;

export function profileStorageKey(profileId: string): string {
  return `dbr_app_state_v1:${profileId}`;
}

export const DEFAULT_PROFILES: ProfileSummary[] = [
  { id: 'default', name: 'My Reading', color: 'emerald', createdAt: new Date(0).toISOString() },
];

export function getSyncServerUrl(): string {
  try {
    return (localStorage.getItem(SYNC_SERVER_KEY) || '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setSyncServerUrl(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem(SYNC_SERVER_KEY, clean);
    else localStorage.removeItem(SYNC_SERVER_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function apiUrl(apiPath: string): string {
  const base = getSyncServerUrl();
  if (base) return `${base}${apiPath}`;
  return apiPath;
}

function loadLocalProfiles(): ProfileSummary[] {
  try {
    const raw = localStorage.getItem(PROFILES_LIST_KEY);
    if (!raw) return DEFAULT_PROFILES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // Ignore
  }
  return DEFAULT_PROFILES;
}

function saveLocalProfiles(list: ProfileSummary[]): void {
  try {
    localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

const VALID_TRANSLATIONS: TranslationCode[] = [
  'KJV',
  'NKJV',
  'ESV',
  'CSB',
  'NASB',
  'BSB',
  'WEB',
  'ASV',
  'NET',
];
const VALID_PLANS: ReadingPlanId[] = [
  'canonical',
  'blended',
  'mcheyne',
  'chronological',
  'characters',
  'nt90',
  'psalms_proverbs',
  'custom',
];
const VALID_FONT_FAMILIES: FontFamily[] = ['serif', 'sans'];
const VALID_FONT_SIZES: FontSize[] = ['sm', 'md', 'lg', 'xl'];
const VALID_COMPARE_LAYOUTS: CompareLayout[] = ['split', 'interleaved'];

export function getActiveProfileId(): string {
  try {
    const id = localStorage.getItem(ACTIVE_PROFILE_KEY);
    if (id && id.trim()) return id.trim();
  } catch {
    // Ignore storage errors
  }
  return 'default';
}

export function setActiveProfileId(profileId: string): void {
  try {
    localStorage.setItem(ACTIVE_PROFILE_KEY, profileId);
  } catch {
    // Ignore storage errors
  }
}

export function createDefaultApiKeys(): ApiKeyConfig {
  return {
    esvApiKey: '',
    apiBibleKey: '',
    apiBibleNkjvId: '',
    apiBibleCsbId: '',
    apiBibleNasbId: '',
    apiBibleBsbId: '',
    apiBibleWebId: '',
    apiBibleAsvId: '',
    apiBibleKjvId: '',
  };
}

export function createDefaultPreferences(): AppPreferences {
  return {
    theme: 'dark',
    startDate: getJan1OfYear(),
    plan: 'canonical',
    translation: 'KJV',
    compareEnabled: false,
    compareTranslation: 'NET',
    compareLayout: 'split',
    fontFamily: 'serif',
    fontSize: 'md',
    strongsEnabled: false,
    redLettersEnabled: true,
    customHighlighters: [],
    reminders: {
      enabled: false,
      time: '07:30',
      eveningNudge: false,
      eveningTime: '20:30',
    },
    catchUp: { mode: 'none' },
    apiKeys: createDefaultApiKeys(),
  };
}

export function createInitialState(): AppState {
  return {
    version: STATE_VERSION,
    updatedAt: new Date(0).toISOString(),
    preferences: createDefaultPreferences(),
    chapters: {},
    annotations: {},
    prayers: [],
    studyProgress: { completedLessons: {}, notes: {} },
    devotionalProgress: { readKeys: {}, notes: {} },
    lastOpened: { bookId: 'GEN', chapter: 1 },
  };
}

export function normalizeAppState(raw: unknown): AppState {
  const defaults = createInitialState();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<AppState>;
  const rawPrefs = (obj.preferences ?? {}) as Partial<AppPreferences>;
  const rawKeys = (rawPrefs.apiKeys ?? {}) as Partial<ApiKeyConfig>;
  const rawCatchUp = (rawPrefs.catchUp ?? {}) as Partial<CatchUpConfig>;

  const theme = rawPrefs.theme === 'light' ? 'light' : 'dark';
  const startDate =
    typeof rawPrefs.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawPrefs.startDate)
      ? rawPrefs.startDate
      : defaults.preferences.startDate;
  const plan = VALID_PLANS.includes(rawPrefs.plan as ReadingPlanId)
    ? (rawPrefs.plan as ReadingPlanId)
    : defaults.preferences.plan;
  const translation = VALID_TRANSLATIONS.includes(rawPrefs.translation as TranslationCode)
    ? (rawPrefs.translation as TranslationCode)
    : defaults.preferences.translation;
  const compareTranslation = VALID_TRANSLATIONS.includes(
    rawPrefs.compareTranslation as TranslationCode
  )
    ? (rawPrefs.compareTranslation as TranslationCode)
    : defaults.preferences.compareTranslation;
  const compareLayout = VALID_COMPARE_LAYOUTS.includes(rawPrefs.compareLayout as CompareLayout)
    ? (rawPrefs.compareLayout as CompareLayout)
    : defaults.preferences.compareLayout;
  const fontFamily = VALID_FONT_FAMILIES.includes(rawPrefs.fontFamily as FontFamily)
    ? (rawPrefs.fontFamily as FontFamily)
    : defaults.preferences.fontFamily;
  const fontSize = VALID_FONT_SIZES.includes(rawPrefs.fontSize as FontSize)
    ? (rawPrefs.fontSize as FontSize)
    : defaults.preferences.fontSize;

  const catchUp: CatchUpConfig = {
    mode: rawCatchUp.mode === 'rebalance' ? 'rebalance' : 'none',
    targetEndDate:
      typeof rawCatchUp.targetEndDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(rawCatchUp.targetEndDate)
        ? rawCatchUp.targetEndDate
        : undefined,
  };

  const chapters: Record<string, ChapterProgress> = {};
  if (obj.chapters && typeof obj.chapters === 'object') {
    for (const [key, val] of Object.entries(obj.chapters)) {
      if (!val || typeof val !== 'object') continue;
      const entry = val as Partial<ChapterProgress>;
      const completed = Boolean(entry.completed);
      const dateRead =
        typeof entry.dateRead === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.dateRead)
          ? entry.dateRead
          : undefined;
      const note = typeof entry.note === 'string' ? entry.note : undefined;
      if (completed || dateRead || (note && note.trim().length > 0)) {
        chapters[key] = { completed, dateRead, note };
      }
    }
  }

  const annotations: Record<string, VerseAnnotation> = {};
  if (obj.annotations && typeof obj.annotations === 'object') {
    for (const [key, val] of Object.entries(obj.annotations)) {
      if (!val || typeof val !== 'object') continue;
      const entry = val as Partial<VerseAnnotation>;
      const highlights = getAnnotationHighlightIds(entry as VerseAnnotation).slice(
        0,
        MAX_HIGHLIGHTS_PER_VERSE
      );
      const bookmarked = Boolean(entry.bookmarked);
      const note =
        typeof entry.note === 'string' && entry.note.trim().length > 0
          ? entry.note.trim().slice(0, 1500)
          : undefined;
      const textSnapshot =
        typeof entry.textSnapshot === 'string' && entry.textSnapshot.trim().length > 0
          ? entry.textSnapshot.trim().slice(0, 600)
          : undefined;
      if (highlights.length > 0 || bookmarked || note) {
        annotations[key] = {
          ...(highlights.length > 0 ? { highlight: highlights[0], highlights } : {}),
          bookmarked,
          ...(note ? { note } : {}),
          ...(textSnapshot ? { textSnapshot } : {}),
          updatedAt:
            typeof entry.updatedAt === 'string' ? entry.updatedAt : new Date().toISOString(),
        };
      }
    }
  }

  const prayers: PrayerItem[] = [];
  if (Array.isArray(obj.prayers)) {
    for (const item of obj.prayers) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Partial<PrayerItem>;
      if (!p.id || !p.title || typeof p.title !== 'string') continue;
      const refBook = p.reference?.bookId ? getBookById(p.reference.bookId) : undefined;
      prayers.push({
        id: String(p.id),
        title: p.title,
        body: typeof p.body === 'string' ? p.body : '',
        reference:
          refBook && typeof p.reference?.chapter === 'number' && p.reference.chapter >= 1
            ? {
                bookId: refBook.id,
                chapter: p.reference.chapter,
                verse:
                  typeof p.reference.verse === 'number' && p.reference.verse >= 1
                    ? p.reference.verse
                    : undefined,
              }
            : undefined,
        status: p.status === 'answered' ? 'answered' : 'active',
        createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
        answeredAt: typeof p.answeredAt === 'string' ? p.answeredAt : undefined,
      });
    }
  }

  const lastBook = obj.lastOpened?.bookId ? getBookById(obj.lastOpened.bookId) : undefined;
  const lastChapter =
    lastBook &&
    typeof obj.lastOpened?.chapter === 'number' &&
    obj.lastOpened.chapter >= 1 &&
    obj.lastOpened.chapter <= lastBook.chapters
      ? obj.lastOpened.chapter
      : 1;

  const rawReminders = (rawPrefs.reminders ?? {}) as Partial<ReminderConfig>;
  const timeRe = /^\d{2}:\d{2}$/;
  const reminders: ReminderConfig = {
    enabled: Boolean(rawReminders.enabled),
    time: typeof rawReminders.time === 'string' && timeRe.test(rawReminders.time) ? rawReminders.time : '07:30',
    eveningNudge: Boolean(rawReminders.eveningNudge),
    eveningTime:
      typeof rawReminders.eveningTime === 'string' && timeRe.test(rawReminders.eveningTime)
        ? rawReminders.eveningTime
        : '20:30',
  };

  const sanitizeStringMap = (rawMap: unknown, maxEntries: number): Record<string, string> => {
    if (!rawMap || typeof rawMap !== 'object') return {};
    const out: Record<string, string> = {};
    let count = 0;
    for (const [k, v] of Object.entries(rawMap as Record<string, unknown>)) {
      if (typeof v !== 'string') continue;
      const trimmedKey = k.trim();
      if (!trimmedKey || trimmedKey.length > 100) continue;
      out[trimmedKey] = v.slice(0, 2000);
      count += 1;
      if (count >= maxEntries) break;
    }
    return out;
  };

  const rawStudy = (obj.studyProgress ?? {}) as Partial<ApostolicStudyProgress>;
  const studyProgress: ApostolicStudyProgress = {
    completedLessons: sanitizeStringMap(rawStudy.completedLessons, 200),
    notes: sanitizeStringMap(rawStudy.notes, 200),
  };

  const rawDevotional = (obj.devotionalProgress ?? {}) as Partial<DevotionalProgress>;
  const devotionalProgress: DevotionalProgress = {
    readKeys: sanitizeStringMap(rawDevotional.readKeys, 2000),
    notes: sanitizeStringMap(rawDevotional.notes, 2000),
  };

  return {
    version: STATE_VERSION,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : defaults.updatedAt,
    preferences: {
      theme,
      startDate,
      plan,
      translation,
      compareEnabled: Boolean(rawPrefs.compareEnabled),
      compareTranslation,
      compareLayout,
      fontFamily,
      fontSize,
      strongsEnabled: Boolean(rawPrefs.strongsEnabled),
      redLettersEnabled: rawPrefs.redLettersEnabled !== false,
      customHighlighters: migrateLegacyHighlighters(
        sanitizeCustomHighlighters(rawPrefs.customHighlighters),
        annotations
      ),
      reminders,
      catchUp,
      apiKeys: {
        esvApiKey: typeof rawKeys.esvApiKey === 'string' ? rawKeys.esvApiKey : '',
        apiBibleKey: typeof rawKeys.apiBibleKey === 'string' ? rawKeys.apiBibleKey : '',
        apiBibleNkjvId: typeof rawKeys.apiBibleNkjvId === 'string' ? rawKeys.apiBibleNkjvId : '',
        apiBibleCsbId: typeof rawKeys.apiBibleCsbId === 'string' ? rawKeys.apiBibleCsbId : '',
        apiBibleNasbId: typeof rawKeys.apiBibleNasbId === 'string' ? rawKeys.apiBibleNasbId : '',
        apiBibleBsbId: typeof rawKeys.apiBibleBsbId === 'string' ? rawKeys.apiBibleBsbId : '',
        apiBibleWebId: typeof rawKeys.apiBibleWebId === 'string' ? rawKeys.apiBibleWebId : '',
        apiBibleAsvId: typeof rawKeys.apiBibleAsvId === 'string' ? rawKeys.apiBibleAsvId : '',
        apiBibleKjvId: typeof rawKeys.apiBibleKjvId === 'string' ? rawKeys.apiBibleKjvId : '',
      },
    },
    chapters,
    annotations,
    prayers,
    studyProgress,
    devotionalProgress,
    lastOpened: {
      bookId: lastBook?.id ?? 'GEN',
      chapter: lastChapter,
    },
  };
}

export function loadLocalState(profileId: string = 'default'): AppState {
  try {
    const key = profileStorageKey(profileId);
    let raw = localStorage.getItem(key);
    // One-time seamless migration of legacy single-user state into primary profile ('default')
    if (!raw && profileId === 'default') {
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        raw = legacy;
        localStorage.setItem(key, legacy);
      }
    }
    const base = raw ? normalizeAppState(JSON.parse(raw)) : createInitialState();

    // Seamlessly migrate standalone Apostolic study & devotional localStorage keys into AppState
    let studyProgress = base.studyProgress ?? { completedLessons: {}, notes: {} };
    if (
      Object.keys(studyProgress.completedLessons).length === 0 &&
      Object.keys(studyProgress.notes).length === 0
    ) {
      try {
        const rawStudies = localStorage.getItem(`dbr_apostolic_studies_v1:${profileId || 'default'}`);
        if (rawStudies) {
          const parsed = JSON.parse(rawStudies) as Partial<ApostolicStudyProgress>;
          if (parsed && typeof parsed === 'object') {
            studyProgress = {
              completedLessons: parsed.completedLessons && typeof parsed.completedLessons === 'object' ? parsed.completedLessons : {},
              notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
            };
          }
        }
      } catch {
        // Ignore
      }
    }

    let devotionalProgress = base.devotionalProgress ?? { readKeys: {}, notes: {} };
    if (
      Object.keys(devotionalProgress.readKeys).length === 0 &&
      Object.keys(devotionalProgress.notes).length === 0
    ) {
      try {
        const rawDev = localStorage.getItem(`dbr_devotional_log_v1:${profileId || 'default'}`);
        if (rawDev) {
          const parsed = JSON.parse(rawDev) as Partial<DevotionalProgress>;
          if (parsed && typeof parsed === 'object') {
            devotionalProgress = {
              readKeys: parsed.readKeys && typeof parsed.readKeys === 'object' ? parsed.readKeys : {},
              notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
            };
          }
        }
      } catch {
        // Ignore
      }
    }

    return {
      ...base,
      studyProgress,
      devotionalProgress,
    };
  } catch {
    return createInitialState();
  }
}

export function saveLocalState(state: AppState, profileId: string = 'default'): void {
  try {
    localStorage.setItem(profileStorageKey(profileId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Multi-profile server sync helpers with local offline fallback for standalone Android/web use.
 */
export async function fetchProfiles(): Promise<ProfileSummary[]> {
  try {
    const res = await fetch(apiUrl('/api/profiles'), { headers: { Accept: 'application/json' } });
    if (!res.ok) return loadLocalProfiles();
    const data = await res.json();
    if (Array.isArray(data.profiles) && data.profiles.length > 0) {
      saveLocalProfiles(data.profiles as ProfileSummary[]);
      return data.profiles as ProfileSummary[];
    }
    return loadLocalProfiles();
  } catch {
    return loadLocalProfiles();
  }
}

export async function createProfile(
  name: string,
  color: ProfileColor
): Promise<ProfileSummary | null> {
  try {
    const res = await fetch(apiUrl('/api/profiles'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, color }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.profile) return data.profile as ProfileSummary;
    }
  } catch {
    // Fall through to local offline profile creation
  }
  const existing = loadLocalProfiles();
  const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'member';
  let id = slugBase;
  let counter = 2;
  while (existing.some((p) => p.id === id)) {
    id = `${slugBase}-${counter}`;
    counter += 1;
  }
  const profile: ProfileSummary = {
    id,
    name,
    color,
    createdAt: new Date().toISOString(),
    chaptersRead: 0,
  };
  saveLocalProfiles([...existing, profile]);
  return profile;
}

export async function updateProfile(
  id: string,
  updates: { name?: string; color?: ProfileColor }
): Promise<ProfileSummary | null> {
  try {
    const res = await fetch(apiUrl(`/api/profiles/${encodeURIComponent(id)}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.profile) return data.profile as ProfileSummary;
    }
  } catch {
    // Local fallback
  }
  const existing = loadLocalProfiles();
  const updated = existing.map((p) => (p.id === id ? { ...p, ...updates } : p));
  saveLocalProfiles(updated);
  return updated.find((p) => p.id === id) ?? null;
}

export async function deleteProfile(id: string): Promise<boolean> {
  try {
    const res = await fetch(apiUrl(`/api/profiles/${encodeURIComponent(id)}`), {
      method: 'DELETE',
    });
    if (res.ok) return true;
  } catch {
    // Local fallback
  }
  const existing = loadLocalProfiles();
  if (existing.length <= 1) return false;
  saveLocalProfiles(existing.filter((p) => p.id !== id));
  try {
    localStorage.removeItem(profileStorageKey(id));
  } catch {
    // Ignore
  }
  return true;
}

export async function fetchServerState(profileId: string = 'default'): Promise<AppState | null> {
  try {
    const res = await fetch(apiUrl(`/api/state?profileId=${encodeURIComponent(profileId)}`), {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return normalizeAppState(data);
  } catch {
    return null;
  }
}

let pendingSync: { timer: number; state: AppState; profileId: string } | null = null;

export function cancelAndFlushPendingSync(): void {
  if (!pendingSync) return;
  const { timer, state, profileId } = pendingSync;
  window.clearTimeout(timer);
  pendingSync = null;
  fetch(apiUrl(`/api/state?profileId=${encodeURIComponent(profileId)}`), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state),
  }).catch(() => {});
}

export function scheduleServerSync(state: AppState, profileId: string = 'default'): void {
  if (pendingSync) {
    if (pendingSync.profileId !== profileId) {
      cancelAndFlushPendingSync();
    } else {
      window.clearTimeout(pendingSync.timer);
    }
  }
  const timer = window.setTimeout(() => {
    const target = pendingSync;
    pendingSync = null;
    if (!target) return;
    fetch(apiUrl(`/api/state?profileId=${encodeURIComponent(target.profileId)}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(target.state),
    }).catch(() => {
      // Offline or standalone mode
    });
  }, 400);
  pendingSync = { timer, state, profileId };
}

export async function pushServerStateNow(
  state: AppState,
  profileId: string = 'default'
): Promise<boolean> {
  try {
    const res = await fetch(apiUrl(`/api/state?profileId=${encodeURIComponent(profileId)}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportStateToJson(state: AppState, profileName?: string): void {
  const stamp = toLocalDateString();
  const slug = profileName ? `_${profileName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : '';
  triggerFileDownload(
    JSON.stringify(state, null, 2),
    `daily-bible-reading${slug}_backup_${stamp}.json`,
    'application/json'
  );
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportProgressToCsv(state: AppState, profileName?: string): void {
  const stamp = toLocalDateString();
  const slug = profileName ? `_${profileName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : '';
  const rows: string[] = ['BookId,Book,Testament,Chapter,Completed,DateRead,Note'];
  for (const ref of ALL_CHAPTER_REFS) {
    const entry = state.chapters[ref.key];
    rows.push(
      [
        ref.bookId,
        escapeCsvCell(ref.bookName),
        ref.testament,
        String(ref.chapter),
        entry?.completed ? 'true' : 'false',
        entry?.dateRead ?? '',
        escapeCsvCell(entry?.note ?? ''),
      ].join(',')
    );
  }
  triggerFileDownload(
    rows.join('\r\n'),
    `daily-bible-reading${slug}_progress_${stamp}.csv`,
    'text/csv;charset=utf-8'
  );
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

export function parseImportedBackup(
  fileText: string,
  fileName: string,
  currentState: AppState
): { state: AppState; summary: string } {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.csv') || (!fileText.trim().startsWith('{') && fileText.includes(','))) {
    const lines = fileText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      throw new Error('CSV file appears empty or missing data rows.');
    }
    const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
    const bookIdIdx = headers.indexOf('bookid');
    const bookIdx = headers.indexOf('book');
    const chIdx = headers.indexOf('chapter');
    const doneIdx = headers.indexOf('completed');
    const dateIdx = headers.indexOf('dateread');
    const noteIdx = headers.indexOf('note');

    if ((bookIdIdx < 0 && bookIdx < 0) || chIdx < 0 || doneIdx < 0) {
      throw new Error('CSV must include BookId (or Book), Chapter, and Completed columns.');
    }

    const mergedChapters: Record<string, ChapterProgress> = { ...currentState.chapters };
    let importedCount = 0;
    for (let i = 1; i < lines.length; i++) {
      const cells = parseCsvLine(lines[i]);
      const rawId = bookIdIdx >= 0 ? cells[bookIdIdx]?.trim().toUpperCase() : '';
      const rawName = bookIdx >= 0 ? cells[bookIdx]?.trim().toLowerCase() : '';
      const book =
        (rawId && getBookById(rawId)) ||
        BIBLE_BOOKS.find((b) => b.name.toLowerCase() === rawName);
      if (!book) continue;
      const chapter = Number(cells[chIdx]);
      if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) continue;
      const completed = /^(true|1|yes|x|done)$/i.test((cells[doneIdx] ?? '').trim());
      const dateRaw = dateIdx >= 0 ? (cells[dateIdx] ?? '').trim() : '';
      const dateRead = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : undefined;
      const note = noteIdx >= 0 ? (cells[noteIdx] ?? '').trim() : undefined;
      const key = chapterKey(book.id, chapter);
      if (completed || dateRead || note) {
        mergedChapters[key] = { completed, dateRead, note: note || undefined };
        if (completed) importedCount += 1;
      } else {
        delete mergedChapters[key];
      }
    }

    return {
      state: {
        ...currentState,
        chapters: mergedChapters,
        updatedAt: new Date().toISOString(),
      },
      summary: `Imported CSV with ${importedCount} completed chapter${importedCount === 1 ? '' : 's'}.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fileText);
  } catch {
    throw new Error('Invalid JSON file. Please choose a valid backup JSON or CSV file.');
  }
  const normalized = normalizeAppState(parsed);
  const completedCount = Object.values(normalized.chapters).filter((c) => c.completed).length;
  return {
    state: {
      ...normalized,
      updatedAt: new Date().toISOString(),
    },
    summary: `Restored backup with ${completedCount} completed chapter${completedCount === 1 ? '' : 's'}.`,
  };
}
