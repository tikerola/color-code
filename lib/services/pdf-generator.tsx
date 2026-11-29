import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
} from "@react-pdf/renderer";
import type { Chord, ChordDiagram, DiagramScale, Melody, Progression, Song } from "../types";
import { getNoteColor } from "./chord-colors";
import { defaultSectionLabel, findDiagram } from "./sections";
import { STRING_DEFS, TAB_LINE_ORDER, buildRows, isFretted, melodyDisplayName, noteLabel } from "./melody";
import type { MelodyRowItem } from "./melody";

const COL_GAP = 10;
const PAGE_PAD = 24;
const A4_W = 595;
const USABLE_W = A4_W - 2 * PAGE_PAD; // 547pt

const styles = StyleSheet.create({
  page:              { padding: PAGE_PAD, fontFamily: "Helvetica", backgroundColor: "#fff" },
  header:            { marginBottom: 10, paddingBottom: 8, borderBottomWidth: 0.75, borderBottomColor: "#e0e0e0" },
  title:             { fontSize: 18, fontWeight: "bold", marginBottom: 2, color: "#111" },
  subtitle:          { fontSize: 12, color: "#555", marginBottom: 2 },
  artist:            { fontSize: 11, color: "#555", marginBottom: 1 },
  url:               { fontSize: 8, color: "#999" },
  sectionHeaderWrap: { marginTop: 10, marginBottom: 5, borderBottomWidth: 0.5, borderBottomColor: "#ddd", paddingBottom: 3 },
  sectionHeaderText: { fontSize: 8, fontWeight: "bold", color: "#666", textTransform: "uppercase" },
  chordBox:          { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, alignItems: "center", minWidth: 32 },
  chordLabel:        { fontSize: 13, fontWeight: "bold", color: "#fff" },
  partLabel:         { fontSize: 11, fontWeight: "bold", color: "#333", marginTop: 6, marginBottom: 6 },
  footer:            { position: "absolute", bottom: 14, left: 24, right: 24, flexDirection: "row", justifyContent: "space-between" },
  footerText:        { fontSize: 8, color: "#aaa" },
});

const ALL_PDF_INSTRUMENTS = [
  { key: "guitar",  label: "Kitara"  },
  { key: "ukulele", label: "Ukulele" },
  { key: "piano",   label: "Piano"   },
  { key: "bass",    label: "Basso"   },
] as const;

// ── Encoding helper ────────────────────────────────────────────────────────────

function svgToDataUri(svg: string): string {
  const b64 = btoa(
    encodeURIComponent(svg).replace(/%([0-9A-F]{2})/gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    )
  );
  return `data:image/svg+xml;base64,${b64}`;
}

// ── Finnish note/chord display (B → H) ────────────────────────────────────────

const displayChordName = (n: string) =>
  n.startsWith("B") && n[1] !== "b" ? "H" + n.slice(1) : n;

// ── Figurenote helpers ─────────────────────────────────────────────────────────

