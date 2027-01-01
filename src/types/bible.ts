export type TranslationCode =
  | 'KJV'
  | 'NKJV'
  | 'ESV'
  | 'CSB'
  | 'NASB'
  | 'BSB'
  | 'WEB'
  | 'ASV'
  | 'NET';

export type ReadingPlanId =
  | 'canonical'
  | 'blended'
  | 'mcheyne'
  | 'chronological'
  | 'characters'
  | 'nt90'
  | 'psalms_proverbs'
  | 'custom';

export type ProfileColor = 'emerald' | 'sky' | 'amber' | 'indigo' | 'rose';

export interface ProfileSummary {
  id: string;
  name: string;
  color: ProfileColor;
  createdAt: string;
  chaptersRead?: number;
  plan?: ReadingPlanId;
}

export interface PrayerItem {
  id: string;
  title: string;
  body: string;
  reference?: {
    bookId: string;
    chapter: number;
    verse?: number;
  };
  status: 'active' | 'answered';
  createdAt: string;
  answeredAt?: string;
}

export interface CatchUpConfig {
  mode: 'none' | 'rebalance';
  targetEndDate?: string;
}

export interface SearchHit {
  bookId: string;
  bookName: string;
  chapter: number;
  verse?: number;
  reference: string;
  text: string;
  translation: TranslationCode;
}

export type Testament = 'OT' | 'NT';

export type HighlightColor = string;

export interface HighlighterDefinition {
  id: string;
  /** Optional label (empty string for pure color-only highlights, up to 40 chars). */
  name: string;
  color: string; // #rrggbb
}

export type FontFamily = 'serif' | 'sans';

export type FontSize = 'sm' | 'md' | 'lg' | 'xl';

export type AppView = 'dashboard' | 'books' | 'reader' | 'study' | 'settings';

export type CompareLayout = 'split' | 'interleaved';

export interface BibleBook {
  id: string; // USFM 3-letter code (e.g., 'GEN', 'JHN')
  name: string;
  shortName: string;
  aliases: string[];
  testament: Testament;
  category: string;
  chapters: number;
  order: number;
}

export interface ChapterRef {
  bookId: string;
  bookName: string;
  chapter: number;
  testament: Testament;
  key: string;
}

export interface ChapterProgress {
  completed: boolean;
  dateRead?: string; // YYYY-MM-DD (local date)
  note?: string;
}

export interface VerseAnnotation {
  highlight?: HighlightColor;
  highlights?: HighlightColor[];
  bookmarked?: boolean;
  note?: string;
  textSnapshot?: string;
  updatedAt: string;
}

export interface ReminderConfig {
  enabled: boolean;
  time: string; // HH:MM (24h, e.g. '07:30')
  eveningNudge: boolean;
  eveningTime: string; // HH:MM (24h, e.g. '20:30')
}

export interface DevotionalProgress {
  readKeys: Record<string, string>;
  notes: Record<string, string>;
}

export interface ApiKeyConfig {
  esvApiKey: string;
  apiBibleKey: string;
  apiBibleNkjvId: string;
  apiBibleCsbId: string;
  apiBibleNasbId: string;
  apiBibleBsbId: string;
  apiBibleWebId: string;
  apiBibleAsvId: string;
  apiBibleKjvId: string;
}

export interface AppPreferences {
  theme: 'dark' | 'light';
  startDate: string; // YYYY-MM-DD
  plan: ReadingPlanId;
  translation: TranslationCode;
  compareEnabled: boolean;
  compareTranslation: TranslationCode;
  compareLayout: CompareLayout;
  fontFamily: FontFamily;
  fontSize: FontSize;
  strongsEnabled?: boolean;
  redLettersEnabled?: boolean;
  customHighlighters?: HighlighterDefinition[];
  reminders?: ReminderConfig;
  catchUp: CatchUpConfig;
  apiKeys: ApiKeyConfig;
}

export interface AppState {
  version: number;
  updatedAt: string;
  preferences: AppPreferences;
  chapters: Record<string, ChapterProgress>;
  annotations: Record<string, VerseAnnotation>;
  prayers: PrayerItem[];
  studyProgress?: ApostolicStudyProgress;
  devotionalProgress?: DevotionalProgress;
  lastOpened: {
    bookId: string;
    chapter: number;
  };
}

export interface VerseSegment {
  text: string;
  wordsOfJesus?: boolean;
}

export interface BibleVerse {
  verse: number;
  text: string;
  segments?: VerseSegment[];
}

