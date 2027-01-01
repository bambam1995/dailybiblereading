import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  FamilyCheerItem,
  FamilyCheerKind,
  FamilyGroup,
  FamilyMemberProgress,
  FamilyPrayerItem,
  FamilyProgressSnapshot,
  ProfileColor,
} from '../types/bible';
import { db } from './firebase';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FAMILY_TIMEOUT_MS = 15000;
const PROGRESS_SYNC_DEBOUNCE_MS = 1500;

let pendingProgressTimer: number | null = null;
let pendingProgressJob: {
  familyId: string;
  uid: string;
  member: FamilyMemberProgress;
} | null = null;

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

function randomFromAlphabet(alphabet: string, length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function normalizeInviteCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .trim();
}

export function generateInviteCode(): string {
  return randomFromAlphabet(INVITE_ALPHABET, 6);
}

function generateId(prefix: string): string {
  return `${prefix}_${randomFromAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 12)}`;
}

function sanitizeDisplayName(name: string): string {
  const clean = String(name || '').trim().slice(0, 50);
  return clean || 'Member';
}

function sanitizeFamilyName(name: string): string {
  const clean = String(name || '').trim().slice(0, 60);
  return clean || 'Family Group';
}

function buildMemberPayload(
  uid: string,
  displayName: string,
  color: ProfileColor,
  photoURL: string | null | undefined,
  progress: FamilyProgressSnapshot,
  joinedAt: string,
  updatedAt: string
): FamilyMemberProgress {
  const cleanPercent = Math.max(0, Math.min(100, Math.round(progress.percentComplete * 10) / 10));
  const payload: FamilyMemberProgress = {
    uid,
    displayName: sanitizeDisplayName(displayName),
    color,
    photoURL: (photoURL || '').slice(0, 500),
    chaptersRead: Math.max(0, Math.min(1189, Math.round(progress.chaptersRead))),
    percentComplete: cleanPercent,
    streak: Math.max(0, Math.min(10000, Math.round(progress.streak))),
    todayDone: Math.max(0, Math.min(50, Math.round(progress.todayDone))),
    todayTotal: Math.max(0, Math.min(50, Math.round(progress.todayTotal))),
    plan: progress.plan,
    currentPassage: (progress.currentPassage || '').slice(0, 60),
    lastReadDate: (progress.lastReadDate || '').slice(0, 32),
    joinedAt,
    updatedAt,
  };
  return stripUndefined(payload);
}

async function reserveUnusedInviteCode(): Promise<string> {
  if (!db) throw new Error('Cloud database unavailable.');
  let code = generateInviteCode();
  for (let attempt = 0; attempt < 3; attempt++) {
    const snap = await withTimeout(
      getDoc(doc(db, 'familyInvites', code)),
      FAMILY_TIMEOUT_MS,
      'Checking invite code'
    );
    if (!snap.exists()) return code;
    code = generateInviteCode();
  }
  return code;
}

