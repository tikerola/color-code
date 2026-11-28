"use client";
import { useMemo, useState } from "react";
import { ChordSheet } from "./ChordSheet";
import { getChordColor } from "../lib/services/chord-colors";
import { applyTransposition } from "../lib/services/transpose";
import { transposeMelody } from "../lib/services/melody";
import { buildDiagrams, defaultSectionLabel, uniqueChords } from "../lib/services/sections";
import { generatePdfBlob } from "../lib/services/pdf-generator";
import { embedSongInPdf, type SongData } from "../lib/services/song-file";
import type { ChordSection, Melody, PreviewResponse } from "../lib/types";

function parseChordInput(raw: string): string[] {
  return raw
    .split(/[\s,;|]+/)
    .map((t) => t.trim())
    .filter((t) => /^[A-Ha-h]/.test(t))
    .map((t) => {
      // Root letter uppercase, accidental kept, quality lowercase: "AM" / "am" → "Am"
      const [, letter, accidental, quality] = t.match(/^([A-Ha-h])([#b]?)(.*)$/)!;
      const root = letter.toUpperCase() === "H" ? "B" : letter.toUpperCase();
      return root + accidental + quality.toLowerCase();
    });
}

function buildChordData(title: string, subtitle: string, sections: ChordSection[]): PreviewResponse {
  const unique = uniqueChords(sections);
  return {
    song: { title, subtitle, artist: "", url: "", chords: unique },
    progression: { sections, repeatCount: 1 },
    chords: unique.map((name) => ({ name, color: getChordColor(name) })),
    diagrams: buildDiagrams(sections),
  };
}

// Random ids: songs restored from a PDF or autosave keep their ids, so a counter could collide
const newSectionId = () => `section-${Math.random().toString(36).slice(2, 10)}`;

const inputClass =
  "rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500";

interface ManualChordsSectionProps {
  sections: ChordSection[];
  onSectionsChange: React.Dispatch<React.SetStateAction<ChordSection[]>>;
  onSectionRemove: (id: string) => void;
  title: string;
  onTitleChange: (title: string) => void;
  subtitle: string;
  onSubtitleChange: (subtitle: string) => void;
  melodies: Melody[];
  /** Full editable song, embedded in the downloaded PDF so it can be opened again */
  songData: SongData;
  transpose: number;
  onTransposeChange: (n: number) => void;
}

export function ManualChordsSection({
  sections, onSectionsChange: setSections, onSectionRemove, title, onTitleChange: setTitle,
  subtitle, onSubtitleChange: setSubtitle, melodies, songData, transpose, onTransposeChange,
}: ManualChordsSectionProps) {
  const [chordsInput, setChordsInput]     = useState("");
  const [titleInput, setTitleInput]       = useState("");
  const [subtitleInput, setSubtitleInput] = useState("");
  const [downloading, setDownloading]     = useState(false);
  const [error, setError]                 = useState<string | null>(null);

  const hasSections = sections.length > 0;

  const data = useMemo(
    () => (hasSections ? buildChordData(title, subtitle, sections) : null),
    [hasSections, title, subtitle, sections]
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const chords = parseChordInput(chordsInput);
    if (chords.length === 0) return;
    if (!hasSections) {
      setTitle(titleInput.trim());
      setSubtitle(subtitleInput.trim());
    }
    setSections((prev) => [
      ...prev,
      { id: newSectionId(), label: defaultSectionLabel(prev.length), sequence: chords, instruments: [] },
    ]);
    setChordsInput("");
    setError(null);
  }

  function updateSection(id: string, patch: Partial<ChordSection>) {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function removeSection(id: string) {
    onSectionRemove(id);
    if (sections.length === 1) {
      // Back to the initial state: a fresh song
      setTitle("");
      setSubtitle("");
      setTitleInput("");
      setSubtitleInput("");
    }
  }

  async function handleDownload(transpose: number) {
    if (!data) return;
    setDownloading(true);
    setError(null);
    try {
      const transposed = applyTransposition(data, transpose);
      const pdf = await generatePdfBlob({ ...transposed, melodies: melodies.map((m) => transposeMelody(m, transpose)) });
      const blob = await embedSongInPdf(pdf, songData);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${title.replace(/[^a-zA-Z0-9_\- ]/g, "").trim() || "chord-sheet"}.pdf`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF generation failed");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <h2 className="text-xl font-bold text-gray-900 mb-1">Sointukortti</h2>
        <p className="text-sm text-gray-500 mb-5">
          {hasSections
            ? "Lisää kappaleeseen uusi osa kirjoittamalla sen soinnut"
            : "Kirjoita sointujen nimet luodaksesi värikoodatut sointukaaviot ja tulostettavan PDF:n"}
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={chordsInput}
            onChange={(e) => setChordsInput(e.target.value)}
            placeholder={hasSections ? "Seuraavan osan soinnut, esim.  F  G  C  Am" : "Esim.  C  Am  F  G  Em  Dm"}
            title="Soinnut välilyönnillä tai pilkulla erotettuna, esim. C Am F G Em Dm"
            className={`flex-1 ${inputClass}`}
            required
          />
          {!hasSections && (
            <>
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Otsikko (valinnainen)"
                title="Kappaleen otsikko — näkyy PDF:n yläreunassa"
                className={`sm:w-44 ${inputClass}`}
              />
              <input
                type="text"
                value={subtitleInput}
                onChange={(e) => setSubtitleInput(e.target.value)}
                placeholder="Alaotsikko / tekijät (valinnainen)"
                title="Alaotsikko tai tekijätiedot — näkyy otsikon alla PDF:ssä"
                className={`sm:w-52 ${inputClass}`}
              />
            </>
          )}
          <button
            type="submit"
            title={hasSections ? "Lisää uusi osa kappaleeseen" : "Luo sointukaaviot syötetyistä soinnuista"}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-xl transition-colors whitespace-nowrap"
          >
            {hasSections ? "Lisää osa" : "Luo"}
          </button>
        </form>

        {error && (
          <div className="mt-4 bg-red-50 border border-red-200 text-red-700 rounded-xl px-5 py-4">
            <strong>Virhe: </strong>{error}
          </div>
        )}
      </div>

      {data && (
        <ChordSheet
          data={data}
          transpose={transpose}
          onTransposeChange={onTransposeChange}
          onTitleChange={setTitle}
          onSubtitleChange={setSubtitle}
          onSectionChange={updateSection}
          onSectionRemove={removeSection}
          onDownload={handleDownload}
          downloading={downloading}
        />
      )}
    </div>
  );
}
