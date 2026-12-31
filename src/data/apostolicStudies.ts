import type {
  ApostolicStudyProgress,
  ApostolicStudySeries,
  JesusTitleComparison,
  ScriptureChainTopic,
} from '../types/bible';
import {
  COMMON_QUESTIONS_SERIES,
  HOLINESS_SERIES,
  PRAYER_FASTING_SERIES,
} from './studies/apologeticsAndLiving';
import {
  HOLY_GHOST_SERIES,
  NEW_BIRTH_SERIES,
} from './studies/holyGhostAndNewBirth';
import {
  BAPTISM_SERIES,
  ONENESS_SERIES,
} from './studies/onenessAndBaptism';

const PROGRESS_KEY_PREFIX = 'dbr_apostolic_studies_v1:';

export const APOSTOLIC_STUDY_SERIES: ApostolicStudySeries[] = [
  ONENESS_SERIES,
  BAPTISM_SERIES,
  HOLY_GHOST_SERIES,
  NEW_BIRTH_SERIES,
  COMMON_QUESTIONS_SERIES,
  HOLINESS_SERIES,
  PRAYER_FASTING_SERIES,
];

// =========================================================================
// OT -> NT TITLES OF JESUS COMPARISON CHART (10 Rows)
// =========================================================================
export const JESUS_TITLES_COMPARISON: JesusTitleComparison[] = [
  {
    title: 'Creator',
    otRef: { bookId: 'ISA', chapter: 44, verse: 24, label: 'Isaiah 44:24', takeaway: 'YHWH stretched out the heavens alone.' },
    ntRef: { bookId: 'JHN', chapter: 1, verse: 3, label: 'John 1:3', takeaway: 'All things were made by Him (Jesus).' },
    summary: 'The Old Testament says God created alone; the New Testament says Jesus made all things.',
  },
  {
    title: 'Savior',
    otRef: { bookId: 'ISA', chapter: 43, verse: 11, label: 'Isaiah 43:11', takeaway: 'Beside the LORD there is no savior.' },
    ntRef: { bookId: 'LUK', chapter: 2, verse: 11, label: 'Luke 2:11', takeaway: 'Born this day a Savior, Christ the Lord.' },
    summary: 'There is only one Savior—YHWH Himself revealed in flesh as Jesus.',
  },
  {
    title: 'First & Last',
    otRef: { bookId: 'ISA', chapter: 44, verse: 6, label: 'Isaiah 44:6', takeaway: 'YHWH: "I am the first, and I am the last."' },
    ntRef: { bookId: 'REV', chapter: 1, verse: 17, endVerse: 18, label: 'Rev 1:17–18', takeaway: 'Jesus: "I am the first and the last."' },
    summary: 'A title belonging exclusively to the one eternal God is spoken directly by the risen Jesus.',
  },
  {
    title: 'Shepherd',
    otRef: { bookId: 'PSA', chapter: 23, verse: 1, label: 'Psalm 23:1', takeaway: 'The LORD is my shepherd.' },
    ntRef: { bookId: 'JHN', chapter: 10, verse: 11, label: 'John 10:11', takeaway: 'Jesus: "I am the good shepherd."' },
    summary: 'The faithful Shepherd of Israel came in person to lay down His life for the sheep.',
  },
  {
    title: 'Rock',
    otRef: { bookId: 'ISA', chapter: 44, verse: 8, label: 'Isaiah 44:8', takeaway: '"Is there a God beside me?… I know not any [Rock]."' },
    ntRef: { bookId: '1CO', chapter: 10, verse: 4, label: '1 Cor 10:4', takeaway: 'And that spiritual Rock was Christ.' },
    summary: 'Paul explicitly identifies the Rock of the Old Testament wilderness as Jesus Christ.',
  },
  {
    title: 'Light',
    otRef: { bookId: 'PSA', chapter: 27, verse: 1, label: 'Psalm 27:1', takeaway: 'The LORD is my light and my salvation.' },
    ntRef: { bookId: 'JHN', chapter: 8, verse: 12, label: 'John 8:12', takeaway: 'Jesus: "I am the light of the world."' },
    summary: 'The light of God’s presence shines unmistakably in the face of Jesus Christ.',
  },
  {
    title: 'Judge',
    otRef: { bookId: 'JOL', chapter: 3, verse: 12, label: 'Joel 3:12', takeaway: 'The LORD will sit to judge all nations.' },
    ntRef: { bookId: '2TI', chapter: 4, verse: 1, label: '2 Tim 4:1', takeaway: 'The Lord Jesus Christ shall judge the quick and the dead.' },
    summary: 'Every soul will stand before the judgment seat of Christ.',
  },
  {
    title: 'Forgiver of Sins',
    otRef: { bookId: 'ISA', chapter: 43, verse: 25, label: 'Isaiah 43:25', takeaway: 'I, even I, blot out thy transgressions.' },
    ntRef: { bookId: 'MRK', chapter: 2, verse: 5, endVerse: 7, label: 'Mark 2:5–7', takeaway: 'Jesus forgives sins directly—something only God can do.' },
    summary: 'Only God can forgive sins—and Jesus forgave sins by His own sovereign authority.',
  },
  {
    title: 'The Great "I AM"',
    otRef: { bookId: 'EXO', chapter: 3, verse: 14, label: 'Exodus 3:14', takeaway: 'God revealed His eternal name: "I AM THAT I AM."' },
    ntRef: { bookId: 'JHN', chapter: 8, verse: 58, label: 'John 8:58', takeaway: 'Jesus declared, "Before Abraham was, I am."' },
    summary: 'Jesus claimed the timeless, self-existent covenant identity of God at the burning bush.',
  },
  {
    title: 'Mighty God & Everlasting Father',
    otRef: { bookId: 'ISA', chapter: 9, verse: 6, label: 'Isaiah 9:6', takeaway: 'The child born is called The mighty God, The everlasting Father.' },
    ntRef: { bookId: 'TIT', chapter: 2, verse: 13, label: 'Titus 2:13', takeaway: 'Looking for the appearing of "the great God and our Saviour Jesus Christ."' },
    summary: 'Old Testament prophecy and New Testament hope both proclaim Jesus as the Great God and Savior.',
  },
];

