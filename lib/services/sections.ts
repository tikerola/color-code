import type { ChordDiagram, ChordSection } from "../types";
import { getChordDiagram, buildPianoSequenceDiagrams } from "./chord-diagram";

export function defaultSectionLabel(index: number): string {
  if (index === 0) return "Säkeistö";
  if (index === 1) return "Kertosäe";
  return "Ei määritelty";
}

export function uniqueChords(sections: ChordSection[]): string[] {
  return [...new Set(sections.flatMap((s) => s.sequence))];
}

// Guitar/ukulele/bass diagrams are shared per chord name; piano diagrams are
// voice-led within each section, so they are keyed by (sectionIndex, sequenceIndex).
export function buildDiagrams(sections: ChordSection[]): ChordDiagram[] {
  const unique = uniqueChords(sections);
  return [
    ...unique.map((name) => getChordDiagram(name, "guitar")),
    ...unique.map((name) => getChordDiagram(name, "ukulele")),
    ...sections.flatMap((s, sectionIndex) =>
      buildPianoSequenceDiagrams(s.sequence).map((d) => ({ ...d, sectionIndex }))
    ),
    ...unique.map((name) => getChordDiagram(name, "bass")),
  ];
}

export function findDiagram(
  diagrams: ChordDiagram[],
  instrument: string,
  chord: string,
  sectionIndex: number,
  sequenceIndex: number
): ChordDiagram | undefined {
  return instrument === "piano"
    ? diagrams.find((d) => d.instrument === "piano" && d.sectionIndex === sectionIndex && d.sequenceIndex === sequenceIndex)
    : diagrams.find((d) => d.chord === chord && d.instrument === instrument);
}
