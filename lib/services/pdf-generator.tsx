import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
} from "@react-pdf/renderer";
import type { Chord, ChordDiagram, Melody, Progression, Song } from "../types";
import { getNoteColor } from "./chord-colors";
import { defaultSectionLabel, findDiagram } from "./sections";
import { STRING_DEFS, TAB_LINE_ORDER, buildRows, isFretted, melodyDisplayName, noteLabel } from "./melody";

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

// ── Melody (figure notes + tab) ────────────────────────────────────────────────

const PDF_NOTE_W = 26;
const PDF_BAR_W = 10;
const PDF_TOP_H = 36;
const PDF_TAB_LINE_H = 7;

function PdfTabSegment({ instrument, width, fret, line, barline }: {
  instrument: "guitar" | "ukulele";
  width: number;
  fret?: number;
  line?: number;
  barline?: boolean;
}) {
  const lines = TAB_LINE_ORDER[instrument].length;
  const h = lines * PDF_TAB_LINE_H;
  return (
    <View style={{ width, height: h, position: "relative" }}>
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ position: "absolute", left: 0, right: 0, top: i * PDF_TAB_LINE_H + PDF_TAB_LINE_H / 2, height: 0.5, backgroundColor: "#aaa" }} />
      ))}
      {barline && (
        <View style={{ position: "absolute", left: width / 2 - 0.75, width: 1.5, top: PDF_TAB_LINE_H / 2, height: h - PDF_TAB_LINE_H, backgroundColor: "#888" }} />
      )}
      {fret !== undefined && line !== undefined && line >= 0 && (
        // No fixed height here: react-pdf drops text that does not fit its box
        <View style={{ position: "absolute", left: 0, right: 0, top: line * PDF_TAB_LINE_H + PDF_TAB_LINE_H / 2 - 3.5, alignItems: "center" }}>
          <Text style={{ fontSize: 7, lineHeight: 1, fontWeight: "bold", color: "#222", backgroundColor: "#fff", paddingHorizontal: 1 }}>{fret}</Text>
        </View>
      )}
    </View>
  );
}

function MelodyPdf({ melody, title }: { melody: Melody; title: string }) {
  const rows = buildRows(melody.items);
  if (rows.length === 0) return null;
  const tab = isFretted(melody.instrument) ? melody.instrument : null;
  const order = tab ? TAB_LINE_ORDER[tab] : [];

  return (
    <View style={{ marginBottom: 4 }}>
      <View style={styles.sectionHeaderWrap} minPresenceAhead={70}>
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
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", marginBottom: 6, rowGap: 6 }}>
            {tab && row.items.length > 0 && (
              <View style={{ width: 8 }}>
                <View style={{ height: PDF_TOP_H }} />
                {order.map((si) => (
                  <View key={si} style={{ height: PDF_TAB_LINE_H, justifyContent: "center" }}>
                    <Text style={{ fontSize: 5, color: "#999" }}>{STRING_DEFS[tab][si].name}</Text>
                  </View>
                ))}
              </View>
            )}
            {row.items.map((item, idx) => {
              if (item.kind === "note") {
                const color = getNoteColor(item.letter);
                return (
                  <View key={idx} style={{ width: PDF_NOTE_W }}>
                    <View style={{ height: PDF_TOP_H, alignItems: "center", justifyContent: "center" }}>
                      <Image src={pianoNoteDataUri(item.letter, item.octave)} style={{ width: 20, height: 20 }} />
                      <Text style={{ fontSize: 9, color, fontWeight: "bold", marginTop: 1 }}>{noteLabel(item.letter, item.octave)}</Text>
                    </View>
                    {tab && (
                      <PdfTabSegment
                        instrument={tab}
                        width={PDF_NOTE_W}
                        fret={item.position?.fret}
                        line={item.position ? order.indexOf(item.position.string) : undefined}
                      />
                    )}
                  </View>
                );
              }
              if (item.kind === "barline") {
                return (
                  <View key={idx} style={{ width: PDF_BAR_W }}>
                    <View style={{ height: PDF_TOP_H, alignItems: "center", justifyContent: "center" }}>
                      <View style={{ width: 1.5, height: 26, backgroundColor: "#888" }} />
                    </View>
                    {tab && <PdfTabSegment instrument={tab} width={PDF_BAR_W} barline />}
                  </View>
                );
              }
              return (
                <View key={idx} style={{ width: PDF_NOTE_W }}>
                  <View style={{ height: PDF_TOP_H, alignItems: "center", justifyContent: "center" }}>
                    <View style={{ borderWidth: 0.5, borderColor: "#ccc", borderRadius: 3, paddingHorizontal: 3, paddingVertical: 2 }}>
                      <Text style={{ fontSize: 8, color: "#666" }}>×{item.count}</Text>
                    </View>
                  </View>
                  {tab && <PdfTabSegment instrument={tab} width={PDF_NOTE_W} />}
                </View>
              );
            })}
          </View>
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
}

function PdfDocument({ song, progression, chords, diagrams, melodies = [] }: PdfProps) {
  const printable = melodies.filter((m) => m.items.length > 0);
  const sectionIds = new Set(progression.sections.map((s) => s.id));
  const endMelodies = printable.filter((m) => !m.sectionId || !sectionIds.has(m.sectionId));
  const chordMap = new Map(chords.map((c) => [c.name, c]));
  const timestamp = new Date().toISOString().slice(0, 19).replace("T", " ");
  // All sections share the same column width so chords line up vertically
  const n = Math.max(...progression.sections.map((s) => s.sequence.length));
  const colW = Math.max(40, Math.floor((USABLE_W - n * COL_GAP) / n));
  const diagH = colW;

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
          return (
            <View key={section.id} style={{ marginBottom: 10 }}>
            {/* wrap={false}: chords and diagrams stay together on one page */}
            <View wrap={false} style={{ flexDirection: "column" }}>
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
              {instruments.map(({ key, label }) => (
                <View key={key}>
                  <View style={styles.sectionHeaderWrap}>
                    <Text style={styles.sectionHeaderText}>{label}</Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: 2, gap: COL_GAP }}>
                    {section.sequence.map((name, seqIdx) => {
                      const d = findDiagram(diagrams, key, name, sectionIdx, seqIdx);
                      return (
                        <View key={seqIdx} style={{ width: colW, alignItems: "center" }}>
                          {d && <Image src={svgToDataUri(d.svg)} style={{ width: colW, height: diagH }} />}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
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