export async function createFamilyGroup(
  uid: string,
  familyName: string,
  displayName: string,
  color: ProfileColor,
  photoURL: string | null | undefined,
  progress: FamilyProgressSnapshot
): Promise<{ family: FamilyGroup; member: FamilyMemberProgress }> {
  if (!db || !uid) {
    throw new Error('Sign in with Google first to create a family group.');
  }
  const cleanName = sanitizeFamilyName(familyName);
  const now = new Date().toISOString();
  const familyId = generateId('fam');
  const inviteCode = await reserveUnusedInviteCode();

  const familyData = {
    name: cleanName,
    ownerUid: uid,
    inviteCode,
    memberUids: [uid],
    createdAt: now,
    updatedAt: now,
  };

  await withTimeout(
    setDoc(doc(db, 'families', familyId), familyData),
    FAMILY_TIMEOUT_MS,
    'Creating family group'
  );

  await withTimeout(
    setDoc(doc(db, 'familyInvites', inviteCode), {
      familyId,
      familyName: cleanName,
      ownerUid: uid,
      createdAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Creating invite code'
  );

  const member = buildMemberPayload(uid, displayName, color, photoURL, progress, now, now);
  await withTimeout(
    setDoc(doc(db, 'families', familyId, 'members', uid), member),
    FAMILY_TIMEOUT_MS,
    'Saving family profile'
  );

  await withTimeout(
    setDoc(doc(db, 'userFamilies', uid), {
      familyId,
      joinedAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Linking family group'
  );

  return {
    family: { id: familyId, ...familyData },
    member,
  };
}

export async function joinFamilyByCode(
  uid: string,
  rawCode: string,
  displayName: string,
  color: ProfileColor,
  photoURL: string | null | undefined,
  progress: FamilyProgressSnapshot
): Promise<{ familyId: string; familyName: string; member: FamilyMemberProgress }> {
  if (!db || !uid) {
    throw new Error('Sign in with Google first to join a family group.');
  }
  const code = normalizeInviteCode(rawCode);
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    throw new Error('Enter a valid 6-character invite code.');
  }

  const inviteSnap = await withTimeout(
    getDoc(doc(db, 'familyInvites', code)),
    FAMILY_TIMEOUT_MS,
    'Looking up invite code'
  );
  if (!inviteSnap.exists()) {
    throw new Error('Invite code not found or expired.');
  }

  const inviteData = inviteSnap.data() as {
    familyId?: string;
    familyName?: string;
  };
  const familyId = String(inviteData.familyId || '').trim();
  const familyName = String(inviteData.familyName || 'Family Group').trim();
  if (!familyId) {
    throw new Error('Invite code is invalid.');
  }

  // Prevent accidentally overwriting membership in a different family
  const existingLink = await withTimeout(
    getDoc(doc(db, 'userFamilies', uid)),
    FAMILY_TIMEOUT_MS,
    'Checking existing family'
  );
  if (existingLink.exists()) {
    const existingFamilyId = String(existingLink.data()?.familyId || '');
    if (existingFamilyId && existingFamilyId !== familyId) {
      throw new Error('Leave your current family group before joining a different one.');
    }
  }

  const now = new Date().toISOString();

  // IMPORTANT: Non-members cannot read /families/{familyId} prior to joining,
  // so use updateDoc with arrayUnion(uid) directly against the self-join rule.
  await withTimeout(
    updateDoc(doc(db, 'families', familyId), {
      memberUids: arrayUnion(uid),
      updatedAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Joining family group'
  );

  const member = buildMemberPayload(uid, displayName, color, photoURL, progress, now, now);
  await withTimeout(
    setDoc(doc(db, 'families', familyId, 'members', uid), member),
    FAMILY_TIMEOUT_MS,
    'Saving family profile'
  );

  await withTimeout(
    setDoc(doc(db, 'userFamilies', uid), {
      familyId,
      joinedAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Linking family group'
  );

  return { familyId, familyName, member };
}

export async function updateMyFamilyProfile(
  familyId: string,
  uid: string,
  displayName: string,
  color: ProfileColor
): Promise<void> {
  if (!db || !familyId || !uid) return;
  const now = new Date().toISOString();
  await withTimeout(
    updateDoc(doc(db, 'families', familyId, 'members', uid), {
      displayName: sanitizeDisplayName(displayName),
      color,
      updatedAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Updating family profile'
  );
}

export function cancelPendingFamilyProgressSync(): void {
  if (pendingProgressTimer !== null) {
    window.clearTimeout(pendingProgressTimer);
    pendingProgressTimer = null;
  }
  pendingProgressJob = null;
}

export function scheduleFamilyProgressSync(
  familyId: string,
  uid: string,
  existingMember: FamilyMemberProgress,
  progress: FamilyProgressSnapshot
): void {
  if (!db || !familyId || !uid) return;
  const now = new Date().toISOString();
  const nextMember = buildMemberPayload(
    uid,
    existingMember.displayName,
    existingMember.color,
    existingMember.photoURL,
    progress,
    existingMember.joinedAt || now,
    now
  );

  if (pendingProgressTimer !== null) {
    window.clearTimeout(pendingProgressTimer);
  }
  pendingProgressJob = { familyId, uid, member: nextMember };
  pendingProgressTimer = window.setTimeout(async () => {
    const job = pendingProgressJob;
    pendingProgressTimer = null;
    pendingProgressJob = null;
    if (!job || !db) return;
    try {
      await withTimeout(
        setDoc(doc(db, 'families', job.familyId, 'members', job.uid), job.member),
        FAMILY_TIMEOUT_MS,
        'Syncing family progress'
      );
    } catch (err) {
      console.error('Family progress sync error:', err);
    }
  }, PROGRESS_SYNC_DEBOUNCE_MS);
}

export async function regenerateFamilyInviteCode(
  familyId: string,
  ownerUid: string,
  oldCode: string,
  familyName: string
): Promise<string> {
  if (!db || !familyId || !ownerUid) {
    throw new Error('Cloud database unavailable.');
  }
  const now = new Date().toISOString();
  const newCode = await reserveUnusedInviteCode();

  await withTimeout(
    setDoc(doc(db, 'familyInvites', newCode), {
      familyId,
      familyName: sanitizeFamilyName(familyName),
      ownerUid,
      createdAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Creating new invite code'
  );

  await withTimeout(
    updateDoc(doc(db, 'families', familyId), {
      inviteCode: newCode,
      updatedAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Updating family invite code'
  );

  if (oldCode && oldCode !== newCode) {
    try {
      await deleteDoc(doc(db, 'familyInvites', oldCode));
    } catch {
      // Best-effort cleanup of old invite doc
    }
  }

  return newCode;
}

export async function renameFamilyGroup(familyId: string, name: string): Promise<void> {
  if (!db || !familyId) return;
  const now = new Date().toISOString();
  await withTimeout(
    updateDoc(doc(db, 'families', familyId), {
      name: sanitizeFamilyName(name),
      updatedAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Renaming family group'
  );
}

export async function removeFamilyMember(familyId: string, targetUid: string): Promise<void> {
  if (!db || !familyId || !targetUid) return;
  const now = new Date().toISOString();
  try {
    await deleteDoc(doc(db, 'families', familyId, 'members', targetUid));
  } catch {
    // Continue removing from memberUids even if member doc is missing
  }
  await withTimeout(
    updateDoc(doc(db, 'families', familyId), {
      memberUids: arrayRemove(targetUid),
      updatedAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Removing member'
  );
}

export async function leaveFamilyGroup(familyId: string, uid: string): Promise<void> {
  if (!db || !familyId || !uid) return;
  cancelPendingFamilyProgressSync();
  const now = new Date().toISOString();
  try {
    await deleteDoc(doc(db, 'families', familyId, 'members', uid));
  } catch {
    // Best-effort cleanup
  }
  try {
    await withTimeout(
      updateDoc(doc(db, 'families', familyId), {
        memberUids: arrayRemove(uid),
        updatedAt: now,
      }),
      FAMILY_TIMEOUT_MS,
      'Leaving family group'
    );
  } catch (err) {
    // If family was already deleted or user already removed, still clear local link
    console.warn('Leave family doc update warning:', err);
  }
  await withTimeout(
    deleteDoc(doc(db, 'userFamilies', uid)),
    FAMILY_TIMEOUT_MS,
    'Unlinking family group'
  );
}

export async function deleteFamilyGroup(
  familyId: string,
  ownerUid: string,
  inviteCode: string,
  memberUids: string[]
): Promise<void> {
  const firestore = db;
  if (!firestore || !familyId || !ownerUid) return;
  cancelPendingFamilyProgressSync();

  if (inviteCode) {
    try {
      await deleteDoc(doc(firestore, 'familyInvites', inviteCode));
    } catch {
      // Best-effort
    }
  }

  // Delete shared prayers best-effort
  try {
    const prayersSnap = await getDocs(collection(firestore, 'families', familyId, 'prayers'));
    await Promise.all(prayersSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
  } catch {
    // Best-effort
  }

  // Delete member docs best-effort
  await Promise.all(
    memberUids.map((mUid) =>
      deleteDoc(doc(firestore, 'families', familyId, 'members', mUid)).catch(() => {})
    )
  );

  await withTimeout(
    deleteDoc(doc(firestore, 'families', familyId)),
    FAMILY_TIMEOUT_MS,
    'Deleting family group'
  );

  await withTimeout(
    deleteDoc(doc(firestore, 'userFamilies', ownerUid)),
    FAMILY_TIMEOUT_MS,
    'Unlinking family group'
  );
}

export async function addFamilyPrayer(
  familyId: string,
  uid: string,
  authorName: string,
  authorColor: ProfileColor,
  prayer: {
    title: string;
    body: string;
    reference?: { bookId: string; chapter: number; verse?: number };
  }
): Promise<FamilyPrayerItem> {
  if (!db || !familyId || !uid) {
    throw new Error('Join a family group to share prayers.');
  }
  const now = new Date().toISOString();
  const id = generateId('fpr');
  const item: FamilyPrayerItem = stripUndefined({
    id,
    authorUid: uid,
    authorName: sanitizeDisplayName(authorName),
    authorColor,
    title: String(prayer.title || '').trim().slice(0, 160),
    body: String(prayer.body || '').trim().slice(0, 1000),
    reference: prayer.reference,
    status: 'active',
    prayedBy: [uid],
    createdAt: now,
    updatedAt: now,
  });

  await withTimeout(
    setDoc(doc(db, 'families', familyId, 'prayers', id), item),
    FAMILY_TIMEOUT_MS,
    'Sharing prayer request'
  );
  return item;
}

export async function toggleFamilyPrayerAnswered(
  familyId: string,
  prayer: FamilyPrayerItem
): Promise<void> {
  if (!db || !familyId) return;
  const now = new Date().toISOString();
  const nextStatus = prayer.status === 'answered' ? 'active' : 'answered';
  await withTimeout(
    updateDoc(doc(db, 'families', familyId, 'prayers', prayer.id), {
      status: nextStatus,
      answeredAt: nextStatus === 'answered' ? now : null,
      updatedAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Updating prayer status'
  );
}

export async function toggleFamilyPrayerPrayed(
  familyId: string,
  prayer: FamilyPrayerItem,
  uid: string
): Promise<void> {
  if (!db || !familyId || !uid) return;
  const alreadyPrayed = prayer.prayedBy.includes(uid);
  const now = new Date().toISOString();
  await withTimeout(
    updateDoc(doc(db, 'families', familyId, 'prayers', prayer.id), {
      prayedBy: alreadyPrayed ? arrayRemove(uid) : arrayUnion(uid),
      updatedAt: now,
    }),
    FAMILY_TIMEOUT_MS,
    'Updating prayed status'
  );
}

export async function deleteFamilyPrayer(familyId: string, prayerId: string): Promise<void> {
  if (!db || !familyId || !prayerId) return;
  await withTimeout(
    deleteDoc(doc(db, 'families', familyId, 'prayers', prayerId)),
    FAMILY_TIMEOUT_MS,
    'Deleting shared prayer'
  );
}

export function subscribeUserFamilyId(
  uid: string,
  onFamilyId: (familyId: string | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !uid) {
    onFamilyId(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'userFamilies', uid),
    (snap) => {
      if (!snap.exists()) {
        onFamilyId(null);
        return;
      }
      const id = String(snap.data()?.familyId || '').trim();
      onFamilyId(id || null);
    },
    (err) => {
      console.error('Family link listener error:', err);
      onError?.(err);
    }
  );
}

export function subscribeFamilyGroup(
  familyId: string,
  uid: string,
  onFamily: (family: FamilyGroup | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !familyId) {
    onFamily(null);
    return () => {};
  }
  const clearStaleLink = () => {
    if (!db || !uid) return;
    deleteDoc(doc(db, 'userFamilies', uid)).catch(() => {});
  };
  return onSnapshot(
    doc(db, 'families', familyId),
    (snap) => {
      if (!snap.exists()) {
        clearStaleLink();
        onFamily(null);
        return;
      }
      const data = snap.data() as Omit<FamilyGroup, 'id'>;
      onFamily({ id: snap.id, ...data });
    },
    (err) => {
      const code = (err as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        clearStaleLink();
        onFamily(null);
        return;
      }
      console.error('Family group listener error:', err);
      onError?.(err);
    }
  );
}

export function subscribeFamilyMembers(
  familyId: string,
  onMembers: (members: FamilyMemberProgress[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !familyId) {
    onMembers([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'families', familyId, 'members'),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as FamilyMemberProgress);
      onMembers(list);
    },
    (err) => {
      console.error('Family members listener error:', err);
      onError?.(err);
    }
  );
}

export function subscribeFamilyPrayers(
  familyId: string,
  onPrayers: (prayers: FamilyPrayerItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !familyId) {
    onPrayers([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'families', familyId, 'prayers'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as FamilyPrayerItem)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onPrayers(list);
    },
    (err) => {
      console.error('Family prayers listener error:', err);
      onError?.(err);
    }
  );
}

export async function sendFamilyCheer(
  familyId: string,
  fromUid: string,
  fromName: string,
  fromColor: ProfileColor,
  toUid: string,
  toName: string,
  kind: FamilyCheerKind,
  message: string
): Promise<FamilyCheerItem> {
  if (!db || !familyId || !fromUid || !toUid) {
    throw new Error('Join a family group first to send encouragement.');
  }
  const id = generateId('chr');
  const item: FamilyCheerItem = {
    id,
    fromUid,
    fromName: sanitizeDisplayName(fromName),
    fromColor,
    toUid,
    toName: sanitizeDisplayName(toName),
    kind,
    message: String(message || 'Keep going in the Word!').trim().slice(0, 160),
    createdAt: new Date().toISOString(),
  };
  await withTimeout(
    setDoc(doc(db, 'families', familyId, 'cheers', id), item),
    FAMILY_TIMEOUT_MS,
    'Sending encouragement'
  );
  return item;
}

export async function deleteFamilyCheer(familyId: string, cheerId: string): Promise<void> {
  if (!db || !familyId || !cheerId) return;
  await withTimeout(
    deleteDoc(doc(db, 'families', familyId, 'cheers', cheerId)),
    FAMILY_TIMEOUT_MS,
    'Removing encouragement'
  );
}

export function subscribeFamilyCheers(
  familyId: string,
  onCheers: (cheers: FamilyCheerItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !familyId) {
    onCheers([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'families', familyId, 'cheers'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as FamilyCheerItem)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onCheers(list);
    },
    (err) => {
      console.error('Family cheers listener error:', err);
      onError?.(err);
    }
  );
}
