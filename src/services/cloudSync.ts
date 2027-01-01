import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AppState,
  ChapterProgress,
  HighlighterDefinition,
  PrayerItem,
  VerseAnnotation,
} from '../types/bible';
import { MAX_CUSTOM_HIGHLIGHTERS, sanitizeCustomHighlighters } from '../data/highlighters';
import { auth, db, isFirebaseConfigured } from './firebase';
import { createDefaultApiKeys, normalizeAppState, STATE_VERSION } from './storage';
import { isAndroidNativeApp } from './updater';

export interface CloudUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface CloudStateDoc {
  version: number;
  updatedAt: string;
  state: AppState;
}

const SYNC_DEBOUNCE_MS = 1200;
const CLOUD_TIMEOUT_MS = 15000;
let pendingTimer: number | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}
let pendingArgs: {
  uid: string;
  state: AppState;
  onStatus?: (status: CloudSyncStatus) => void;
  onSavedAt?: (updatedAt: string) => void;
} | null = null;

function toCloudUser(user: User | null): CloudUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

/**
 * Recursively strips `undefined` properties so Firestore never rejects writes.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Removes all personal API keys before uploading user state to Firestore.
 * Matches firestore.rules validation (`apiKeys` values must be empty strings).
 */
export function stripPrivateKeysForCloud(state: AppState): AppState {
  const normalized = normalizeAppState(state);
  const clean: AppState = {
    version: Math.max(1, Math.min(100, Number(normalized.version) || STATE_VERSION)),
    updatedAt: normalized.updatedAt || new Date().toISOString(),
    preferences: {
      ...normalized.preferences,
      apiKeys: createDefaultApiKeys(),
    },
    chapters: normalized.chapters,
    annotations: normalized.annotations,
    prayers: normalized.prayers.slice(0, 1000),
    studyProgress: normalized.studyProgress ?? { completedLessons: {}, notes: {} },
    devotionalProgress: normalized.devotionalProgress ?? { readKeys: {}, notes: {} },
    lastOpened: {
      bookId: normalized.lastOpened.bookId,
      chapter: normalized.lastOpened.chapter,
    },
  };
  return stripUndefined(clean);
}

/**
 * Safely merges local and cloud reading states so first sign-in or offline edits never lose data.
 */
