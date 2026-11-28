import type { ChordSection, Melody } from "../types";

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
}

export const SONG_DATA_VERSION = 1;
const ATTACHMENT_NAME = "sointukortti.json";
const STORAGE_KEY = "sointukortti:song";

// ── Validation ────────────────────────────────────────────────────────────────

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isStr = (v: unknown): v is string => typeof v === "string";

/** Parse and sanity-check song JSON; throws a user-readable error. */
export function parseSongData(json: string): SongData {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error("Kappaleen tiedot ovat vioittuneet.");
  }
  if (!isObj(raw) || typeof raw.version !== "number") throw new Error("Tuntematon tiedostomuoto.");
  if (raw.version > SONG_DATA_VERSION) {
    throw new Error("Kappale on tallennettu sovelluksen uudemmalla versiolla. Päivitä sivu ja yritä uudelleen.");
  }
  const sectionsOk = Array.isArray(raw.sections) && raw.sections.every((s) =>
    isObj(s) && isStr(s.id) && isStr(s.label) && Array.isArray(s.sequence) && Array.isArray(s.instruments));
  const melodiesOk = Array.isArray(raw.melodies) && raw.melodies.every((m) =>
    isObj(m) && isStr(m.id) && isStr(m.name) && isStr(m.instrument) && Array.isArray(m.items));
  if (!sectionsOk || !melodiesOk) throw new Error("Kappaleen tiedot ovat puutteelliset.");

  return {
    version: SONG_DATA_VERSION,
    title: isStr(raw.title) ? raw.title : "",
    subtitle: isStr(raw.subtitle) ? raw.subtitle : "",
    sections: raw.sections as ChordSection[],
    melodies: raw.melodies as Melody[],
    transpose: typeof raw.transpose === "number" ? raw.transpose : 0,
  };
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
