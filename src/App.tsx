import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookTracker } from './components/BookTracker';
import { Dashboard } from './components/Dashboard';
import { Navigation } from './components/Navigation';
import { Reader } from './components/Reader';
import { Settings } from './components/Settings';
import { StudyHub } from './components/StudyHub';
import { VerseCardModal, type VerseCardTarget } from './components/VerseCardModal';
import { HighlighterManagerModal } from './components/HighlighterManagerModal';
import { chapterKey, getBookById } from './data/bibleBooks';
import {
  getAnnotationHighlightIds,
  MAX_CUSTOM_HIGHLIGHTERS,
  MAX_HIGHLIGHTS_PER_VERSE,
} from './data/highlighters';
import {
  TOTAL_APOSTOLIC_LESSONS,
  countCompletedApostolicLessons,
} from './data/apostolicStudies';
import {
  DEFAULT_PROFILES,
  apiUrl,
  createInitialState,
  fetchProfiles,
  fetchServerState,
  getActiveProfileId,
  loadLocalState,
  pushServerStateNow,
  saveLocalState,
  scheduleServerSync,
  setActiveProfileId,
  updateProfile,
} from './services/storage';
import { fetchServerApiStatus, getAvailableTranslations } from './services/bibleApi';
import type {
  ApostolicStudyProgress,
  AppPreferences,
  AppState,
  AppView,
  ChapterProgress,
  DevotionalProgress,
  FamilyCheerItem,
  FamilyCheerKind,
  FamilyGroup,
  FamilyMemberProgress,
  FamilyPrayerItem,
  FamilyProgressSnapshot,
  HighlightColor,
  HighlighterDefinition,
  PrayerItem,
  ProfileColor,
  ProfileSummary,
  ServerApiStatus,
} from './types/bible';
import {
  calculateCompletionStats,
  calculateReadingStreak,
  calculateYearlyStats,
  toLocalDateString,
} from './utils/dateStats';
import { calculatePace, getReadingForDay } from './utils/readingPlans';
import {
  PLAY_STORE_URL,
  checkWebOrAndroidUpdate,
  createInitialUpdateState,
  isAndroidNativeApp,
  isDesktopApp,
} from './services/updater';
import {
  deleteCloudState,
  fetchCloudState,
  flushCloudSyncNow,
  mergeAppStates,
  scheduleCloudSync,
  signInWithGoogle,
  signOutOfGoogle,
  subscribeAuthState,
  subscribeCloudState,
  type CloudSyncStatus,
  type CloudUser,
} from './services/cloudSync';
import {
  addFamilyPrayer,
  cancelPendingFamilyProgressSync,
  createFamilyGroup,
  deleteFamilyCheer,
  deleteFamilyGroup,
  deleteFamilyPrayer,
  joinFamilyByCode,
  leaveFamilyGroup,
  regenerateFamilyInviteCode,
  removeFamilyMember,
  scheduleFamilyProgressSync,
  sendFamilyCheer,
  subscribeFamilyCheers,
  subscribeFamilyGroup,
  subscribeFamilyMembers,
  subscribeFamilyPrayers,
  subscribeUserFamilyId,
  toggleFamilyPrayerAnswered,
  toggleFamilyPrayerPrayed,
  updateMyFamilyProfile,
} from './services/familySync';
import type { DesktopUpdateState } from './vite-env';

