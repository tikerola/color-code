import type { ChordSection, FretPosition, Melody, MelodyInstrument, MelodyItem } from "../types";
import { defaultSectionLabel } from "./sections";

// ── Note naming ───────────────────────────────────────────────────────────────

export const CHROMATIC = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const FLAT_NORM: Record<string, string> = { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#", Cb: "B" };

/** B natural → H (Finnish notation) */
export const displayLetter = (l: string) => (l === "B" ? "H" : l);

/** Classical octave notation: oct ≤2 = capital (C…H), 3 = lowercase (c…h), 4 = c1…, 5 = c2… */
export function noteLabel(letter: string, octave: number): string {
  const l = displayLetter(letter);
  if (octave <= 2) return l.toUpperCase();
  return l.toLowerCase() + (octave === 3 ? "" : String(octave - 3));
}

/** Scientific octave: C4 = MIDI 60 */
export function noteToMidi(letter: string, octave: number): number {
  const idx = CHROMATIC.indexOf((FLAT_NORM[letter] ?? letter) as (typeof CHROMATIC)[number]);
  return 12 + octave * 12 + Math.max(idx, 0);
}

export function midiToNote(midi: number): { letter: string; octave: number } {
  const semis = midi - 12;
  return { octave: Math.floor(semis / 12), letter: CHROMATIC[((semis % 12) + 12) % 12] };
}

// ── Fretted instruments ───────────────────────────────────────────────────────

export interface StringDef { readonly name: string; readonly openMidi: number }

/** Strings in fretboard display order (top row first). Guitar: high e at the top. */
export const STRING_DEFS: Record<"guitar" | "ukulele", readonly StringDef[]> = {
  guitar: [
    { name: "e", openMidi: 64 },
    { name: "H", openMidi: 59 },
    { name: "G", openMidi: 55 },
    { name: "D", openMidi: 50 },
    { name: "A", openMidi: 45 },
    { name: "E", openMidi: 40 },
  ],
  ukulele: [
    { name: "G", openMidi: 67 },
    { name: "C", openMidi: 60 },
    { name: "E", openMidi: 64 },
    { name: "A", openMidi: 69 },
  ],
};

export const MAX_FRET = 12;

/** Tab lines top → bottom as string indices. Ukulele tab has A on top, G at the bottom. */
export const TAB_LINE_ORDER: Record<"guitar" | "ukulele", number[]> = {
  guitar: [0, 1, 2, 3, 4, 5],
  ukulele: [3, 2, 1, 0],
};

export const isFretted = (i: MelodyInstrument): i is "guitar" | "ukulele" => i !== "piano";

export const INSTRUMENT_LABEL: Record<MelodyInstrument, string> = {
  piano: "Piano",
  guitar: "Kitara",
  ukulele: "Ukulele",
};

/** Playable position for a pitch, closest to `preferFret` (ties → lower fret). */
export function findPosition(instrument: "guitar" | "ukulele", midi: number, preferFret: number): FretPosition | undefined {
  let best: FretPosition | undefined;
  let bestDist = Infinity;
  STRING_DEFS[instrument].forEach((s, string) => {
    const fret = midi - s.openMidi;
    if (fret < 0 || fret > MAX_FRET) return;
    const dist = Math.abs(fret - preferFret) + fret * 0.01;
    if (dist < bestDist) { bestDist = dist; best = { string, fret }; }
  });
  return best;
}

// ── Transposition ─────────────────────────────────────────────────────────────

export function transposeNote(letter: string, octave: number, semitones: number): { letter: string; octave: number } {
  if (semitones === 0) return { letter, octave };
  return midiToNote(noteToMidi(letter, octave) + semitones);
}

/**
 * Transpose a melody. Tab positions move along the same string when possible;
 * otherwise the nearest playable position on another string is used.
 */
export function transposeMelodyItems(items: MelodyItem[], instrument: MelodyInstrument, semitones: number): MelodyItem[] {
  if (semitones === 0) return items;
  return items.map((item) => {
    if (item.kind !== "note") return item;
    const { letter, octave } = transposeNote(item.letter, item.octave, semitones);
    let position = item.position;
    if (position && isFretted(instrument)) {
      const fret = position.fret + semitones;
      position = fret >= 0 && fret <= MAX_FRET
        ? { string: position.string, fret }
        : findPosition(instrument, noteToMidi(letter, octave), Math.min(Math.max(fret, 0), MAX_FRET));
    }
    return { ...item, letter, octave, position };
  });
}

export function transposeMelody(melody: Melody, semitones: number): Melody {
  return { ...melody, items: transposeMelodyItems(melody.items, melody.instrument, semitones) };
}

// ── Rows ──────────────────────────────────────────────────────────────────────

export type MelodyRowItem = Extract<MelodyItem, { kind: "note" | "barline" | "repeat" }>;
export interface MelodyRow {
  label: string | null;
  labelUid: string | null;
  items: MelodyRowItem[];
  linebreakUid: string | null;
}

/** Split a melody into display rows at line breaks and labels. */
export function buildRows(items: MelodyItem[]): MelodyRow[] {
  const rows: MelodyRow[] = [];
  let current: MelodyRowItem[] = [];
  let pendingLabel: string | null = null;
  let pendingLabelUid: string | null = null;
  for (const item of items) {
    if (item.kind === "linebreak") {
      rows.push({ label: pendingLabel, labelUid: pendingLabelUid, items: current, linebreakUid: item.uid });
      current = [];
      pendingLabel = null;
      pendingLabelUid = null;
    } else if (item.kind === "label") {
      if (current.length > 0 || pendingLabel !== null) {
        rows.push({ label: pendingLabel, labelUid: pendingLabelUid, items: current, linebreakUid: null });
        current = [];
      }
      pendingLabel = item.text;
      pendingLabelUid = item.uid;
    } else {
      current.push(item);
    }
  }
  rows.push({ label: pendingLabel, labelUid: pendingLabelUid, items: current, linebreakUid: null });
  return rows.filter((r) => r.items.length > 0 || r.label !== null);
}

// ── Naming ────────────────────────────────────────────────────────────────────

/** Attached melodies inherit the section name; end melodies use their own name. */
export function melodyDisplayName(melody: Melody, sections: ChordSection[]): string {
  const idx = melody.sectionId ? sections.findIndex((s) => s.id === melody.sectionId) : -1;
  if (idx === -1) return melody.name;
  const label = sections[idx].label.trim() || defaultSectionLabel(idx);
  return `${label} · ${INSTRUMENT_LABEL[melody.instrument]}`;
}

export const hasNotes = (melody: Melody) => melody.items.some((i) => i.kind === "note");

export function createMelody(name: string, sectionId: string | null, instrument: MelodyInstrument = "piano"): Melody {
  return { id: `melody-${Math.random().toString(36).slice(2, 10)}`, name, instrument, sectionId, items: [] };
}