export function mergeAppStates(local: AppState, cloud: AppState): AppState {
  const localTime = Date.parse(local.updatedAt || '') || 0;
  const cloudTime = Date.parse(cloud.updatedAt || '') || 0;
  const cloudIsNewer = cloudTime >= localTime;

  const localReadCount = Object.values(local.chapters).filter((c) => c?.completed).length;
  const cloudReadCount = Object.values(cloud.chapters).filter((c) => c?.completed).length;

  // Union chapter progress (never un-complete during a merge; preserve notes & earliest dateRead)
  const mergedChapters: Record<string, ChapterProgress> = {};
  const chapterKeys = new Set([...Object.keys(local.chapters), ...Object.keys(cloud.chapters)]);
  for (const key of chapterKeys) {
    const l = local.chapters[key];
    const c = cloud.chapters[key];
    if (l && !c) {
      mergedChapters[key] = l;
    } else if (c && !l) {
      mergedChapters[key] = c;
    } else if (l && c) {
      const completed = Boolean(l.completed || c.completed);
      const dateRead =
        l.dateRead && c.dateRead
          ? l.dateRead <= c.dateRead
            ? l.dateRead
            : c.dateRead
          : l.dateRead || c.dateRead;
      const lNote = (l.note || '').trim();
      const cNote = (c.note || '').trim();
      const note =
        lNote && cNote
          ? cloudIsNewer
            ? c.note
            : l.note
          : cNote
            ? c.note
            : lNote
              ? l.note
              : undefined;
      if (completed || dateRead || (note && note.trim().length > 0)) {
        mergedChapters[key] = stripUndefined({ completed, dateRead, note });
      }
    }
  }

  // Union verse annotations (newer updatedAt wins per verse)
  const mergedAnnotations: Record<string, VerseAnnotation> = {};
  const annKeys = new Set([...Object.keys(local.annotations), ...Object.keys(cloud.annotations)]);
  for (const key of annKeys) {
    const l = local.annotations[key];
    const c = cloud.annotations[key];
    if (l && !c) {
      mergedAnnotations[key] = l;
    } else if (c && !l) {
      mergedAnnotations[key] = c;
    } else if (l && c) {
      const lt = Date.parse(l.updatedAt || '') || 0;
      const ct = Date.parse(c.updatedAt || '') || 0;
      mergedAnnotations[key] = ct >= lt ? c : l;
    }
  }

  // Deduplicate prayers by id, preserving newest state
  const prayerMap = new Map<string, PrayerItem>();
  for (const p of cloud.prayers) prayerMap.set(p.id, p);
  for (const p of local.prayers) {
    const existing = prayerMap.get(p.id);
    if (!existing) {
      prayerMap.set(p.id, p);
    } else {
      const lt = Date.parse(p.answeredAt || p.createdAt || '') || 0;
      const ct = Date.parse(existing.answeredAt || existing.createdAt || '') || 0;
      prayerMap.set(p.id, lt > ct ? p : existing);
    }
  }
  const mergedPrayers = Array.from(prayerMap.values())
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 1000);

  // Pick preferences & lastOpened from whichever side is newer (or cloud if local is empty)
  const preferCloudPrefs = cloudIsNewer || (localReadCount === 0 && cloudReadCount > 0);
  const chosenPrefs = preferCloudPrefs ? cloud.preferences : local.preferences;
  const chosenLastOpened = preferCloudPrefs ? cloud.lastOpened : local.lastOpened;

  // Union custom highlighters by id so neither device drops custom labels
  const customHlMap = new Map<string, HighlighterDefinition>();
  const primaryCustomHls = preferCloudPrefs
    ? sanitizeCustomHighlighters(local.preferences.customHighlighters)
    : sanitizeCustomHighlighters(cloud.preferences.customHighlighters);
  const winningCustomHls = preferCloudPrefs
    ? sanitizeCustomHighlighters(cloud.preferences.customHighlighters)
    : sanitizeCustomHighlighters(local.preferences.customHighlighters);
  for (const hl of primaryCustomHls) customHlMap.set(hl.id, hl);
  for (const hl of winningCustomHls) customHlMap.set(hl.id, hl);
  const mergedCustomHighlighters = Array.from(customHlMap.values()).slice(
    0,
    MAX_CUSTOM_HIGHLIGHTERS
  );

  // Union Apostolic study progress & notes
  const lStudy = local.studyProgress ?? { completedLessons: {}, notes: {} };
  const cStudy = cloud.studyProgress ?? { completedLessons: {}, notes: {} };
  const mergedStudyProgress = {
    completedLessons: {
      ...(preferCloudPrefs ? lStudy.completedLessons : cStudy.completedLessons),
      ...(preferCloudPrefs ? cStudy.completedLessons : lStudy.completedLessons),
    },
    notes: {
      ...(preferCloudPrefs ? lStudy.notes : cStudy.notes),
      ...(preferCloudPrefs ? cStudy.notes : lStudy.notes),
    },
  };

  // Union Daily Devotional read log & notes
  const lDev = local.devotionalProgress ?? { readKeys: {}, notes: {} };
  const cDev = cloud.devotionalProgress ?? { readKeys: {}, notes: {} };
  const mergedDevotionalProgress = {
    readKeys: {
      ...(preferCloudPrefs ? lDev.readKeys : cDev.readKeys),
      ...(preferCloudPrefs ? cDev.readKeys : lDev.readKeys),
    },
    notes: {
      ...(preferCloudPrefs ? lDev.notes : cDev.notes),
      ...(preferCloudPrefs ? cDev.notes : lDev.notes),
    },
  };

  const latestTs = new Date(Math.max(localTime, cloudTime, Date.now())).toISOString();

  return normalizeAppState({
    version: STATE_VERSION,
    updatedAt: latestTs,
    preferences: {
      ...chosenPrefs,
      customHighlighters: mergedCustomHighlighters,
      // Always keep local device API keys (never overwritten by cloud empty strings)
      apiKeys: local.preferences.apiKeys,
    },
    chapters: mergedChapters,
    annotations: mergedAnnotations,
    prayers: mergedPrayers,
    studyProgress: mergedStudyProgress,
    devotionalProgress: mergedDevotionalProgress,
    lastOpened: chosenLastOpened,
  });
}

export function subscribeAuthState(callback: (user: CloudUser | null) => void): () => void {
  if (!auth || !isFirebaseConfigured) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    callback(toCloudUser(user));
  });
}

function isUserCancelledSignInError(err: unknown): boolean {
  const code = String((err as { code?: string })?.code ?? '').toLowerCase();
  const msg = String(err instanceof Error ? err.message : err ?? '').toLowerCase();
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    msg.includes('cancel') ||
    msg.includes('dismissed') ||
    msg.includes('12501') ||
    /\b16:/.test(msg)
  );
}