// =========================================================================
// QUICK SCRIPTURE CHAIN REFERENCE (8 Topics)
// =========================================================================
export const SCRIPTURE_CHAIN_TOPICS: ScriptureChainTopic[] = [
  {
    id: 'chain-oneness',
    title: 'Oneness of God',
    description: 'Core verses affirming one undivided God.',
    refs: [
      { bookId: 'DEU', chapter: 6, verse: 4, label: 'Deut 6:4', takeaway: 'The LORD our God is one LORD.' },
      { bookId: 'ISA', chapter: 43, verse: 10, endVerse: 11, label: 'Isa 43:10–11', takeaway: 'Beside Me there is no savior.' },
      { bookId: 'ISA', chapter: 44, verse: 6, endVerse: 8, label: 'Isa 44:6–8', takeaway: 'First & Last; no other God.' },
      { bookId: 'ISA', chapter: 45, verse: 5, label: 'Isa 45:5', takeaway: 'There is none else.' },
      { bookId: 'ZEC', chapter: 14, verse: 9, label: 'Zech 14:9', takeaway: 'One LORD and His name one.' },
      { bookId: 'MRK', chapter: 12, verse: 29, label: 'Mark 12:29', takeaway: 'Jesus confirms the Shema.' },
      { bookId: 'EPH', chapter: 4, verse: 5, endVerse: 6, label: 'Eph 4:5–6', takeaway: 'One Lord, one faith, one baptism.' },
    ],
  },
  {
    id: 'chain-deity',
    title: 'Deity of Jesus',
    description: 'Proof that God was manifest in flesh as Jesus Christ.',
    refs: [
      { bookId: 'ISA', chapter: 9, verse: 6, label: 'Isa 9:6', takeaway: 'Mighty God, Everlasting Father.' },
      { bookId: 'MAT', chapter: 1, verse: 23, label: 'Matt 1:23', takeaway: 'Immanuel — God with us.' },
      { bookId: 'JHN', chapter: 1, verse: 14, label: 'John 1:14', takeaway: 'The Word was made flesh.' },
      { bookId: 'JHN', chapter: 14, verse: 9, label: 'John 14:9', takeaway: 'Seen Me, seen the Father.' },
      { bookId: 'COL', chapter: 2, verse: 9, label: 'Col 2:9', takeaway: 'All fullness of the Godhead bodily.' },
      { bookId: '1TI', chapter: 3, verse: 16, label: '1 Tim 3:16', takeaway: 'God was manifest in the flesh.' },
      { bookId: 'REV', chapter: 1, verse: 8, label: 'Rev 1:8', takeaway: 'Alpha & Omega, the Almighty.' },
    ],
  },
  {
    id: 'chain-baptism',
    title: "Jesus' Name Baptism",
    description: 'Every Acts account plus the meaning of immersion.',
    refs: [
      { bookId: 'MAT', chapter: 28, verse: 19, label: 'Matt 28:19', takeaway: 'Singular "in the name."' },
      { bookId: 'ACT', chapter: 2, verse: 38, label: 'Acts 2:38', takeaway: 'Baptized in Jesus’ name (Jews).' },
      { bookId: 'ACT', chapter: 8, verse: 16, label: 'Acts 8:16', takeaway: 'In the name of the Lord Jesus (Samaritans).' },
      { bookId: 'ACT', chapter: 10, verse: 48, label: 'Acts 10:48', takeaway: 'In the name of the Lord (Gentiles).' },
      { bookId: 'ACT', chapter: 19, verse: 5, label: 'Acts 19:5', takeaway: 'Rebaptized in Jesus’ name (Ephesus).' },
      { bookId: 'ACT', chapter: 22, verse: 16, label: 'Acts 22:16', takeaway: 'Wash away sins calling on His name.' },
      { bookId: 'ROM', chapter: 6, verse: 4, label: 'Rom 6:4', takeaway: 'Buried with Him by baptism.' },
    ],
  },
  {
    id: 'chain-hg',
    title: 'Infilling of the Holy Ghost',
    description: 'Promise, tongues evidence, and daily Spirit-filled living.',
    refs: [
      { bookId: 'ISA', chapter: 28, verse: 11, endVerse: 12, label: 'Isa 28:11–12', takeaway: 'Another tongue bringing rest.' },
      { bookId: 'JOL', chapter: 2, verse: 28, label: 'Joel 2:28', takeaway: 'Pour out My Spirit on all flesh.' },
      { bookId: 'ACT', chapter: 1, verse: 8, label: 'Acts 1:8', takeaway: 'Power to be witnesses.' },
      { bookId: 'ACT', chapter: 2, verse: 4, label: 'Acts 2:4', takeaway: 'All spoke with other tongues.' },
      { bookId: 'ACT', chapter: 2, verse: 39, label: 'Acts 2:39', takeaway: 'Promise for every generation.' },
      { bookId: 'ACT', chapter: 10, verse: 46, label: 'Acts 10:46', takeaway: 'Heard them speak with tongues.' },
      { bookId: 'ACT', chapter: 19, verse: 6, label: 'Acts 19:6', takeaway: 'Spake with tongues and prophesied.' },
    ],
  },
  {
    id: 'chain-newbirth',
    title: 'Repentance & New Birth',
    description: 'From turning to God to enduring faithfully in grace.',
    refs: [
      { bookId: 'LUK', chapter: 13, verse: 3, label: 'Luke 13:3', takeaway: 'Except ye repent, ye perish.' },
      { bookId: 'JHN', chapter: 3, verse: 5, label: 'John 3:5', takeaway: 'Born of water and of the Spirit.' },
      { bookId: 'ACT', chapter: 3, verse: 19, label: 'Acts 3:19', takeaway: 'Repent and be converted.' },
      { bookId: 'ACT', chapter: 4, verse: 12, label: 'Acts 4:12', takeaway: 'No other saving name.' },
      { bookId: 'TIT', chapter: 3, verse: 5, label: 'Titus 3:5', takeaway: 'Washing of regeneration & renewing.' },
      { bookId: 'ROM', chapter: 8, verse: 1, label: 'Rom 8:1', takeaway: 'No condemnation in Christ.' },
    ],
  },
  {
    id: 'chain-holiness',
    title: 'Holiness & Separation',
    description: 'Consecrated living in heart, speech, conduct, and love.',
    refs: [
      { bookId: '1PE', chapter: 1, verse: 15, endVerse: 16, label: '1 Pet 1:15–16', takeaway: 'Be ye holy, for I am holy.' },
      { bookId: 'HEB', chapter: 12, verse: 14, label: 'Heb 12:14', takeaway: 'Follow peace and holiness.' },
      { bookId: '2CO', chapter: 6, verse: 17, endVerse: 18, label: '2 Cor 6:17–18', takeaway: 'Separated unto God as children.' },
      { bookId: 'ROM', chapter: 12, verse: 1, endVerse: 2, label: 'Rom 12:1–2', takeaway: 'Renewing of your mind.' },
      { bookId: 'PHP', chapter: 4, verse: 8, label: 'Phil 4:8', takeaway: 'Think on pure and lovely things.' },
      { bookId: 'JHN', chapter: 13, verse: 35, label: 'John 13:35', takeaway: 'Known by love one to another.' },
    ],
  },
  {
    id: 'chain-prayer',
    title: 'Prayer & Fasting',
    description: 'Prevailing communion, humility, and seeking God.',
    refs: [
      { bookId: 'MAT', chapter: 6, verse: 9, endVerse: 13, label: 'Matt 6:9–13', takeaway: 'The Lord’s model prayer.' },
      { bookId: 'MAT', chapter: 6, verse: 16, endVerse: 18, label: 'Matt 6:16–18', takeaway: 'Fast quietly before God.' },
      { bookId: 'ISA', chapter: 58, verse: 6, label: 'Isa 58:6', takeaway: 'The fast that breaks bondage.' },
      { bookId: 'JAS', chapter: 5, verse: 16, label: 'Jas 5:16', takeaway: 'Fervent prayer availeth much.' },
      { bookId: 'PHP', chapter: 4, verse: 6, endVerse: 7, label: 'Phil 4:6–7', takeaway: 'Peace that guards the heart.' },
      { bookId: 'ACT', chapter: 13, verse: 2, endVerse: 3, label: 'Acts 13:2–3', takeaway: 'Direction through fasting & prayer.' },
    ],
  },
  {
    id: 'chain-healing',
    title: 'Healing & Authority in Jesus’ Name',
    description: 'Faith, deliverance, and bold prayer in the Name.',
    refs: [
      { bookId: 'ISA', chapter: 53, verse: 5, label: 'Isa 53:5', takeaway: 'By His stripes we are healed.' },
      { bookId: 'MRK', chapter: 16, verse: 17, endVerse: 18, label: 'Mark 16:17–18', takeaway: 'Lay hands on the sick in His name.' },
      { bookId: 'ACT', chapter: 3, verse: 6, label: 'Acts 3:6', takeaway: 'Rise up and walk in Jesus’ name.' },
      { bookId: 'JAS', chapter: 5, verse: 14, endVerse: 15, label: 'Jas 5:14–15', takeaway: 'Prayer of faith saves the sick.' },
      { bookId: 'PHP', chapter: 2, verse: 9, endVerse: 11, label: 'Phil 2:9–11', takeaway: 'Every knee bows at Jesus’ name.' },
      { bookId: 'EPH', chapter: 6, verse: 10, endVerse: 11, label: 'Eph 6:10–11', takeaway: 'Put on the whole armor of God.' },
    ],
  },
];

export const TOTAL_APOSTOLIC_LESSONS = APOSTOLIC_STUDY_SERIES.reduce(
  (sum, s) => sum + s.lessons.length,
  0
);

export function loadApostolicStudyProgress(profileId: string = 'default'): ApostolicStudyProgress {
  try {
    const raw = localStorage.getItem(`${PROGRESS_KEY_PREFIX}${profileId}`);
    if (!raw) return { completedLessons: {}, notes: {} };
    const parsed = JSON.parse(raw) as Partial<ApostolicStudyProgress>;
    return {
      completedLessons:
        parsed.completedLessons && typeof parsed.completedLessons === 'object'
          ? parsed.completedLessons
          : {},
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
    };
  } catch {
    return { completedLessons: {}, notes: {} };
  }
}

export function saveApostolicStudyProgress(
  profileId: string = 'default',
  progress: ApostolicStudyProgress
): void {
  try {
    localStorage.setItem(`${PROGRESS_KEY_PREFIX}${profileId}`, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function countCompletedApostolicLessons(profileId: string = 'default'): number {
  const prog = loadApostolicStudyProgress(profileId);
  return Object.keys(prog.completedLessons).length;
}