export function App() {
  const [profiles, setProfiles] = useState<ProfileSummary[]>(DEFAULT_PROFILES);
  const [activeProfileId, setActiveProfileIdState] = useState<string>(() => getActiveProfileId());
  const [state, setState] = useState<AppState>(() => loadLocalState(getActiveProfileId()));
  const [serverStatus, setServerStatus] = useState<ServerApiStatus | null>(null);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [previousView, setPreviousView] = useState<AppView>('dashboard');
  const [focusVerse, setFocusVerse] = useState<number | null>(null);
  const [pendingStudySearch, setPendingStudySearch] = useState<{
    query: string;
    nonce: number;
  } | null>(null);
  const [pendingStudyTab, setPendingStudyTab] = useState<{
    tab: 'devotional' | 'studies' | 'search' | 'strongs' | 'highlights' | 'notes' | 'prayers';
    prayerScope?: 'personal' | 'family';
    nonce: number;
  } | null>(null);
  const [completedStudiesCount, setCompletedStudiesCount] = useState<number>(() =>
    countCompletedApostolicLessons(getActiveProfileId())
  );
  const [verseCardTarget, setVerseCardTarget] = useState<VerseCardTarget | null>(null);
  const [highlighterModal, setHighlighterModal] = useState<{
    open: boolean;
    applyToVerseKey?: string | null;
    applyTargetLabel?: string | null;
  }>({ open: false });
  const [updateState, setUpdateState] = useState<DesktopUpdateState>(() =>
    createInitialUpdateState()
  );
  const [dismissedUpdateVer, setDismissedUpdateVer] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('idle');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [familyGroup, setFamilyGroup] = useState<FamilyGroup | null>(null);
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberProgress[]>([]);
  const [familyPrayers, setFamilyPrayers] = useState<FamilyPrayerItem[]>([]);
  const [familyCheers, setFamilyCheers] = useState<FamilyCheerItem[]>([]);
  const [familyBusy, setFamilyBusy] = useState(false);

  const stateRef = useRef<AppState>(state);
  const activeProfileIdRef = useRef<string>(activeProfileId);
  const lastCloudUpdatedAtRef = useRef<string | null>(null);
  const lastPublishedFamilySigRef = useRef<string>('');

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    activeProfileIdRef.current = activeProfileId;
  }, [activeProfileId]);

  useEffect(() => {
    const count = state.studyProgress
      ? Object.keys(state.studyProgress.completedLessons).length
      : countCompletedApostolicLessons(activeProfileId);
    setCompletedStudiesCount(count);
  }, [state.studyProgress, activeProfileId]);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  // Discover server-configured translations (e.g., Pi 5 .env keys unlock ESV/NKJV/CSB/NASB)
  useEffect(() => {
    let active = true;
    fetchServerApiStatus().then((status) => {
      if (active) setServerStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const availableTranslations = useMemo(
    () => getAvailableTranslations(serverStatus),
    [serverStatus]
  );

  // Avoid mutating saved preferences before serverStatus loads so Pi 5 ESV/NKJV/CSB/NASB picks persist.
  const effectivePreferences = useMemo<AppPreferences>(() => {
    if (serverStatus === null) return state.preferences;
    const allowed = new Set(availableTranslations.map((t) => t.code));
    const nextTranslation = allowed.has(state.preferences.translation)
      ? state.preferences.translation
      : 'BSB';
    let nextCompare = allowed.has(state.preferences.compareTranslation)
      ? state.preferences.compareTranslation
      : nextTranslation === 'KJV'
        ? 'NET'
        : 'KJV';
    if (!allowed.has(nextCompare)) {
      nextCompare = availableTranslations[0]?.code ?? 'BSB';
    }
    if (
      nextTranslation === state.preferences.translation &&
      nextCompare === state.preferences.compareTranslation
    ) {
      return state.preferences;
    }
    return {
      ...state.preferences,
      translation: nextTranslation,
      compareTranslation: nextCompare,
    };
  }, [serverStatus, availableTranslations, state.preferences]);

  // Wire up desktop auto-updater IPC or quiet web/sideload update check (Play Store handles native Android)
  useEffect(() => {
    if (isDesktopApp() && window.desktopUpdater) {
      window.desktopUpdater.getState().then(setUpdateState).catch(() => {});
      return window.desktopUpdater.onStatus(setUpdateState);
    }
    if (!isAndroidNativeApp() && /android/i.test(navigator.userAgent)) {
      const t = window.setTimeout(() => {
        checkWebOrAndroidUpdate().then((res) => {
          if (res.status === 'available') setUpdateState(res);
        });
      }, 6000);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, []);

  const handleCheckUpdates = useCallback(async () => {
    if (isAndroidNativeApp()) {
      window.open(PLAY_STORE_URL, '_blank', 'noreferrer');
      notify('Opening Google Play Store…');
      return;
    }
    if (isDesktopApp() && window.desktopUpdater) {
      setUpdateState((prev) => ({ ...prev, status: 'checking', error: null }));
      await window.desktopUpdater.checkForUpdates();
    } else {
      setUpdateState((prev) => ({ ...prev, status: 'checking', error: null }));
      const next = await checkWebOrAndroidUpdate();
      setUpdateState(next);
      if (next.status === 'up_to_date') notify('App is up to date!');
    }
  }, [notify]);

  const handleDownloadUpdate = useCallback(async () => {
    if (isAndroidNativeApp()) {
      window.open(PLAY_STORE_URL, '_blank', 'noreferrer');
      return;
    }
    if (isDesktopApp() && window.desktopUpdater) {
      await window.desktopUpdater.downloadUpdate();
    } else if (updateState.downloadUrl) {
      window.open(updateState.downloadUrl, '_blank', 'noreferrer');
    }
  }, [updateState.downloadUrl]);

  const handleInstallUpdate = useCallback(async () => {
    if (isDesktopApp() && window.desktopUpdater) {
      await window.desktopUpdater.installUpdate();
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Apply Dark / Light theme class & color-scheme on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.preferences.theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.preferences.theme === 'dark' ? '#0b0f19' : '#f8fafc');
    }
  }, [state.preferences.theme]);

  const refreshProfiles = useCallback(async () => {
    const list = await fetchProfiles();
    setProfiles(list);
    return list;
  }, []);

  // Load profile list & sync active profile from server
  useEffect(() => {
    let active = true;
    fetchProfiles().then((list) => {
      if (!active) return;
      setProfiles(list);
      if (!list.some((p) => p.id === activeProfileId)) {
        const fallback = list[0]?.id ?? 'default';
        setActiveProfileId(fallback);
        setActiveProfileIdState(fallback);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    const profileId = activeProfileId;
    fetchServerState(profileId).then((serverState) => {
      if (!active || !serverState) return;
      setState((local) => {
        const localTime = Date.parse(local.updatedAt || '') || 0;
        const serverTime = Date.parse(serverState.updatedAt || '') || 0;
        const localCount = Object.keys(local.chapters).length;
        const serverCount = Object.keys(serverState.chapters).length;

        if (serverTime > localTime || (localCount === 0 && serverCount > 0)) {
          saveLocalState(serverState, profileId);
          return serverState;
        }
        if (localTime > serverTime && localCount > 0) {
          scheduleServerSync(local, profileId);
        }
        return local;
      });
    });
    return () => {
      active = false;
    };
  }, [activeProfileId]);

  // Subscribe to Firebase Google Auth state & live Firestore cross-device sync
  useEffect(() => {
    return subscribeAuthState((user) => {
      setCloudUser(user);
      if (!user) {
        setCloudSyncStatus('idle');
        lastCloudUpdatedAtRef.current = null;
        cancelPendingFamilyProgressSync();
        setFamilyId(null);
        setFamilyGroup(null);
        setFamilyMembers([]);
        setFamilyPrayers([]);
        setFamilyCheers([]);
        lastPublishedFamilySigRef.current = '';
      }
    });
  }, []);

  // Subscribe to user's Cloud Family Group link & real-time family updates
  useEffect(() => {
    if (!cloudUser) return undefined;
    return subscribeUserFamilyId(cloudUser.uid, (nextId) => {
      setFamilyId(nextId);
      if (!nextId) {
        setFamilyGroup(null);
        setFamilyMembers([]);
        setFamilyPrayers([]);
        setFamilyCheers([]);
        lastPublishedFamilySigRef.current = '';
      }
    });
  }, [cloudUser]);

  useEffect(() => {
    if (!cloudUser || !familyId) return undefined;
    const unsubGroup = subscribeFamilyGroup(familyId, cloudUser.uid, (group) => {
      setFamilyGroup(group);
      if (!group) {
        setFamilyId(null);
        setFamilyMembers([]);
        setFamilyPrayers([]);
        lastPublishedFamilySigRef.current = '';
      }
    });
    const unsubMembers = subscribeFamilyMembers(familyId, setFamilyMembers);
    const unsubPrayers = subscribeFamilyPrayers(familyId, setFamilyPrayers);
    const unsubCheers = subscribeFamilyCheers(familyId, setFamilyCheers);
    return () => {
      unsubGroup();
      unsubMembers();
      unsubPrayers();
      unsubCheers();
    };
  }, [cloudUser, familyId]);

  useEffect(() => {
    if (!cloudUser) return undefined;
    let active = true;
    const uid = cloudUser.uid;
    setCloudSyncStatus('syncing');

    const initSync = async () => {
      try {
        const remote = await fetchCloudState(uid);
        if (!active) return;
        const local = stateRef.current;
        const profileId = activeProfileIdRef.current;
        if (remote) {
          const merged = mergeAppStates(local, remote);
          saveLocalState(merged, profileId);
          scheduleServerSync(merged, profileId);
          setState(merged);
          const savedAt = await flushCloudSyncNow(
            uid,
            merged,
            setCloudSyncStatus,
            (ts) => {
              lastCloudUpdatedAtRef.current = ts;
            }
          );
          if (savedAt) lastCloudUpdatedAtRef.current = merged.updatedAt;
        } else {
          const ok = await flushCloudSyncNow(uid, local, setCloudSyncStatus, (ts) => {
            lastCloudUpdatedAtRef.current = ts;
          });
          if (ok) lastCloudUpdatedAtRef.current = local.updatedAt;
        }
      } catch (err) {
        console.error('Cloud sync error:', err);
        if (active) setCloudSyncStatus(navigator.onLine ? 'error' : 'offline');
      }
    };

    initSync();

    const unsubSnapshot = subscribeCloudState(
      uid,
      (remote) => {
        if (!active) return;
        if (
          lastCloudUpdatedAtRef.current &&
          remote.updatedAt === lastCloudUpdatedAtRef.current
        ) {
          return;
        }
        const local = stateRef.current;
        const remoteTs = Date.parse(remote.updatedAt || '') || 0;
        const localTs = Date.parse(local.updatedAt || '') || 0;
        if (remoteTs <= localTs) return;

        lastCloudUpdatedAtRef.current = remote.updatedAt;
        const profileId = activeProfileIdRef.current;
        const withLocalKeys: AppState = {
          ...remote,
          preferences: {
            ...remote.preferences,
            apiKeys: local.preferences.apiKeys,
          },
        };
        saveLocalState(withLocalKeys, profileId);
        scheduleServerSync(withLocalKeys, profileId);
        setState(withLocalKeys);
        setCloudSyncStatus('synced');
      },
      (err) => {
        console.error('Cloud sync error:', err);
        if (active) setCloudSyncStatus(navigator.onLine ? 'error' : 'offline');
      }
    );

    return () => {
      active = false;
      unsubSnapshot();
    };
  }, [cloudUser]);

  const handleGoogleSignIn = useCallback(async () => {
    setCloudBusy(true);
    try {
      const user = await signInWithGoogle();
      notify(`Signed in as ${user.displayName || user.email || 'Google account'}`);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('cancel') ||
        msg.includes('dismissed') ||
        msg.includes('12501') ||
        /\b16:/.test(msg)
      ) {
        return;
      }
      notify(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setCloudBusy(false);
    }
  }, [notify]);

  const handleGoogleSignOut = useCallback(async () => {
    setCloudBusy(true);
    try {
      await signOutOfGoogle();
      notify('Signed out of Google Cloud Sync.');
    } catch {
      notify('Could not sign out right now.');
    } finally {
      setCloudBusy(false);
    }
  }, [notify]);

  const handleSyncCloudNow = useCallback(async () => {
    if (!cloudUser) return;
    setCloudSyncStatus('syncing');
    let stateToSave = stateRef.current;
    try {
      const remote = await fetchCloudState(cloudUser.uid);
      if (remote) {
        const merged = mergeAppStates(stateRef.current, remote);
        const profileId = activeProfileIdRef.current;
        saveLocalState(merged, profileId);
        scheduleServerSync(merged, profileId);
        setState(merged);
        stateToSave = merged;
      }
    } catch (err) {
      console.error('Cloud sync error:', err);
      setCloudSyncStatus(navigator.onLine ? 'error' : 'offline');
      notify('Unable to sync right now.');
      return;
    }
    const ok = await flushCloudSyncNow(
      cloudUser.uid,
      stateToSave,
      setCloudSyncStatus,
      (ts) => {
        lastCloudUpdatedAtRef.current = ts;
      }
    );
    notify(ok ? 'Synced to cloud!' : 'Unable to sync right now.');
  }, [cloudUser, notify]);

  const handleDeleteCloudData = useCallback(async () => {
    if (!cloudUser) return;
    setCloudBusy(true);
    try {
      await deleteCloudState(cloudUser.uid);
      await signOutOfGoogle();
      notify('Cloud copy deleted. Local progress is safe on this device.');
    } catch {
      notify('Could not delete cloud copy right now.');
    } finally {
      setCloudBusy(false);
    }
  }, [cloudUser, notify]);

  const commitState = useCallback(
    (updater: (prev: AppState) => AppState) => {
      setState((prev) => {
        const next: AppState = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        saveLocalState(next, activeProfileId);
        scheduleServerSync(next, activeProfileId);
        if (cloudUser) {
          scheduleCloudSync(cloudUser.uid, next, setCloudSyncStatus, (ts) => {
            lastCloudUpdatedAtRef.current = ts;
          });
        }
        return next;
      });
    },
    [activeProfileId, cloudUser]
  );

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? DEFAULT_PROFILES[0],
    [profiles, activeProfileId]
  );

  const handleRenameProfile = useCallback(
    async (id: string, name: string, color: ProfileColor) => {
      const updated = await updateProfile(id, { name, color });
      if (updated) {
        await refreshProfiles();
        notify(`Updated profile "${updated.name}"`);
      } else {
        notify('Unable to update profile while offline.');
      }
    },
    [refreshProfiles, notify]
  );

  const updatePreferences = useCallback(
    (partial: Partial<AppPreferences>) => {
      commitState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...partial },
      }));
    },
    [commitState]
  );

  const toggleTheme = useCallback(() => {
    updatePreferences({ theme: state.preferences.theme === 'dark' ? 'light' : 'dark' });
  }, [state.preferences.theme, updatePreferences]);

  const handleOpenChapter = useCallback(
    (bookId: string, chapter: number, verse?: number | null) => {
      if (activeView !== 'reader') {
        setPreviousView(activeView);
      }
      setFocusVerse(verse ?? null);
      commitState((prev) => ({
        ...prev,
        lastOpened: { bookId, chapter },
      }));
      setActiveView('reader');
    },
    [activeView, commitState]
  );

  const handleSearchWord = useCallback((keyword: string) => {
    setPendingStudySearch({ query: keyword, nonce: Date.now() });
    setActiveView('study');
  }, []);

  const handleToggleChapter = useCallback(
    (bookId: string, chapter: number) => {
      const key = chapterKey(bookId, chapter);
      const book = getBookById(bookId);
      commitState((prev) => {
        const current = prev.chapters[key];
        const nextCompleted = !current?.completed;
        const nextChapters = { ...prev.chapters };
        if (nextCompleted) {
          nextChapters[key] = {
            ...current,
            completed: true,
            dateRead: current?.dateRead || toLocalDateString(),
          };
        } else if (current?.note && current.note.trim().length > 0) {
          nextChapters[key] = {
            ...current,
            completed: false,
            dateRead: undefined,
          };
        } else {
          delete nextChapters[key];
        }
        return { ...prev, chapters: nextChapters };
      });
      if (book) {
        const wasDone = Boolean(state.chapters[key]?.completed);
        notify(
          wasDone
            ? `Unmarked ${book.shortName} ${chapter}`
            : `Completed ${book.shortName} ${chapter}`
        );
      }
    },
    [commitState, notify, state.chapters]
  );

  const handleMarkMultipleComplete = useCallback(
    (items: { bookId: string; chapter: number }[]) => {
      const today = toLocalDateString();
      commitState((prev) => {
        const nextChapters = { ...prev.chapters };
        for (const item of items) {
          const key = chapterKey(item.bookId, item.chapter);
          nextChapters[key] = {
            ...nextChapters[key],
            completed: true,
            dateRead: nextChapters[key]?.dateRead || today,
          };
        }
        return { ...prev, chapters: nextChapters };
      });
      notify(`Marked ${items.length} chapter${items.length === 1 ? '' : 's'} complete`);
    },
    [commitState, notify]
  );

  const handleUpdateChapterDetails = useCallback(
    (bookId: string, chapter: number, updates: Partial<ChapterProgress>) => {
      const key = chapterKey(bookId, chapter);
      commitState((prev) => {
        const current = prev.chapters[key] ?? { completed: false };
        const merged: ChapterProgress = { ...current, ...updates };
        const nextChapters = { ...prev.chapters };
        if (merged.completed || merged.dateRead || (merged.note && merged.note.trim().length > 0)) {
          nextChapters[key] = merged;
        } else {
          delete nextChapters[key];
        }
        return { ...prev, chapters: nextChapters };
      });
    },
    [commitState]
  );

  const handleMarkBookComplete = useCallback(
    (bookId: string) => {
      const book = getBookById(bookId);
      if (!book) return;
      const today = toLocalDateString();
      commitState((prev) => {
        const nextChapters = { ...prev.chapters };
        for (let ch = 1; ch <= book.chapters; ch++) {
          const key = chapterKey(book.id, ch);
          nextChapters[key] = {
            ...nextChapters[key],
            completed: true,
            dateRead: nextChapters[key]?.dateRead || today,
          };
        }
        return { ...prev, chapters: nextChapters };
      });
      notify(`Marked all of ${book.name} complete`);
    },
    [commitState, notify]
  );

  const handleResetBook = useCallback(
    (bookId: string) => {
      const book = getBookById(bookId);
      if (!book) return;
      commitState((prev) => {
        const nextChapters = { ...prev.chapters };
        for (let ch = 1; ch <= book.chapters; ch++) {
          delete nextChapters[chapterKey(book.id, ch)];
        }
        return { ...prev, chapters: nextChapters };
      });
      notify(`Reset progress for ${book.name}`);
    },
    [commitState, notify]
  );

  const handleSetVerseAnnotation = useCallback(
    (
      key: string,
      updates: {
        toggleHighlight?: HighlightColor;
        clearHighlights?: boolean;
        highlight?: HighlightColor | null;
        highlights?: HighlightColor[];
        bookmarked?: boolean;
        note?: string | null;
        textSnapshot?: string;
      }
    ) => {
      commitState((prev) => {
        const current = prev.annotations[key];
        const currentList = getAnnotationHighlightIds(current);
        let nextList = currentList;

        if (updates.clearHighlights) {
          nextList = [];
        } else if (updates.highlights !== undefined) {
          const seen = new Set<string>();
          nextList = updates.highlights
            .map((h) => h.trim())
            .filter((h) => {
              if (!h || seen.has(h)) return false;
              seen.add(h);
              return true;
            })
            .slice(0, MAX_HIGHLIGHTS_PER_VERSE);
        } else if (updates.toggleHighlight) {
          const id = updates.toggleHighlight.trim();
          if (id) {
            if (currentList.includes(id)) {
              nextList = currentList.filter((item) => item !== id);
            } else if (currentList.length < MAX_HIGHLIGHTS_PER_VERSE) {
              nextList = [...currentList, id];
            }
          }
        } else if (updates.highlight === null) {
          nextList = [];
        } else if (updates.highlight !== undefined) {
          const id = updates.highlight.trim();
          nextList = id ? [id] : [];
        }

        const nextBookmarked =
          updates.bookmarked !== undefined ? updates.bookmarked : Boolean(current?.bookmarked);
        const nextNote =
          updates.note === null
            ? undefined
            : updates.note !== undefined
              ? updates.note.trim().slice(0, 1500) || undefined
              : current?.note;
        const nextSnapshot =
          updates.textSnapshot && updates.textSnapshot.trim().length > 0
            ? updates.textSnapshot.trim().slice(0, 600)
            : current?.textSnapshot;

        const nextAnnotations = { ...prev.annotations };
        if (nextList.length === 0 && !nextBookmarked && !nextNote) {
          delete nextAnnotations[key];
        } else {
          nextAnnotations[key] = {
            ...(nextList.length > 0 ? { highlight: nextList[0], highlights: nextList } : {}),
            bookmarked: nextBookmarked,
            ...(nextNote ? { note: nextNote } : {}),
            ...(nextSnapshot ? { textSnapshot: nextSnapshot } : {}),
            updatedAt: new Date().toISOString(),
          };
        }
        return { ...prev, annotations: nextAnnotations };
      });
    },
    [commitState]
  );

  const handleUpdateStudyProgress = useCallback(
    (next: ApostolicStudyProgress) => {
      commitState((prev) => ({
        ...prev,
        studyProgress: next,
      }));
    },
    [commitState]
  );

  const handleUpdateDevotionalProgress = useCallback(
    (next: DevotionalProgress) => {
      commitState((prev) => ({
        ...prev,
        devotionalProgress: next,
      }));
    },
    [commitState]
  );

  const handleSendFamilyCheer = useCallback(
    async (toMember: FamilyMemberProgress, kind: FamilyCheerKind, message: string) => {
      if (!cloudUser || !familyGroup) return;
      const me = familyMembers.find((m) => m.uid === cloudUser.uid);
      try {
        await sendFamilyCheer(
          familyGroup.id,
          cloudUser.uid,
          me?.displayName || activeProfile.name || cloudUser.displayName || 'Member',
          me?.color || activeProfile.color || 'emerald',
          toMember.uid,
          toMember.displayName,
          kind,
          message
        );
        notify(
          kind === 'praying'
            ? `Let ${toMember.displayName} know you're praying!`
            : `Sent encouragement to ${toMember.displayName}!`
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not send encouragement.');
      }
    },
    [cloudUser, familyGroup, familyMembers, activeProfile, notify]
  );

  const handleDeleteFamilyCheer = useCallback(
    async (cheerId: string) => {
      if (!familyGroup) return;
      try {
        await deleteFamilyCheer(familyGroup.id, cheerId);
      } catch {
        notify('Could not remove encouragement.');
      }
    },
    [familyGroup, notify]
  );

  const handleOpenHighlighterManager = useCallback(
    (applyToVerseKey?: string | null, applyTargetLabel?: string | null) => {
      setHighlighterModal({
        open: true,
        applyToVerseKey: applyToVerseKey ?? null,
        applyTargetLabel: applyTargetLabel ?? null,
      });
    },
    []
  );

  const handleSaveCustomHighlighter = useCallback(
    (hl: HighlighterDefinition, isNew: boolean) => {
      const applyKey = isNew ? highlighterModal.applyToVerseKey : null;
      const applyLabel = isNew ? highlighterModal.applyTargetLabel : null;
      commitState((prev) => {
        const existing = prev.preferences.customHighlighters ?? [];
        let nextList: HighlighterDefinition[];
        if (existing.some((item) => item.id === hl.id)) {
          nextList = existing.map((item) => (item.id === hl.id ? hl : item));
        } else {
          nextList = [...existing, hl].slice(0, MAX_CUSTOM_HIGHLIGHTERS);
        }

        let nextAnnotations = prev.annotations;
        if (applyKey) {
          const current = prev.annotations[applyKey];
          const ids = getAnnotationHighlightIds(current);
          if (!ids.includes(hl.id) && ids.length < MAX_HIGHLIGHTS_PER_VERSE) {
            const updatedIds = [...ids, hl.id];
            nextAnnotations = {
              ...prev.annotations,
              [applyKey]: {
                highlight: updatedIds[0],
                highlights: updatedIds,
                bookmarked: Boolean(current?.bookmarked),
                updatedAt: new Date().toISOString(),
              },
            };
          }
        }

        return {
          ...prev,
          preferences: {
            ...prev.preferences,
            customHighlighters: nextList,
          },
          annotations: nextAnnotations,
        };
      });
      const displayLabel = hl.name.trim() ? `"${hl.name.trim()}"` : 'highlight';
      if (applyKey && applyLabel) {
        notify(`Created & applied ${displayLabel} to ${applyLabel}`);
      } else if (isNew) {
        notify(hl.name.trim() ? `Created highlighter ${displayLabel}` : 'Created custom highlight');
      } else {
        notify(hl.name.trim() ? `Saved highlighter ${displayLabel}` : 'Saved custom highlight');
      }
    },
    [commitState, highlighterModal.applyToVerseKey, highlighterModal.applyTargetLabel, notify]
  );

  const handleDeleteCustomHighlighter = useCallback(
    (id: string) => {
      commitState((prev) => {
        const nextCustom = (prev.preferences.customHighlighters ?? []).filter(
          (item) => item.id !== id
        );
        const nextAnnotations: typeof prev.annotations = {};
        for (const [key, ann] of Object.entries(prev.annotations)) {
          const remaining = getAnnotationHighlightIds(ann).filter((item) => item !== id);
          const bookmarked = Boolean(ann.bookmarked);
          if (remaining.length > 0 || bookmarked) {
            nextAnnotations[key] = {
              ...(remaining.length > 0 ? { highlight: remaining[0], highlights: remaining } : {}),
              bookmarked,
              updatedAt: ann.updatedAt,
            };
          }
        }
        return {
          ...prev,
          preferences: {
            ...prev.preferences,
            customHighlighters: nextCustom,
          },
          annotations: nextAnnotations,
        };
      });
      notify('Deleted custom highlighter');
    },
    [commitState, notify]
  );

  const handleRemoveAnnotation = useCallback(
    (key: string) => {
      commitState((prev) => {
        const next = { ...prev.annotations };
        delete next[key];
        return { ...prev, annotations: next };
      });
      notify('Removed highlight/bookmark');
    },
    [commitState, notify]
  );

  const handleAddPrayer = useCallback(
    (input: Omit<PrayerItem, 'id' | 'createdAt' | 'status'>) => {
      const newItem: PrayerItem = {
        ...input,
        id: `pr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      commitState((prev) => ({
        ...prev,
        prayers: [newItem, ...prev.prayers],
      }));
    },
    [commitState]
  );

  const handleAddPrayerFromVerse = useCallback(
    (ref: { bookId: string; bookName: string; chapter: number; verse: number; text: string }) => {
      handleAddPrayer({
        title: `Pray through ${ref.bookName} ${ref.chapter}:${ref.verse}`,
        body: `"${ref.text}"`,
        reference: { bookId: ref.bookId, chapter: ref.chapter, verse: ref.verse },
      });
      notify(`Saved ${ref.bookName} ${ref.chapter}:${ref.verse} to Prayer Journal`);
    },
    [handleAddPrayer, notify]
  );

  const handleTogglePrayerAnswered = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        prayers: prev.prayers.map((p) => {
          if (p.id !== id) return p;
          const nextStatus = p.status === 'answered' ? 'active' : 'answered';
          return {
            ...p,
            status: nextStatus,
            answeredAt: nextStatus === 'answered' ? new Date().toISOString() : undefined,
          };
        }),
      }));
    },
    [commitState]
  );

  const handleDeletePrayer = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        prayers: prev.prayers.filter((p) => p.id !== id),
      }));
      notify('Prayer removed');
    },
    [commitState, notify]
  );

  const handleReplaceState = useCallback(
    (newState: AppState, message: string) => {
      saveLocalState(newState, activeProfileId);
      setState(newState);
      pushServerStateNow(newState, activeProfileId).catch(() => {});
      notify(message);
    },
    [activeProfileId, notify]
  );

  const handleResetAll = useCallback(() => {
    const fresh: AppState = {
      ...createInitialState(),
      preferences: {
        ...createInitialState().preferences,
        theme: state.preferences.theme,
      },
      updatedAt: new Date().toISOString(),
    };
    saveLocalState(fresh, activeProfileId);
    setState(fresh);
    fetch(apiUrl(`/api/reset?profileId=${encodeURIComponent(activeProfileId)}`), { method: 'POST' }).catch(
      () => {}
    );
    notify('Profile progress reset to defaults.');
  }, [activeProfileId, state.preferences.theme, notify]);

  // Derived metrics
  const yearlyStats = useMemo(
    () => calculateYearlyStats(state.preferences.startDate),
    [state.preferences.startDate]
  );
  const completion = useMemo(
    () => calculateCompletionStats(state.chapters),
    [state.chapters]
  );
  const streak = useMemo(
    () => calculateReadingStreak(state.chapters),
    [state.chapters]
  );
  const pace = useMemo(
    () =>
      calculatePace(
        state.preferences.plan,
        yearlyStats,
        completion.totalRead,
        state.chapters,
        state.preferences.catchUp
      ),
    [
      state.preferences.plan,
      yearlyStats,
      completion.totalRead,
      state.chapters,
      state.preferences.catchUp,
    ]
  );
  const todayAssignment = useMemo(
    () =>
      getReadingForDay(
        state.preferences.plan,
        yearlyStats,
        state.chapters,
        state.lastOpened,
        state.preferences.catchUp
      ),
    [
      state.preferences.plan,
      yearlyStats,
      state.chapters,
      state.lastOpened,
      state.preferences.catchUp,
    ]
  );

  const readerChapterKey = chapterKey(state.lastOpened.bookId, state.lastOpened.chapter);

  // Build current user's live Family Progress snapshot (no private notes/highlights included)
  const myFamilyProgress = useMemo<FamilyProgressSnapshot>(() => {
    const todayDone = todayAssignment.chapters.filter((r) => Boolean(state.chapters[r.key]?.completed)).length;
    const todayTotal = todayAssignment.chapters.length;
    const lastBook = getBookById(state.lastOpened.bookId);
    const currentPassage = lastBook ? `${lastBook.shortName} ${state.lastOpened.chapter}` : '';
    const latestDate = Object.values(state.chapters)
      .map((c) => c.dateRead || '')
      .filter(Boolean)
      .sort()
      .pop();
    return {
      chaptersRead: completion.totalRead,
      percentComplete: Math.round(completion.percentComplete * 10) / 10,
      streak: streak.currentStreak,
      todayDone,
      todayTotal,
      plan: state.preferences.plan,
      currentPassage,
      lastReadDate: latestDate || '',
    };
  }, [
    todayAssignment.chapters,
    state.chapters,
    state.lastOpened.bookId,
    state.lastOpened.chapter,
    state.preferences.plan,
    completion.totalRead,
    completion.percentComplete,
    streak.currentStreak,
  ]);

  const myFamilyMember = useMemo(
    () => (cloudUser ? familyMembers.find((m) => m.uid === cloudUser.uid) ?? null : null),
    [cloudUser, familyMembers]
  );

  // Auto-publish reading progress changes to active Family Group (1.5s debounce)
  useEffect(() => {
    if (!cloudUser || !familyGroup || !myFamilyMember) return;
    const sig = JSON.stringify({
      fid: familyGroup.id,
      r: myFamilyProgress.chaptersRead,
      p: myFamilyProgress.percentComplete,
      s: myFamilyProgress.streak,
      td: myFamilyProgress.todayDone,
      tt: myFamilyProgress.todayTotal,
      pl: myFamilyProgress.plan,
      cp: myFamilyProgress.currentPassage,
      ld: myFamilyProgress.lastReadDate,
    });
    const remoteSig = JSON.stringify({
      fid: familyGroup.id,
      r: myFamilyMember.chaptersRead,
      p: Math.round((myFamilyMember.percentComplete || 0) * 10) / 10,
      s: myFamilyMember.streak,
      td: myFamilyMember.todayDone,
      tt: myFamilyMember.todayTotal,
      pl: myFamilyMember.plan,
      cp: myFamilyMember.currentPassage || '',
      ld: myFamilyMember.lastReadDate || '',
    });
    if (sig === lastPublishedFamilySigRef.current || sig === remoteSig) {
      lastPublishedFamilySigRef.current = sig;
      return;
    }
    lastPublishedFamilySigRef.current = sig;
    scheduleFamilyProgressSync(familyGroup.id, cloudUser.uid, myFamilyMember, myFamilyProgress);
  }, [cloudUser, familyGroup, myFamilyMember, myFamilyProgress]);

  const handleCopyFamilyInvite = useCallback(
    async (code: string) => {
      try {
        await navigator.clipboard.writeText(code);
        notify(`Copied invite code ${code}`);
      } catch {
        notify(`Invite code: ${code}`);
      }
    },
    [notify]
  );

  const handleShareFamilyInvite = useCallback(
    async (familyName: string, code: string) => {
      const text = `Join my "${familyName}" group on Selah: Daily Bible Tracker!\n\nSign in with Google in Settings → Family Group and enter invite code: ${code}`;
      try {
        if (navigator.share) {
          await navigator.share({ title: `Join ${familyName} on Selah`, text });
          return;
        }
      } catch {
        // User canceled share sheet or share unavailable; fall back to clipboard
      }
      try {
        await navigator.clipboard.writeText(text);
        notify('Copied family invite message!');
      } catch {
        notify(`Invite code: ${code}`);
      }
    },
    [notify]
  );

  const handleCreateFamily = useCallback(
    async (familyName: string, displayName: string, color: ProfileColor) => {
      if (!cloudUser) return;
      setFamilyBusy(true);
      try {
        const res = await createFamilyGroup(
          cloudUser.uid,
          familyName,
          displayName,
          color,
          cloudUser.photoURL,
          myFamilyProgress
        );
        setFamilyId(res.family.id);
        setFamilyGroup(res.family);
        setFamilyMembers([res.member]);
        notify(`Created "${res.family.name}" — code ${res.family.inviteCode}`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not create family group.');
      } finally {
        setFamilyBusy(false);
      }
    },
    [cloudUser, myFamilyProgress, notify]
  );

  const handleJoinFamily = useCallback(
    async (code: string, displayName: string, color: ProfileColor) => {
      if (!cloudUser) return;
      setFamilyBusy(true);
      try {
        const res = await joinFamilyByCode(
          cloudUser.uid,
          code,
          displayName,
          color,
          cloudUser.photoURL,
          myFamilyProgress
        );
        setFamilyId(res.familyId);
        notify(`Joined "${res.familyName}"!`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not join family group.');
      } finally {
        setFamilyBusy(false);
      }
    },
    [cloudUser, myFamilyProgress, notify]
  );

  const handleUpdateMyFamilyProfile = useCallback(
    async (displayName: string, color: ProfileColor) => {
      if (!cloudUser || !familyGroup) return;
      setFamilyBusy(true);
      try {
        await updateMyFamilyProfile(familyGroup.id, cloudUser.uid, displayName, color);
        notify('Family profile updated.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not update family profile.');
      } finally {
        setFamilyBusy(false);
      }
    },
    [cloudUser, familyGroup, notify]
  );

  const handleRegenerateFamilyCode = useCallback(async () => {
    if (!cloudUser || !familyGroup) return;
    setFamilyBusy(true);
    try {
      const nextCode = await regenerateFamilyInviteCode(
        familyGroup.id,
        cloudUser.uid,
        familyGroup.inviteCode,
        familyGroup.name
      );
      notify(`New invite code: ${nextCode}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not regenerate invite code.');
    } finally {
      setFamilyBusy(false);
    }
  }, [cloudUser, familyGroup, notify]);

  const handleRemoveFamilyMember = useCallback(
    async (targetUid: string) => {
      if (!familyGroup) return;
      setFamilyBusy(true);
      try {
        await removeFamilyMember(familyGroup.id, targetUid);
        notify('Removed member from family group.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not remove member.');
      } finally {
        setFamilyBusy(false);
      }
    },
    [familyGroup, notify]
  );

  const handleLeaveFamily = useCallback(async () => {
    if (!cloudUser || !familyGroup) return;
    setFamilyBusy(true);
    try {
      await leaveFamilyGroup(familyGroup.id, cloudUser.uid);
      setFamilyId(null);
      setFamilyGroup(null);
      setFamilyMembers([]);
      setFamilyPrayers([]);
      lastPublishedFamilySigRef.current = '';
      notify('Left family group. Your personal progress is safe.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not leave family group.');
    } finally {
      setFamilyBusy(false);
    }
  }, [cloudUser, familyGroup, notify]);

  const handleDeleteFamily = useCallback(async () => {
    if (!cloudUser || !familyGroup) return;
    setFamilyBusy(true);
    try {
      await deleteFamilyGroup(
        familyGroup.id,
        cloudUser.uid,
        familyGroup.inviteCode,
        familyGroup.memberUids
      );
      setFamilyId(null);
      setFamilyGroup(null);
      setFamilyMembers([]);
      setFamilyPrayers([]);
      lastPublishedFamilySigRef.current = '';
      notify('Deleted family group. Everyone’s personal progress stays safe.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete family group.');
    } finally {
      setFamilyBusy(false);
    }
  }, [cloudUser, familyGroup, notify]);

  const handleAddFamilyPrayer = useCallback(
    async (prayer: { title: string; body: string }) => {
      if (!cloudUser || !familyGroup) return;
      try {
        await addFamilyPrayer(
          familyGroup.id,
          cloudUser.uid,
          myFamilyMember?.displayName || cloudUser.displayName || 'Member',
          myFamilyMember?.color || 'emerald',
          prayer
        );
        notify('Shared prayer with family!');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not share prayer.');
      }
    },
    [cloudUser, familyGroup, myFamilyMember, notify]
  );

  const handleToggleFamilyPrayerAnswered = useCallback(
    async (prayer: FamilyPrayerItem) => {
      if (!familyGroup) return;
      try {
        await toggleFamilyPrayerAnswered(familyGroup.id, prayer);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not update prayer.');
      }
    },
    [familyGroup, notify]
  );

  const handleToggleFamilyPrayerPrayed = useCallback(
    async (prayer: FamilyPrayerItem) => {
      if (!cloudUser || !familyGroup) return;
      try {
        await toggleFamilyPrayerPrayed(familyGroup.id, prayer, cloudUser.uid);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not update prayed status.');
      }
    },
    [cloudUser, familyGroup, notify]
  );

  const handleDeleteFamilyPrayer = useCallback(
    async (prayerId: string) => {
      if (!familyGroup) return;
      try {
        await deleteFamilyPrayer(familyGroup.id, prayerId);
        notify('Shared prayer removed.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not delete shared prayer.');
      }
    },
    [familyGroup, notify]
  );

  const handleOpenFamilyPrayers = useCallback(() => {
    setPendingStudyTab({ tab: 'prayers', prayerScope: 'family', nonce: Date.now() });
    setActiveView('study');
  }, []);

  const handleOpenStudies = useCallback(() => {
    setPendingStudyTab({ tab: 'studies', nonce: Date.now() });
    setActiveView('study');
  }, []);

  const handleOpenDevotional = useCallback(() => {
    setPendingStudyTab({ tab: 'devotional', nonce: Date.now() });
    setActiveView('study');
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 transition-colors pt-safe">
      <Navigation
        activeView={activeView}
        onSelectView={(v) => {
          setFocusVerse(null);
          setActiveView(v);
        }}
        theme={state.preferences.theme}
        onToggleTheme={toggleTheme}
        totalRead={completion.totalRead}
        totalChapters={completion.totalChapters}
        percentComplete={completion.percentComplete}
        streak={streak.currentStreak}
        activeProfile={activeProfile}
        cloudUser={cloudUser}
        cloudSyncStatus={cloudSyncStatus}
      />

      <div className="md:pl-64 pb-20 md:pb-0">
        {/* Non-intrusive Update Banner */}
        {(updateState.status === 'available' ||
          updateState.status === 'downloading' ||
          updateState.status === 'ready') &&
          updateState.version &&
          dismissedUpdateVer !== updateState.version && (
            <div className="sticky top-0 z-30 px-4 py-2 bg-sky-600 dark:bg-sky-500/20 border-b border-sky-500/30 text-white dark:text-sky-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium">
                {updateState.status === 'ready'
                  ? `Update v${updateState.version} is ready to install!`
                  : updateState.status === 'downloading'
                    ? `Downloading update v${updateState.version}… ${updateState.percent}%`
                    : `Daily Bible Reading v${updateState.version} is available!`}
              </span>
              <div className="flex items-center gap-2">
                {updateState.status === 'ready' ? (
                  <button
                    type="button"
                    onClick={handleInstallUpdate}
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                  >
                    Restart &amp; Install
                  </button>
                ) : updateState.status === 'available' ? (
                  <button
                    type="button"
                    onClick={handleDownloadUpdate}
                    className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 dark:bg-sky-500 dark:hover:bg-sky-400 text-white font-semibold"
                  >
                    Update
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setDismissedUpdateVer(updateState.version)}
                  className="px-2 py-1 opacity-80 hover:opacity-100"
                >
                  Later
                </button>
              </div>
            </div>
          )}

        {activeView === 'dashboard' && (
          <Dashboard
            preferences={effectivePreferences}
            yearlyStats={yearlyStats}
            completion={completion}
            streak={streak}
            pace={pace}
            todayAssignment={todayAssignment}
            chapters={state.chapters}
            annotations={state.annotations}
            lastOpened={state.lastOpened}
            activeProfile={activeProfile}
            activeProfileId={activeProfileId}
            devotionalProgress={state.devotionalProgress}
            onUpdateDevotionalProgress={handleUpdateDevotionalProgress}
            onOpenDevotional={handleOpenDevotional}
            onOpenChapter={handleOpenChapter}
            onToggleChapter={handleToggleChapter}
            onMarkMultipleComplete={handleMarkMultipleComplete}
            onChangeStartDate={(startDate) => updatePreferences({ startDate })}
            onUpdateCatchUp={(mode) => updatePreferences({ catchUp: { mode } })}
            onOpenBooks={() => setActiveView('books')}
            onOpenVerseCard={setVerseCardTarget}
            onToggleTheme={toggleTheme}
            onNotify={notify}
            cloudUser={cloudUser}
            familyGroup={familyGroup}
            familyMembers={familyMembers}
            familyPrayers={familyPrayers}
            familyCheers={familyCheers}
            onSendFamilyCheer={handleSendFamilyCheer}
            onDeleteFamilyCheer={handleDeleteFamilyCheer}
            onOpenSettings={() => setActiveView('settings')}
            onOpenFamilyPrayers={handleOpenFamilyPrayers}
            onCopyFamilyInvite={handleCopyFamilyInvite}
            completedStudiesCount={completedStudiesCount}
            totalStudiesCount={TOTAL_APOSTOLIC_LESSONS}
            onOpenStudies={handleOpenStudies}
          />
        )}

        {activeView === 'books' && (
          <BookTracker
            chapters={state.chapters}
            onOpenChapter={handleOpenChapter}
            onToggleChapter={handleToggleChapter}
            onUpdateChapterDetails={handleUpdateChapterDetails}
            onMarkBookComplete={handleMarkBookComplete}
            onResetBook={handleResetBook}
          />
        )}

        {activeView === 'reader' && (
          <Reader
            bookId={state.lastOpened.bookId}
            chapter={state.lastOpened.chapter}
            focusVerse={focusVerse}
            preferences={effectivePreferences}
            availableTranslations={availableTranslations}
            chapterProgress={state.chapters[readerChapterKey] ?? { completed: false }}
            annotations={state.annotations}
            onNavigateChapter={(b, c, v) => {
              setFocusVerse(v ?? null);
              commitState((prev) => ({ ...prev, lastOpened: { bookId: b, chapter: c } }));
            }}
            onBack={() => {
              setFocusVerse(null);
              setActiveView(previousView === 'reader' ? 'dashboard' : previousView);
            }}
            onOpenSettings={() => setActiveView('settings')}
            onUpdatePreferences={updatePreferences}
            onToggleChapterComplete={handleToggleChapter}
            onUpdateChapterDetails={handleUpdateChapterDetails}
            onSetVerseAnnotation={handleSetVerseAnnotation}
            onOpenHighlighterManager={handleOpenHighlighterManager}
            onAddPrayerFromVerse={handleAddPrayerFromVerse}
            onOpenVerseCard={setVerseCardTarget}
            onSearchWord={handleSearchWord}
            onNotify={notify}
          />
        )}

        {activeView === 'study' && (
          <StudyHub
            preferences={effectivePreferences}
            availableTranslations={availableTranslations}
            chapters={state.chapters}
            annotations={state.annotations}
            prayers={state.prayers}
            initialSearch={pendingStudySearch}
            onOpenPassage={(b, c, v) => handleOpenChapter(b, c, v ?? null)}
            onUpdateChapterNote={(b, c, note) => handleUpdateChapterDetails(b, c, { note })}
            onSetVerseAnnotation={handleSetVerseAnnotation}
            onOpenHighlighterManager={() => handleOpenHighlighterManager()}
            onRemoveAnnotation={handleRemoveAnnotation}
            onAddPrayer={handleAddPrayer}
            onTogglePrayerAnswered={handleTogglePrayerAnswered}
            onDeletePrayer={handleDeletePrayer}
            onNotify={notify}
            cloudUser={cloudUser}
            familyGroup={familyGroup}
            familyMembers={familyMembers}
            familyPrayers={familyPrayers}
            initialStudyTab={pendingStudyTab}
            onAddFamilyPrayer={handleAddFamilyPrayer}
            onToggleFamilyPrayerAnswered={handleToggleFamilyPrayerAnswered}
            onToggleFamilyPrayerPrayed={handleToggleFamilyPrayerPrayed}
            onDeleteFamilyPrayer={handleDeleteFamilyPrayer}
            activeProfileId={activeProfileId}
            studyProgress={state.studyProgress}
            onUpdateStudyProgress={handleUpdateStudyProgress}
            devotionalProgress={state.devotionalProgress}
            onUpdateDevotionalProgress={handleUpdateDevotionalProgress}
            onStudyProgressChange={setCompletedStudiesCount}
            yearlyStats={yearlyStats}
            lastOpened={state.lastOpened}
          />
        )}

        {activeView === 'settings' && (
          <Settings
            state={{ ...state, preferences: effectivePreferences }}
            activeProfile={activeProfile}
            availableTranslations={availableTranslations}
            updateState={updateState}
            onCheckUpdates={handleCheckUpdates}
            onDownloadUpdate={handleDownloadUpdate}
            onInstallUpdate={handleInstallUpdate}
            onRenameProfile={handleRenameProfile}
            onUpdatePreferences={updatePreferences}
            onOpenHighlighterManager={() => handleOpenHighlighterManager()}
            onReplaceState={handleReplaceState}
            onResetAll={handleResetAll}
            onNotify={notify}
            cloudUser={cloudUser}
            cloudSyncStatus={cloudSyncStatus}
            cloudBusy={cloudBusy}
            onGoogleSignIn={handleGoogleSignIn}
            onGoogleSignOut={handleGoogleSignOut}
            onSyncCloudNow={handleSyncCloudNow}
            onDeleteCloudData={handleDeleteCloudData}
            familyGroup={familyGroup}
            familyMembers={familyMembers}
            familyPrayers={familyPrayers}
            familyBusy={familyBusy}
            onCreateFamily={handleCreateFamily}
            onJoinFamily={handleJoinFamily}
            onUpdateMyFamilyProfile={handleUpdateMyFamilyProfile}
            onRegenerateFamilyCode={handleRegenerateFamilyCode}
            onRemoveFamilyMember={handleRemoveFamilyMember}
            onLeaveFamily={handleLeaveFamily}
            onDeleteFamily={handleDeleteFamily}
            onCopyFamilyInvite={handleCopyFamilyInvite}
            onShareFamilyInvite={handleShareFamilyInvite}
          />
        )}
      </div>

      {verseCardTarget && (
        <VerseCardModal
          target={verseCardTarget}
          onClose={() => setVerseCardTarget(null)}
          onNotify={notify}
        />
      )}

      {highlighterModal.open && (
        <HighlighterManagerModal
          customHighlighters={state.preferences.customHighlighters ?? []}
          annotations={state.annotations}
          theme={state.preferences.theme}
          applyTargetLabel={highlighterModal.applyTargetLabel}
          onSaveHighlighter={handleSaveCustomHighlighter}
          onDeleteHighlighter={handleDeleteCustomHighlighter}
          onClose={() => setHighlighterModal({ open: false })}
        />
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-xl pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
