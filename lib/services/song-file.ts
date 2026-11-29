import type { ChordSection, DiagramScale, FretPosition, Melody, MelodyInstrument, MelodyItem } from "../types";
import { STRING_DEFS, TAB_LINE_ORDER, findPosition, isFretted, midiToNote, noteToMidi } from "./melody";
import { defaultSectionLabel, parseChordInput } from "./sections";

/**
 * Everything needed to restore a song in the editor. Stored untransposed,
 * together with the transpose setting. Bump SONG_DATA_VERSION (and add a
 * migration in parseSongData) when the shape changes.
 */
export interface SongData {
  version: number;
  title: string;
  subtitle: string;
  sections: ChordSection[];
  melodies: Melody[];
  transpose: number;
  /** PDF diagram size per instrument; missing = 1 */
  diagramScale?: DiagramScale;
}

export const SONG_DATA_VERSION = 1;
const ATTACHMENT_NAME = "sointukortti.json";
const STORAGE_KEY = "sointukortti:song";

// ── Parsing & normalisation ───────────────────────────────────────────────────
//
// One parser for both the app's own saved data and the simpler hand/AI-written
// form described in lib/services/ai-instructions.ts. Missing ids, names and
// defaults are filled in; chords and pitches are normalised.

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
const itemUid = () => Math.random().toString(36).slice(2);

const CHORD_INSTRUMENTS = ["guitar", "ukulele", "piano", "bass"];
const LETTER_SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };

