export interface VerseOfTheDayEntry {
  bookId: string;
  chapter: number;
  verse: number;
  reference: string;
  fallbackText: string;
}

/**
 * Curated daily Scripture pool cycled deterministically by calendar day of year
 * (supports 365- and 366-day years cleanly).
 */
export const VOTD_LIST: VerseOfTheDayEntry[] = [
  { bookId: 'GEN', chapter: 1, verse: 1, reference: 'Genesis 1:1', fallbackText: 'In the beginning God created the heaven and the earth.' },
  { bookId: 'JOS', chapter: 1, verse: 9, reference: 'Joshua 1:9', fallbackText: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.' },
  { bookId: 'PSA', chapter: 23, verse: 1, reference: 'Psalm 23:1', fallbackText: 'The LORD is my shepherd; I shall not want.' },
  { bookId: 'PRO', chapter: 3, verse: 5, reference: 'Proverbs 3:5', fallbackText: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.' },
  { bookId: 'ISA', chapter: 40, verse: 31, reference: 'Isaiah 40:31', fallbackText: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.' },
  { bookId: 'JER', chapter: 29, verse: 11, reference: 'Jeremiah 29:11', fallbackText: 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.' },
  { bookId: 'LAM', chapter: 3, verse: 23, reference: 'Lamentations 3:23', fallbackText: 'They are new every morning: great is thy faithfulness.' },
  { bookId: 'MAT', chapter: 6, verse: 33, reference: 'Matthew 6:33', fallbackText: 'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.' },
  { bookId: 'MAT', chapter: 11, verse: 28, reference: 'Matthew 11:28', fallbackText: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.' },
  { bookId: 'JHN', chapter: 1, verse: 5, reference: 'John 1:5', fallbackText: 'And the light shineth in darkness; and the darkness comprehended it not.' },
  { bookId: 'JHN', chapter: 3, verse: 16, reference: 'John 3:16', fallbackText: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
  { bookId: 'JHN', chapter: 14, verse: 27, reference: 'John 14:27', fallbackText: 'Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid.' },
  { bookId: 'ROM', chapter: 8, verse: 28, reference: 'Romans 8:28', fallbackText: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.' },
  { bookId: 'ROM', chapter: 12, verse: 2, reference: 'Romans 12:2', fallbackText: 'And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God.' },
  { bookId: 'ROM', chapter: 15, verse: 13, reference: 'Romans 15:13', fallbackText: 'Now the God of hope fill you with all joy and peace in believing, that ye may abound in hope, through the power of the Holy Ghost.' },
  { bookId: '1CO', chapter: 13, verse: 13, reference: '1 Corinthians 13:13', fallbackText: 'And now abideth faith, hope, charity, these three; but the greatest of these is charity.' },
  { bookId: '2CO', chapter: 5, verse: 17, reference: '2 Corinthians 5:17', fallbackText: 'Therefore if any man be in Christ, he is a new creature: old things are passed away; behold, all things are become new.' },
  { bookId: '2CO', chapter: 12, verse: 9, reference: '2 Corinthians 12:9', fallbackText: 'And he said unto me, My grace is sufficient for thee: for my strength is made perfect in weakness.' },
  { bookId: 'GAL', chapter: 2, verse: 20, reference: 'Galatians 2:20', fallbackText: 'I am crucified with Christ: nevertheless I live; yet not I, but Christ liveth in me.' },
  { bookId: 'GAL', chapter: 5, verse: 22, reference: 'Galatians 5:22', fallbackText: 'But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith,' },
  { bookId: 'EPH', chapter: 2, verse: 8, reference: 'Ephesians 2:8', fallbackText: 'For by grace are ye saved through faith; and that not of yourselves: it is the gift of God:' },
  { bookId: 'PHP', chapter: 4, verse: 6, reference: 'Philippians 4:6', fallbackText: 'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.' },
  { bookId: 'PHP', chapter: 4, verse: 13, reference: 'Philippians 4:13', fallbackText: 'I can do all things through Christ which strengtheneth me.' },
  { bookId: 'COL', chapter: 3, verse: 23, reference: 'Colossians 3:23', fallbackText: 'And whatsoever ye do, do it heartily, as to the Lord, and not unto men;' },
  { bookId: '1TH', chapter: 5, verse: 16, reference: '1 Thessalonians 5:16–18', fallbackText: 'Rejoice evermore. Pray without ceasing. In every thing give thanks.' },
  { bookId: '2TI', chapter: 1, verse: 7, reference: '2 Timothy 1:7', fallbackText: 'For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.' },
  { bookId: 'HEB', chapter: 11, verse: 1, reference: 'Hebrews 11:1', fallbackText: 'Now faith is the substance of things hoped for, the evidence of things not seen.' },
  { bookId: 'HEB', chapter: 12, verse: 2, reference: 'Hebrews 12:2', fallbackText: 'Looking unto Jesus the author and finisher of our faith.' },
  { bookId: 'JAS', chapter: 1, verse: 5, reference: 'James 1:5', fallbackText: 'If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him.' },
  { bookId: '1PE', chapter: 5, verse: 7, reference: '1 Peter 5:7', fallbackText: 'Casting all your care upon him; for he careth for you.' },
  { bookId: '1JN', chapter: 1, verse: 9, reference: '1 John 1:9', fallbackText: 'If we confess our sins, he is faithful and just to forgive us our sins, and to cleanse us from all unrighteousness.' },
  { bookId: '1JN', chapter: 4, verse: 19, reference: '1 John 4:19', fallbackText: 'We love him, because he first loved us.' },
  { bookId: 'PSA', chapter: 1, verse: 2, reference: 'Psalm 1:2', fallbackText: 'But his delight is in the law of the LORD; and in his law doth he meditate day and night.' },
  { bookId: 'PSA', chapter: 27, verse: 1, reference: 'Psalm 27:1', fallbackText: 'The LORD is my light and my salvation; whom shall I fear? the LORD is the strength of my life; of whom shall I be afraid?' },
  { bookId: 'PSA', chapter: 46, verse: 1, reference: 'Psalm 46:1', fallbackText: 'God is our refuge and strength, a very present help in trouble.' },
  { bookId: 'PSA', chapter: 46, verse: 10, reference: 'Psalm 46:10', fallbackText: 'Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth.' },
  { bookId: 'PSA', chapter: 119, verse: 105, reference: 'Psalm 119:105', fallbackText: 'Thy word is a lamp unto my feet, and a light unto my path.' },
  { bookId: 'PSA', chapter: 121, verse: 1, reference: 'Psalm 121:1–2', fallbackText: 'I will lift up mine eyes unto the hills, from whence cometh my help. My help cometh from the LORD.' },
  { bookId: 'ISA', chapter: 41, verse: 10, reference: 'Isaiah 41:10', fallbackText: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee.' },
  { bookId: 'MIC', chapter: 6, verse: 8, reference: 'Micah 6:8', fallbackText: 'And what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?' },
  { bookId: 'NUM', chapter: 6, verse: 24, reference: 'Numbers 6:24–26', fallbackText: 'The LORD bless thee, and keep thee: The LORD make his face shine upon thee, and be gracious unto thee.' },
  { bookId: 'DEU', chapter: 31, verse: 6, reference: 'Deuteronomy 31:6', fallbackText: 'Be strong and of a good courage, fear not: for the LORD thy God, he it is that doth go with thee; he will not fail thee, nor forsake thee.' },
  { bookId: 'PRO', chapter: 16, verse: 9, reference: 'Proverbs 16:9', fallbackText: 'A man’s heart deviseth his way: but the LORD directeth his steps.' },
  { bookId: 'PRO', chapter: 18, verse: 10, reference: 'Proverbs 18:10', fallbackText: 'The name of the LORD is a strong tower: the righteous runneth into it, and is safe.' },
  { bookId: 'ISA', chapter: 26, verse: 3, reference: 'Isaiah 26:3', fallbackText: 'Thou wilt keep him in perfect peace, whose mind is stayed on thee: because he trusteth in thee.' },
  { bookId: 'MAT', chapter: 5, verse: 14, reference: 'Matthew 5:14', fallbackText: 'Ye are the light of the world. A city that is set on an hill cannot be hid.' },
  { bookId: 'MAT', chapter: 28, verse: 20, reference: 'Matthew 28:20', fallbackText: 'And, lo, I am with you alway, even unto the end of the world.' },
  { bookId: 'JHN', chapter: 8, verse: 12, reference: 'John 8:12', fallbackText: 'Then spake Jesus again unto them, saying, I am the light of the world: he that followeth me shall not walk in darkness, but shall have the light of life.' },
  { bookId: 'JHN', chapter: 10, verse: 10, reference: 'John 10:10', fallbackText: 'I am come that they might have life, and that they might have it more abundantly.' },
  { bookId: 'JHN', chapter: 15, verse: 5, reference: 'John 15:5', fallbackText: 'I am the vine, ye are the branches: He that abideth in me, and I in him, the same bringeth forth much fruit.' },
  { bookId: 'JHN', chapter: 16, verse: 33, reference: 'John 16:33', fallbackText: 'In the world ye shall have tribulation: but be of good cheer; I have overcome the world.' },
  { bookId: 'ROM', chapter: 8, verse: 1, reference: 'Romans 8:1', fallbackText: 'There is therefore now no condemnation to them which are in Christ Jesus.' },
  { bookId: 'ROM', chapter: 8, verse: 38, reference: 'Romans 8:38–39', fallbackText: 'For I am persuaded, that neither death, nor life, ... shall be able to separate us from the love of God, which is in Christ Jesus our Lord.' },
  { bookId: '1CO', chapter: 16, verse: 14, reference: '1 Corinthians 16:14', fallbackText: 'Let all your things be done with charity.' },
  { bookId: 'EPH', chapter: 3, verse: 20, reference: 'Ephesians 3:20', fallbackText: 'Now unto him that is able to do exceeding abundantly above all that we ask or think, according to the power that worketh in us,' },
  { bookId: 'PHP', chapter: 4, verse: 7, reference: 'Philippians 4:7', fallbackText: 'And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.' },
  { bookId: 'COL', chapter: 3, verse: 14, reference: 'Colossians 3:14', fallbackText: 'And above all these things put on charity, which is the bond of perfectness.' },
  { bookId: 'HEB', chapter: 13, verse: 8, reference: 'Hebrews 13:8', fallbackText: 'Jesus Christ the same yesterday, and to day, and for ever.' },
  { bookId: 'JAS', chapter: 1, verse: 17, reference: 'James 1:17', fallbackText: 'Every good gift and every perfect gift is from above, and cometh down from the Father of lights.' },
  { bookId: 'REV', chapter: 21, verse: 4, reference: 'Revelation 21:4', fallbackText: 'And God shall wipe away all tears from their eyes; and there shall be no more death, neither sorrow, nor crying.' },
];

export function getVerseOfTheDay(date: Date = new Date()): VerseOfTheDayEntry {
  const startOfYear = Date.UTC(date.getFullYear(), 0, 1);
  const todayUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfYear = Math.floor((todayUtc - startOfYear) / (24 * 60 * 60 * 1000));
  const seed = date.getFullYear() * 366 + dayOfYear;
  return VOTD_LIST[Math.abs(seed) % VOTD_LIST.length];
}