export interface ChapterContent {
  translation: TranslationCode;
  bookId: string;
  bookName: string;
  chapter: number;
  reference: string;
  verses: BibleVerse[];
  source: 'api' | 'cache' | 'bundled' | 'needs-key' | 'offline';
  copyright?: string;
  message?: string;
  fetchedAt: string;
}

export interface ServerApiStatus {
  available: boolean;
  esvConfigured: boolean;
  apiBibleConfigured: boolean;
  nkjvIdConfigured: boolean;
  csbIdConfigured: boolean;
  nasbIdConfigured: boolean;
  bsbIdConfigured: boolean;
  webIdConfigured: boolean;
  asvIdConfigured: boolean;
  kjvIdConfigured: boolean;
}

export interface TranslationMeta {
  code: TranslationCode;
  name: string;
  shortDesc: string;
  requiresKey: boolean;
  providerLabel: string;
  setupHint: string;
}

export interface StrongsToken {
  text: string;
  strongs: string[];
  isWord: boolean;
}

export interface StrongsVerseData {
  verse: number;
  rawText: string;
  tokens: StrongsToken[];
}

export interface StrongsChapterData {
  translation: 'KJV' | 'ASV';
  bookId: string;
  chapter: number;
  testament: Testament;
  verses: StrongsVerseData[];
  fetchedAt: string;
}

export interface StrongsOutlineItem {
  level: number;
  text: string;
}

export interface StrongsEntry {
  code: string;
  testament: Testament;
  language: 'Hebrew' | 'Greek';
  lexeme: string;
  transliteration: string;
  pronunciation: string;
  shortDefinition: string;
  partOfSpeech: string;
  origin: string;
  relatedCodes: string[];
  strongsSummary: string;
  outline: StrongsOutlineItem[];
  rawFallback?: string;
}

export interface FamilyGroup {
  id: string;
  name: string;
  ownerUid: string;
  inviteCode: string;
  memberUids: string[];
  createdAt: string;
  updatedAt: string;
}

export interface FamilyProgressSnapshot {
  chaptersRead: number;
  percentComplete: number;
  streak: number;
  todayDone: number;
  todayTotal: number;
  plan: ReadingPlanId;
  currentPassage?: string;
  lastReadDate?: string;
}

export interface FamilyMemberProgress extends FamilyProgressSnapshot {
  uid: string;
  displayName: string;
  color: ProfileColor;
  photoURL?: string;
  joinedAt: string;
  updatedAt: string;
}

export interface FamilyPrayerItem {
  id: string;
  authorUid: string;
  authorName: string;
  authorColor: ProfileColor;
  title: string;
  body: string;
  reference?: {
    bookId: string;
    chapter: number;
    verse?: number;
  };
  status: 'active' | 'answered';
  prayedBy: string[];
  createdAt: string;
  answeredAt?: string;
  updatedAt: string;
}

export type FamilyCheerKind = 'cheer' | 'praying' | 'milestone';

export interface FamilyCheerItem {
  id: string;
  fromUid: string;
  fromName: string;
  fromColor: ProfileColor;
  toUid: string;
  toName: string;
  kind: FamilyCheerKind;
  message: string;
  createdAt: string;
}

export type ApostolicStudyAccent = 'emerald' | 'sky' | 'amber' | 'rose' | 'indigo';

export interface StudyVerseRef {
  bookId: string;
  chapter: number;
  verse: number;
  endVerse?: number;
  label: string;
  takeaway: string;
}

export interface StudyStrongsLink {
  code: string;
  word: string;
  note: string;
}

export interface ApostolicLessonPoint {
  heading: string;
  explanation: string;
  keyInsight?: string;
  verses: StudyVerseRef[];
}

export interface ApostolicLesson {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  keyVerse: StudyVerseRef;
  overview: string;
  points: ApostolicLessonPoint[];
  commonQuestion?: {
    question: string;
    answer: string;
  };
  lifeApplication?: string;
  strongsWords: StudyStrongsLink[];
  reflectionQuestions: string[];
  prayerFocus: string;
}

export interface ApostolicStudySeries {
  id: string;
  title: string;
  shortTitle: string;
  badge: string;
  accent: ApostolicStudyAccent;
  description: string;
  estimatedMinutes: number;
  lessons: ApostolicLesson[];
}

export interface JesusTitleComparison {
  title: string;
  otRef: StudyVerseRef;
  ntRef: StudyVerseRef;
  summary: string;
}

export interface ScriptureChainTopic {
  id: string;
  title: string;
  description: string;
  refs: StudyVerseRef[];
}

export interface ApostolicStudyProgress {
  completedLessons: Record<string, string>;
  notes: Record<string, string>;
}
