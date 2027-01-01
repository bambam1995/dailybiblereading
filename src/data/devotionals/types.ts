export interface DevotionalAnchorRef {
  bookId: string;
  chapter: number;
  verse: number;
  label: string;
}

export interface DevotionalSegment {
  bookId: string;
  startChapter: number;
  endChapter: number;
  title: string;
  theme: string;
  anchorRef: DevotionalAnchorRef;
  anchorQuote: string;
  narrative: [string, string];
  apostolicTakeaway: string;
  reflectionQuestion: string;
  prayer: string;
}
