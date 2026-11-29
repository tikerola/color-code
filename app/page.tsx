"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ManualChordsSection } from "../components/ManualChordsSection";
import { MelodiesSection } from "../components/MelodiesSection";
import { HelpModal } from "../components/HelpModal";
import { PasteSongModal } from "../components/PasteSongModal";
import { createMelody } from "../lib/services/melody";
import { defaultSectionLabel } from "../lib/services/sections";
import {
  SONG_DATA_VERSION, loadAutosave, parseSongData, readSongFromPdf, saveAutosave, type SongData,
} from "../lib/services/song-file";
import type { ChordSection, DiagramScale, Melody } from "../lib/types";

const freshMelodies = () => [createMelody("Melodia 1", null)];

export default function HomePage() {
  const [title, setTitle]         = useState("");
  const [subtitle, setSubtitle]   = useState("");
  const [sections, setSections]   = useState<ChordSection[]>([]);
  const [melodies, setMelodies]   = useState<Melody[]>(freshMelodies);
  const [transpose, setTranspose] = useState(0);
  const [diagramScale, setDiagramScale] = useState<DiagramScale>({});
  const [restored, setRestored]   = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const songData: SongData = useMemo(
    () => ({ version: SONG_DATA_VERSION, title, subtitle, sections, melodies, transpose, diagramScale }),
    [title, subtitle, sections, melodies, transpose, diagramScale]
  );

  function applySong(song: SongData) {
    setTitle(song.title);
    setSubtitle(song.subtitle);
    setSections(song.sections);
    setMelodies(song.melodies.length > 0 ? song.melodies : freshMelodies());
    setTranspose(song.transpose);
    setDiagramScale(song.diagramScale ?? {});
  }

  // Restore the autosaved song once on mount. localStorage exists only in the browser, so this
  // cannot be lazy initial state: the static export would then hydrate with mismatching markup.
  /* eslint-disable react-hooks/set-state-in-effect -- one-time sync from browser storage */
  useEffect(() => {
    const saved = loadAutosave();
    if (saved) applySong(saved);
    setRestored(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Autosave every change — but not before the saved song has been restored
  useEffect(() => {
    if (restored) saveAutosave(songData);
  }, [restored, songData]);

  const hasContent =
    sections.length > 0 || title.trim() !== "" || melodies.some((m) => m.items.length > 0);

  function newSong() {
    if (hasContent && !window.confirm("Aloitetaanko uusi kappale? Nykyinen kappale poistetaan.")) return;
    applySong({ version: SONG_DATA_VERSION, title: "", subtitle: "", sections: [], melodies: [], transpose: 0 });
    setImportError(null);
  }

  /** Replace the current song, asking first if it has content. Returns false if cancelled. */
  function importSong(song: SongData, fallbackName = "kappale"): boolean {
    if (hasContent && !window.confirm(`Avataanko "${song.title || fallbackName}"? Nykyinen kappale korvataan.`)) return false;
    applySong(song);
    setImportError(null);
    return true;
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow choosing the same file again
    if (!file) return;
    setImportError(null);
    setImporting(true);
    try {
      const isJson = file.name.toLowerCase().endsWith(".json") || file.type === "application/json";
      const song = isJson ? parseSongData(await file.text()) : await readSongFromPdf(file);
      importSong(song, file.name);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Tiedoston avaaminen epäonnistui.");
    } finally {
      setImporting(false);
    }
  }

  function removeSection(id: string) {
    const idx = sections.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const name = sections[idx].label.trim() || defaultSectionLabel(idx);
    setSections((prev) => prev.filter((s) => s.id !== id));
    // Melodies of a removed section are kept and moved to the end, named after the section
    setMelodies((prev) => prev.map((m) => (m.sectionId === id ? { ...m, sectionId: null, name } : m)));
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="text-left mb-10 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-4xl font-bold text-gray-900 mb-2">Sointukortti PDF</h1>
            <p className="text-gray-500 text-lg">
              Luo värikoodattuja sointukaavioita ja pianon kuvionuottisarjoja
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              title="Avaa tällä sovelluksella ladattu PDF (tai kappaleen JSON-tiedosto) ja jatka muokkausta"
              className="text-sm font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 disabled:opacity-50 rounded-lg px-3 py-2 transition-colors"
            >
              {importing ? "Avataan…" : "Avaa PDF"}
            </button>
            <PasteSongModal onImport={(song) => importSong(song)} />
            <button
              onClick={newSong}
              title="Tyhjennä kaikki ja aloita uusi kappale"
              className="text-sm font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg px-3 py-2 transition-colors"
            >
              Uusi kappale
            </button>
            <input ref={fileInputRef} type="file" accept="application/pdf,.pdf,application/json,.json" onChange={handleImport} className="hidden" />
            <HelpModal />
          </div>
        </header>

        {importError && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-5 py-4 flex items-start justify-between gap-4">
            <span><strong>Tiedoston avaaminen epäonnistui: </strong>{importError}</span>
            <button onClick={() => setImportError(null)} aria-label="Sulje" className="text-red-400 hover:text-red-600">×</button>
          </div>
        )}

        <ManualChordsSection
          sections={sections}
          onSectionsChange={setSections}
          onSectionRemove={removeSection}
          title={title}
          onTitleChange={setTitle}
          subtitle={subtitle}
          onSubtitleChange={setSubtitle}
          melodies={melodies}
          songData={songData}
          transpose={transpose}
          onTransposeChange={setTranspose}
          diagramScale={diagramScale}
          onDiagramScaleChange={setDiagramScale}
        />

        <MelodiesSection
          melodies={melodies}
          onMelodiesChange={setMelodies}
          sections={sections}
          transpose={transpose}
        />
      </div>
    </main>
  );
}
