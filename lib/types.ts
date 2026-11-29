export interface Song {
  title: string;
  subtitle?: string;
  artist: string;
  url: string;
  chords: string[];
}

export interface ChordSection {
  id: string;
  label: string;
  sequence: string[];
  instruments: string[];
}

export interface Progression {
  sections: ChordSection[];
  repeatCount: number;
}

export interface Chord {
  name: string;
  color: string;
}

export interface ChordDiagram {
  chord: string;
  instrument: "guitar" | "ukulele" | "piano" | "bass";
  svg: string;
  sequenceIndex?: number;
  sectionIndex?: number;
}

export type DiagramInstrument = ChordDiagram["instrument"];
/** PDF chord-diagram size per instrument, 1 = fit the chord column (default) */
export type DiagramScale = Partial<Record<DiagramInstrument, number>>;

export enum Instrument {
  GUITAR = "guitar",
  UKULELE = "ukulele",
  PIANO = "piano",
}

export interface ChordPosition {
  frets: number[];
  fingers?: number[];
  barres?: { fret: number; fromString: number; toString: number }[];
  baseFret?: number;
}

export interface PreviewResponse {
  song: Song;
  progression: Progression;
  chords: Chord[];
  diagrams: ChordDiagram[];
}

export interface GenerateResponse {
  pdfUrl: string;
}

export interface ApiError {
  code: string;
  message: string;
}

// Where a note was played on a fretted instrument: string index into the
// instrument's STRING_DEFS (lib/services/melody.ts) and fret number (0 = open)
export interface FretPosition { string: number; fret: number }

export type PianoNoteItem      = { kind: "note";      letter: string; octave: number; position?: FretPosition };
export type PianoBarlineItem   = { kind: "barline" };
export type PianoRepeatItem    = { kind: "repeat";    count: number };
export type PianoLineBreakItem = { kind: "linebreak" };
export type PianoLabelItem     = { kind: "label";     text: string };
export type PianoSeqItem       = PianoNoteItem | PianoBarlineItem | PianoRepeatItem | PianoLineBreakItem | PianoLabelItem;

export type MelodyInstrument = "piano" | "guitar" | "ukulele";

// Melody items carry a stable uid for editing (select / remove / replace)
export type MelodyItem = PianoSeqItem & { uid: string };

export interface Melody {
  id: string;
  /** Used only when the melody is not attached to a section */
  name: string;
  instrument: MelodyInstrument;
  /** Chord section this melody belongs to; null = printed at the end */
  sectionId: string | null;
  items: MelodyItem[];
}
