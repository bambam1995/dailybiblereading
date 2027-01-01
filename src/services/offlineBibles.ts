import { ALL_CHAPTER_REFS, chapterKey, TOTAL_CHAPTERS } from '../data/bibleBooks';
import type { ChapterContent, TranslationCode } from '../types/bible';

const DB_NAME = 'selah_offline_bibles_v1';
const DB_VERSION = 1;
const STORE_NAME = 'chapters';

export const OFFLINE_DOWNLOADABLE_TRANSLATIONS: TranslationCode[] = [
  'KJV',
  'BSB',
  'WEB',
  'ASV',
  'NET',
];

function makeOfflineKey(translation: TranslationCode, bookId: string, chapter: number): string {
  return `${translation}:${chapterKey(bookId, chapter)}`;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'offlineKey' });
        store.createIndex('translation', 'translation', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open offline Bible store.'));
    };
  });
  return dbPromise;
}

export async function getOfflineChapter(
  translation: TranslationCode,
  bookId: string,
  chapter: number
): Promise<ChapterContent | null> {
  try {
    const db = await openOfflineDb();
    const key = makeOfflineKey(translation, bookId, chapter);
    return await new Promise<ChapterContent | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const rec = req.result as (ChapterContent & { offlineKey: string }) | undefined;
        if (rec && Array.isArray(rec.verses) && rec.verses.length > 0) {
          resolve({
            translation: rec.translation,
            bookId: rec.bookId,
            bookName: rec.bookName,
            chapter: rec.chapter,
            reference: rec.reference,
            verses: rec.verses,
            source: 'cache',
            copyright: rec.copyright,
            fetchedAt: rec.fetchedAt,
          });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function putOfflineChapter(content: ChapterContent): Promise<void> {
  if (!content.verses || content.verses.length === 0) return;
  try {
    const db = await openOfflineDb();
    const record = {
      ...content,
      offlineKey: makeOfflineKey(content.translation, content.bookId, content.chapter),
      source: 'cache' as const,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export async function getOfflineTranslationCounts(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const tr of OFFLINE_DOWNLOADABLE_TRANSLATIONS) counts[tr] = 0;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const index = tx.objectStore(STORE_NAME).index('translation');
      let remaining = OFFLINE_DOWNLOADABLE_TRANSLATIONS.length;
      if (remaining === 0) {
        resolve();
        return;
      }
      for (const tr of OFFLINE_DOWNLOADABLE_TRANSLATIONS) {
        const req = index.count(IDBKeyRange.only(tr));
        req.onsuccess = () => {
          counts[tr] = req.result || 0;
          remaining -= 1;
          if (remaining === 0) resolve();
        };
        req.onerror = () => {
          remaining -= 1;
          if (remaining === 0) resolve();
        };
      }
    });
  } catch {
    // Return zero counts gracefully
  }
  return counts;
}

export async function deleteOfflineTranslation(translation: TranslationCode): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const index = tx.objectStore(STORE_NAME).index('translation');
      const req = index.openKeyCursor(IDBKeyRange.only(translation));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          tx.objectStore(STORE_NAME).delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

async function getExistingOfflineKeys(translation: TranslationCode): Promise<Set<string>> {
  const keys = new Set<string>();
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const index = tx.objectStore(STORE_NAME).index('translation');
      const req = index.getAllKeys(IDBKeyRange.only(translation));
      req.onsuccess = () => {
        for (const k of req.result || []) {
          if (typeof k === 'string') keys.add(k);
        }
        resolve();
      };
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
  return keys;
}

export async function downloadFullTranslation(
  translation: TranslationCode,
  fetcher: (bookId: string, chapter: number) => Promise<ChapterContent>,
  onProgress: (info: { done: number; total: number; failed: number }) => void,
  signal: AbortSignal
): Promise<{ completed: number; failed: number; cancelled: boolean }> {
  const existing = await getExistingOfflineKeys(translation);
  const queue = ALL_CHAPTER_REFS.filter(
    (ref) => !existing.has(makeOfflineKey(translation, ref.bookId, ref.chapter))
  );

  const total = TOTAL_CHAPTERS;
  let done = existing.size;
  let failed = 0;
  let cursor = 0;

  onProgress({ done, total, failed });
  if (queue.length === 0) {
    return { completed: done, failed: 0, cancelled: false };
  }

  const WORKER_COUNT = 8;
  const worker = async () => {
    while (cursor < queue.length && !signal.aborted) {
      const ref = queue[cursor++];
      try {
        const content = await fetcher(ref.bookId, ref.chapter);
        if (content.verses && content.verses.length > 0 && content.source !== 'offline' && content.source !== 'needs-key') {
          await putOfflineChapter(content);
          done += 1;
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
      if ((done + failed) % 5 === 0 || cursor >= queue.length) {
        onProgress({ done, total, failed });
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(WORKER_COUNT, queue.length) }, () => worker()));
  onProgress({ done, total, failed });
  return { completed: done, failed, cancelled: signal.aborted };
}