export async function signInWithGoogle(): Promise<CloudUser> {
  if (!auth || !isFirebaseConfigured) {
    throw new Error('Cloud sync is not configured.');
  }

  if (isAndroidNativeApp()) {
    let result;
    try {
      result = await FirebaseAuthentication.signInWithGoogle();
    } catch (err) {
      if (isUserCancelledSignInError(err)) {
        throw err;
      }
      // Fall back to classic Google Sign-In Intent on devices lacking Credential Manager support
      console.warn('Credential Manager sign-in failed, falling back to legacy Google Sign-In:', err);
      result = await FirebaseAuthentication.signInWithGoogle({
        useCredentialManager: false,
      });
    }
    const idToken = result.credential?.idToken;
    if (!idToken) {
      throw new Error('Google Sign-In did not return a credential token.');
    }
    const credential = GoogleAuthProvider.credential(idToken);
    const userCred = await signInWithCredential(auth, credential);
    const mapped = toCloudUser(userCred.user);
    if (!mapped) throw new Error('Sign-in completed without a user profile.');
    return mapped;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const userCred = await signInWithPopup(auth, provider);
  const mapped = toCloudUser(userCred.user);
  if (!mapped) throw new Error('Sign-in completed without a user profile.');
  return mapped;
}

export async function signOutOfGoogle(): Promise<void> {
  cancelPendingCloudSync();
  if (isAndroidNativeApp()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // Ignore native sign-out errors
    }
  }
  if (auth) {
    await signOut(auth);
  }
}

export async function fetchCloudState(uid: string): Promise<AppState | null> {
  if (!db || !uid) return null;
  const snap = await withTimeout(
    getDoc(doc(db, 'users', uid)),
    CLOUD_TIMEOUT_MS,
    'Loading cloud progress'
  );
  if (!snap.exists()) return null;
  const data = snap.data() as Partial<CloudStateDoc> | undefined;
  if (!data?.state) return null;
  return normalizeAppState(data.state);
}

export async function saveCloudState(uid: string, state: AppState): Promise<string> {
  if (!db || !uid) {
    throw new Error('Cloud database unavailable.');
  }
  const cleanState = stripPrivateKeysForCloud(state);
  const payload: CloudStateDoc = {
    version: 1,
    updatedAt: cleanState.updatedAt,
    state: cleanState,
  };
  await withTimeout(
    setDoc(doc(db, 'users', uid), payload),
    CLOUD_TIMEOUT_MS,
    'Saving cloud progress'
  );
  return cleanState.updatedAt;
}

export async function deleteCloudState(uid: string): Promise<void> {
  if (!db || !uid) return;
  cancelPendingCloudSync();
  await deleteDoc(doc(db, 'users', uid));
}

/**
 * Uses Firestore real-time onSnapshot so edits made on one device sync immediately
 * to other open devices for the same signed-in user.
 */
export function subscribeCloudState(
  uid: string,
  onRemoteState: (state: AppState) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !uid) {
    return () => {};
  }
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Partial<CloudStateDoc> | undefined;
      if (!data?.state) return;
      onRemoteState(normalizeAppState(data.state));
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function cancelPendingCloudSync(): void {
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  pendingArgs = null;
}

export function scheduleCloudSync(
  uid: string,
  state: AppState,
  onStatus?: (status: CloudSyncStatus) => void,
  onSavedAt?: (updatedAt: string) => void
): void {
  if (!db || !uid) return;
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
  }
  pendingArgs = { uid, state, onStatus, onSavedAt };
  onStatus?.('syncing');

  pendingTimer = window.setTimeout(async () => {
    const job = pendingArgs;
    pendingTimer = null;
    pendingArgs = null;
    if (!job) return;
    try {
      const savedAt = await saveCloudState(job.uid, job.state);
      job.onSavedAt?.(savedAt);
      job.onStatus?.('synced');
    } catch (err) {
      console.error('Cloud sync error:', err);
      job.onStatus?.(navigator.onLine ? 'error' : 'offline');
    }
  }, SYNC_DEBOUNCE_MS);
}

export async function flushCloudSyncNow(
  uid: string,
  state: AppState,
  onStatus?: (status: CloudSyncStatus) => void,
  onSavedAt?: (updatedAt: string) => void
): Promise<boolean> {
  if (!db || !uid) return false;
  cancelPendingCloudSync();
  onStatus?.('syncing');
  try {
    const savedAt = await saveCloudState(uid, state);
    onSavedAt?.(savedAt);
    onStatus?.('synced');
    return true;
  } catch (err) {
    console.error('Cloud sync error:', err);
    onStatus?.(navigator.onLine ? 'error' : 'offline');
    return false;
  }
}