/** "E4", "F#3", "Bb4", "H3" (scientific octave, C4 = middle C) → normalised note */
function parsePitch(text: string): { letter: string; octave: number } | null {
  const m = text.trim().match(/^([A-Ha-h])([#b]?)(-?\d)$/);
  if (!m) return null;
  const semi = LETTER_SEMI[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return midiToNote(12 + Number(m[3]) * 12 + semi);
}

class SongFormatError extends Error {}

export const DIAGRAM_SCALE_MIN = 0.5;
export const DIAGRAM_SCALE_MAX = 2;

/** Round to 10 % steps and keep within the allowed range */
export function clampDiagramScale(n: number): number {
  return Math.max(DIAGRAM_SCALE_MIN, Math.min(DIAGRAM_SCALE_MAX, Math.round(n * 10) / 10));
}

function parseDiagramScale(raw: unknown): DiagramScale {
  if (!isObj(raw)) return {};
  const out: DiagramScale = {};
  for (const key of CHORD_INSTRUMENTS) {
    const v = raw[key];
    if (typeof v === "number" && Number.isFinite(v)) out[key as keyof DiagramScale] = clampDiagramScale(v);
  }
  return out;
}

function parseSections(raw: unknown): ChordSection[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new SongFormatError("\"sections\" pitää olla lista.");
  return raw.map((s, i) => {
    const where = `Osa ${i + 1}`;
    if (!isObj(s)) throw new SongFormatError(`${where}: pitää olla objekti.`);
    const chordsRaw = s.sequence ?? s.chords;
    const sequence = isStr(chordsRaw)
      ? parseChordInput(chordsRaw)
      : Array.isArray(chordsRaw)
        ? chordsRaw.filter(isStr).flatMap((c) => parseChordInput(c))
        : [];
    if (sequence.length === 0) throw new SongFormatError(`${where}: soinnut puuttuvat.`);
    const instruments = Array.isArray(s.instruments)
      ? s.instruments.filter((k): k is string => isStr(k) && CHORD_INSTRUMENTS.includes(k))
      : [];
    const label = isStr(s.label) ? s.label : isStr(s.name) ? s.name : defaultSectionLabel(i);
    return { id: isStr(s.id) && s.id ? s.id : newId("section"), label, sequence, instruments };
  });
}

function parseMelodyItems(raw: unknown, instrument: MelodyInstrument, where: string): MelodyItem[] {
  if (!Array.isArray(raw)) throw new SongFormatError(`${where}: "items" pitää olla lista.`);
  return raw.map((it, i): MelodyItem => {
    const at = `${where}, kohta ${i + 1}`;
    // App's own saved form
    if (isObj(it) && isStr(it.kind)) {
      if (it.kind === "note" && isStr(it.letter) && typeof it.octave === "number") {
        return { ...(it as MelodyItem), uid: isStr(it.uid) ? it.uid : itemUid() };
      }
      if (["barline", "repeat", "linebreak", "label"].includes(it.kind)) {
        return { ...(it as MelodyItem), uid: isStr(it.uid) ? it.uid : itemUid() };
      }
    }
    // Short string forms
    if (isStr(it)) {
      const t = it.trim();
      if (t === "|") return { kind: "barline", uid: itemUid() };
      if (t === "/") return { kind: "linebreak", uid: itemUid() };
      const rep = t.match(/^[x×](\d+)$/i);
      if (rep) return { kind: "repeat", count: Math.max(2, Number(rep[1])), uid: itemUid() };
      const note = parsePitch(t);
      if (note) return { kind: "note", ...note, uid: itemUid() };
      throw new SongFormatError(`${at}: tuntematon merkintä "${t}".`);
    }
    if (isObj(it)) {
      if (isStr(it.label)) return { kind: "label", text: it.label, uid: itemUid() };
      if (isStr(it.pitch)) {
        const note = parsePitch(it.pitch);
        if (!note) throw new SongFormatError(`${at}: tuntematon sävel "${it.pitch}".`);
        // Tab position in standard numbering: guitar 1 = high e … 6 = low E, ukulele 1 = A … 4 = G
        let position: FretPosition | undefined;
        if (isFretted(instrument) && typeof it.string === "number" && typeof it.fret === "number") {
          const order = TAB_LINE_ORDER[instrument];
          const string = order[it.string - 1];
          const def = STRING_DEFS[instrument][string];
          // Trust the pitch: use the given string/fret only if it actually produces that pitch
          if (def && def.openMidi + it.fret === noteToMidi(note.letter, note.octave)) {
            position = { string, fret: it.fret };
          }
        }
        return { kind: "note", ...note, position, uid: itemUid() };
      }
    }
    throw new SongFormatError(`${at}: tuntematon merkintä ${JSON.stringify(it)}.`);
  });
}

/** Give fretted-instrument notes without a tab position the nearest playable one. */
function fillPositions(items: MelodyItem[], instrument: "guitar" | "ukulele"): MelodyItem[] {
  let prevFret = 2;
  return items.map((it) => {
    if (it.kind !== "note") return it;
    const position = it.position ?? findPosition(instrument, noteToMidi(it.letter, it.octave), prevFret);
    if (position) prevFret = position.fret;
    return { ...it, position };
  });
}

function parseMelodies(raw: unknown, sections: ChordSection[]): Melody[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new SongFormatError("\"melodies\" pitää olla lista.");
  return raw.map((m, i) => {
    const where = `Melodia ${i + 1}`;
    if (!isObj(m)) throw new SongFormatError(`${where}: pitää olla objekti.`);
    const instrument: MelodyInstrument =
      m.instrument === "guitar" || m.instrument === "ukulele" ? m.instrument : "piano";
    // Section reference: id, or the section's label
    const ref = m.sectionId ?? m.section;
    const section = isStr(ref)
      ? sections.find((s) => s.id === ref) ?? sections.find((s) => s.label.toLowerCase() === ref.toLowerCase())
      : undefined;
    if (isStr(ref) && !section) throw new SongFormatError(`${where}: osaa "${ref}" ei löydy.`);
    let items = parseMelodyItems(m.items ?? m.notes, instrument, where);
    if (isFretted(instrument)) items = fillPositions(items, instrument);
    return {
      id: isStr(m.id) && m.id ? m.id : newId("melody"),
      name: isStr(m.name) && m.name ? m.name : `Melodia ${i + 1}`,
      instrument,
      sectionId: section?.id ?? null,
      items,
    };
  });
}

/** Normalise an already-parsed song object; throws a user-readable error. */
export function normalizeSong(raw: unknown): SongData {
  if (!isObj(raw)) throw new Error("Kappaleen tiedot pitää olla JSON-objekti.");
  if (typeof raw.version === "number" && raw.version > SONG_DATA_VERSION) {
    throw new Error("Kappale on tallennettu sovelluksen uudemmalla versiolla. Päivitä sivu ja yritä uudelleen.");
  }
  try {
    const sections = parseSections(raw.sections);
    const melodies = parseMelodies(raw.melodies, sections);
    if (sections.length === 0 && melodies.length === 0) {
      throw new SongFormatError("Kappaleessa ei ole osia eikä melodioita.");
    }
    return {
      version: SONG_DATA_VERSION,
      title: isStr(raw.title) ? raw.title : "",
      subtitle: isStr(raw.subtitle) ? raw.subtitle : "",
      sections,
      melodies,
      transpose: typeof raw.transpose === "number" ? Math.max(-11, Math.min(11, Math.round(raw.transpose))) : 0,
      diagramScale: parseDiagramScale(raw.diagramScale),
    };
  } catch (err) {
    if (err instanceof SongFormatError) throw new Error(err.message);
    throw err;
  }
}

/** Parse song JSON. Tolerates surrounding text and ```json fences, as pasted from a chat. */
export function parseSongData(text: string): SongData {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("Tekstistä ei löytynyt kappaleen tietoja (JSON).");
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error("Kappaleen tiedot eivät ole kelvollista JSONia. Pyydä tekoälyä tarkistamaan muoto.");
  }
  return normalizeSong(raw);
}

// ── PDF attachment ────────────────────────────────────────────────────────────

/** Attach the song data to a generated PDF as an embedded JSON file. */
export async function embedSongInPdf(pdf: Blob, song: SongData): Promise<Blob> {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(await pdf.arrayBuffer());
  await doc.attach(new TextEncoder().encode(JSON.stringify(song)), ATTACHMENT_NAME, {
    mimeType: "application/json",
    description: "Sointukortin muokattavat tiedot — avaa tämä PDF sovelluksessa jatkaaksesi muokkausta",
    creationDate: new Date(),
    modificationDate: new Date(),
  });
  const bytes = await doc.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

/** Read song data back from a PDF made by this app. */
export async function readSongFromPdf(file: Blob): Promise<SongData> {
  const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, PDFString, PDFHexString, decodePDFRawStream } =
    await import("pdf-lib");

  let doc;
  try {
    doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
  } catch {
    throw new Error("Tiedostoa ei voitu lukea PDF:nä.");
  }

  const names = doc.catalog.lookupMaybe(PDFName.of("Names"), PDFDict);
  const embedded = names?.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict);
  const list = embedded?.lookupMaybe(PDFName.of("Names"), PDFArray);

  for (let i = 0; list && i + 1 < list.size(); i += 2) {
    const name = list.lookup(i);
    const fileName = name instanceof PDFString || name instanceof PDFHexString ? name.decodeText() : "";
    if (fileName !== ATTACHMENT_NAME) continue;
    const spec = list.lookup(i + 1, PDFDict);
    const stream = spec.lookup(PDFName.of("EF"), PDFDict).lookup(PDFName.of("F"));
    if (!(stream instanceof PDFRawStream)) break;
    return parseSongData(new TextDecoder().decode(decodePDFRawStream(stream).decode()));
  }
  throw new Error(
    "PDF:ssä ei ole kappaleen tietoja. Vain tällä sovelluksella ladattuja PDF:iä voi avata, ja ne on ladattava uudelleen tämän päivityksen jälkeen."
  );
}

// ── Browser autosave ──────────────────────────────────────────────────────────

export function loadAutosave(): SongData | null {
  try {
    const json = window.localStorage.getItem(STORAGE_KEY);
    return json ? parseSongData(json) : null;
  } catch {
    return null;
  }
}

export function saveAutosave(song: SongData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(song));
  } catch {
    // Storage full or disabled — autosave is best-effort
  }
}