function pianoNoteDataUri(letter: string, octave: number): string {
  const color = getNoteColor(letter);
  let shape: string;
  if (octave <= 2) {
    // × cross
    shape = `<line x1="6" y1="6" x2="34" y2="34" stroke="${color}" stroke-width="8" stroke-linecap="round"/>`
          + `<line x1="34" y1="6" x2="6" y2="34" stroke="${color}" stroke-width="8" stroke-linecap="round"/>`;
  } else if (octave === 3) {
    shape = `<rect x="4" y="4" width="32" height="32" fill="${color}" rx="3"/>`;
  } else if (octave === 4) {
    shape = `<circle cx="20" cy="20" r="17" fill="${color}"/>`;
  } else if (octave === 5) {
    shape = `<polygon points="20,3 37,37 3,37" fill="${color}"/>`;
  } else {
    shape = `<polygon points="20,2 38,20 20,38 2,20" fill="${color}"/>`;
  }
  return svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${shape}</svg>`);
}

// ── Melody: figure notes (piano) or tablature only (guitar / ukulele) ─────────

const PDF_NOTE_W = 26;
const PDF_BAR_W = 10;
const PDF_TOP_H = 36;
const PDF_TAB_NOTE_W = 18;
const PDF_TAB_LINE_H = 9;

function PdfTabSegment({ instrument, width, fret, line, barline, label }: {
  instrument: "guitar" | "ukulele";
  width: number;
  fret?: number;
  line?: number;
  barline?: boolean;
  /** Text centred on the staff, e.g. a repeat mark */
  label?: string;
}) {
  const lines = TAB_LINE_ORDER[instrument].length;
  const L = PDF_TAB_LINE_H;
  const h = lines * L;
  return (
    <View style={{ width, height: h, position: "relative" }}>
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ position: "absolute", left: 0, right: 0, top: i * L + L / 2, height: 0.5, backgroundColor: "#999" }} />
      ))}
      {barline && (
        <View style={{ position: "absolute", left: width / 2 - 0.75, width: 1.5, top: L / 2, height: h - L, backgroundColor: "#666" }} />
      )}
      {/* No fixed text-box heights: react-pdf drops text that does not fit its box */}
      {fret !== undefined && line !== undefined && line >= 0 && (
        <View style={{ position: "absolute", left: 0, right: 0, top: line * L + L / 2 - 4.25, alignItems: "center" }}>
          <Text style={{ fontSize: 8.5, lineHeight: 1, fontWeight: "bold", color: "#111", backgroundColor: "#fff", paddingHorizontal: 1 }}>{fret}</Text>
        </View>
      )}
      {label && (
        <View style={{ position: "absolute", left: 0, right: 0, top: h / 2 - 4, alignItems: "center" }}>
          <Text style={{ fontSize: 8, lineHeight: 1, color: "#555", backgroundColor: "#fff", paddingHorizontal: 1 }}>{label}</Text>
        </View>
      )}
    </View>
  );
}

function TabRowPdf({ items, instrument }: { items: MelodyRowItem[]; instrument: "guitar" | "ukulele" }) {
  const order = TAB_LINE_ORDER[instrument];
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", marginBottom: 8, rowGap: 8 }}>
      <View style={{ width: 9 }}>
        {order.map((si) => (
          <View key={si} style={{ height: PDF_TAB_LINE_H, justifyContent: "center" }}>
            <Text style={{ fontSize: 6, color: "#888" }}>{STRING_DEFS[instrument][si].name}</Text>
          </View>
        ))}
      </View>
      {items.map((item, idx) => {
        if (item.kind === "note") {
          return (
            <PdfTabSegment
              key={idx}
              instrument={instrument}
              width={PDF_TAB_NOTE_W}
              fret={item.position?.fret}
              line={item.position ? order.indexOf(item.position.string) : undefined}
            />
          );
        }
        if (item.kind === "barline") {
          return <PdfTabSegment key={idx} instrument={instrument} width={PDF_BAR_W} barline />;
        }
        return <PdfTabSegment key={idx} instrument={instrument} width={PDF_TAB_NOTE_W + 4} label={`×${item.count}`} />;
      })}
    </View>
  );
}

function FigureRowPdf({ items }: { items: MelodyRowItem[] }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", marginBottom: 6, rowGap: 6 }}>
      {items.map((item, idx) => {
        if (item.kind === "note") {
          const color = getNoteColor(item.letter);
          return (
            <View key={idx} style={{ width: PDF_NOTE_W, height: PDF_TOP_H, alignItems: "center", justifyContent: "center" }}>
              <Image src={pianoNoteDataUri(item.letter, item.octave)} style={{ width: 20, height: 20 }} />
              <Text style={{ fontSize: 9, color, fontWeight: "bold", marginTop: 1 }}>{noteLabel(item.letter, item.octave)}</Text>
            </View>
          );
        }
        if (item.kind === "barline") {
          return (
            <View key={idx} style={{ width: PDF_BAR_W, height: PDF_TOP_H, alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 1.5, height: 26, backgroundColor: "#888" }} />
            </View>
          );
        }
        return (
          <View key={idx} style={{ width: PDF_NOTE_W, height: PDF_TOP_H, alignItems: "center", justifyContent: "center" }}>
            <View style={{ borderWidth: 0.5, borderColor: "#ccc", borderRadius: 3, paddingHorizontal: 3, paddingVertical: 2 }}>
              <Text style={{ fontSize: 8, color: "#666" }}>×{item.count}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function MelodyPdf({ melody, title }: { melody: Melody; title: string }) {
  const rows = buildRows(melody.items);
  if (rows.length === 0) return null;
  const tab = isFretted(melody.instrument) ? melody.instrument : null;

  return (
    <View style={{ marginBottom: 4 }}>
      <View style={styles.sectionHeaderWrap} minPresenceAhead={60}>
        <Text style={styles.sectionHeaderText}>{title}</Text>
      </View>
      {rows.map((row, rowIdx) => (
        // A melody row is never split across pages; the melody itself may continue on the next page
        <View key={rowIdx} wrap={false}>
          {row.label !== null && (
            <View style={{ marginTop: 3, marginBottom: 2 }}>
              <Text style={{ fontSize: 8, fontWeight: "bold", color: "#555" }}>{row.label}</Text>
            </View>
          )}
          {row.items.length > 0 && (tab
            ? <TabRowPdf items={row.items} instrument={tab} />
            : <FigureRowPdf items={row.items} />)}
        </View>
      ))}
    </View>
  );
}

// ── Main PDF document ──────────────────────────────────────────────────────────

export interface PdfProps {
  song: Song;
  progression: Progression;
  chords: Chord[];
  diagrams: ChordDiagram[];
  melodies?: Melody[];
  /** Diagram size per instrument; 1 = fit the chord column */
  diagramScale?: DiagramScale;
}

function PdfDocument({ song, progression, chords, diagrams, melodies = [], diagramScale = {} }: PdfProps) {
  const printable = melodies.filter((m) => m.items.length > 0);
  const sectionIds = new Set(progression.sections.map((s) => s.id));
  const endMelodies = printable.filter((m) => !m.sectionId || !sectionIds.has(m.sectionId));
  const chordMap = new Map(chords.map((c) => [c.name, c]));
  const timestamp = new Date().toISOString().slice(0, 19).replace("T", " ");
  // All sections share the same column width so chords line up vertically
  const n = Math.max(...progression.sections.map((s) => s.sequence.length));
  const colW = Math.max(40, Math.floor((USABLE_W - n * COL_GAP) / n));
  const diagSize = (key: keyof DiagramScale) => Math.min(USABLE_W, Math.round(colW * (diagramScale[key] ?? 1)));

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>{song.title}</Text>
          {song.subtitle ? <Text style={styles.subtitle}>{song.subtitle}</Text> : null}
          <Text style={styles.artist}>{song.artist}</Text>
          <Text style={styles.url}>{song.url}</Text>
        </View>

        {progression.sections.map((section, sectionIdx) => {
          const instruments = section.instruments
            .map((key) => ALL_PDF_INSTRUMENTS.find((i) => i.key === key))
            .filter((i): i is typeof ALL_PDF_INSTRUMENTS[number] => i !== undefined);
          // Enlarged diagrams may not fit on one page with the chords, so then each
          // instrument is kept together on its own instead of the whole section
          const enlarged = instruments.some(({ key }) => diagSize(key) > colW);
          return (
            <View key={section.id} style={{ marginBottom: 10 }}>
            {/* wrap={false}: chords and diagrams stay together on one page */}
            <View wrap={enlarged} style={{ flexDirection: "column" }}>
              <Text style={styles.partLabel}>{section.label || defaultSectionLabel(sectionIdx)}</Text>

              {/* Chords */}
              <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4, gap: COL_GAP }}>
                {section.sequence.map((name, seqIdx) => {
                  const chord = chordMap.get(name) ?? { name, color: "#333" };
                  return (
                    <View key={seqIdx} style={{ width: colW, alignItems: "center" }}>
                      <View style={[styles.chordBox, { backgroundColor: chord.color }]}>
                        <Text style={styles.chordLabel}>{displayChordName(chord.name)}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* Instrument diagram sections */}
              {instruments.map(({ key, label }) => {
                const size = diagSize(key);
                // Up to column width the diagrams stay under their chords; larger ones wrap onto
                // several rows. A section with enlarged diagrams may split across pages, so all
                // its diagrams then carry their chord name.
                const wide = size > colW;
                return (
                  <View key={key} wrap={!enlarged}>
                    <View style={styles.sectionHeaderWrap}>
                      <Text style={styles.sectionHeaderText}>{label}</Text>
                    </View>
                    <View style={{ flexDirection: "row", flexWrap: wide ? "wrap" : "nowrap", alignItems: "flex-start", marginBottom: 2, gap: COL_GAP }}>
                      {section.sequence.map((name, seqIdx) => {
                        const d = findDiagram(diagrams, key, name, sectionIdx, seqIdx);
                        const chord = chordMap.get(name) ?? { name, color: "#333" };
                        return (
                          <View key={seqIdx} style={{ width: wide ? size : colW, alignItems: "center" }}>
                            {enlarged && (
                              <Text style={{ fontSize: 10, fontWeight: "bold", color: chord.color, marginBottom: 2 }}>
                                {displayChordName(chord.name)}
                              </Text>
                            )}
                            {d && <Image src={svgToDataUri(d.svg)} style={{ width: size, height: size }} />}
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Melodies attached to this section */}
            {printable.filter((m) => m.sectionId === section.id).map((m) => (
              <MelodyPdf key={m.id} melody={m} title={melodyDisplayName(m, progression.sections)} />
            ))}
            </View>
          );
        })}

        {/* Melodies printed at the end */}
        {endMelodies.map((m) => (
          <MelodyPdf key={m.id} melody={m} title={m.name} />
        ))}

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>Generated: {timestamp}</Text>
          <Text style={styles.footerText}>{song.url}</Text>
        </View>
      </Page>
    </Document>
  );
}

export async function generatePdfBlob(props: PdfProps): Promise<Blob> {
  // Dynamic import keeps the heavy pdf() renderer out of the SSR/build pass
  const { pdf } = await import("@react-pdf/renderer");
  return pdf(<PdfDocument {...props} />).toBlob();
}
