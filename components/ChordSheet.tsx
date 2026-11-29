"use client";
import React, { useMemo } from "react";
import type { ChordSection, DiagramInstrument, DiagramScale, PreviewResponse } from "../lib/types";
import { DIAGRAM_SCALE_MAX, DIAGRAM_SCALE_MIN, clampDiagramScale } from "../lib/services/song-file";
import { applyTransposition } from "../lib/services/transpose";
import { defaultSectionLabel, findDiagram } from "../lib/services/sections";

interface Props {
  data: PreviewResponse;
  transpose: number;
  onTransposeChange: (n: number) => void;
  diagramScale: DiagramScale;
  onDiagramScaleChange: (scale: DiagramScale) => void;
  onTitleChange: (title: string) => void;
  onSubtitleChange: (subtitle: string) => void;
  onSectionChange: (id: string, patch: Partial<ChordSection>) => void;
  onSectionRemove: (id: string) => void;
  onDownload?: (transpose: number) => void;
  downloading?: boolean;
}

// B natural → H (Finnish notation); Bb stays as Bb
const displayChordName = (n: string) =>
  n.startsWith("B") && n[1] !== "b" ? "H" + n.slice(1) : n;

// Text input that looks like plain text until hovered/focused
const inlineEditClass =
  "bg-transparent rounded px-1 -mx-1 border border-transparent hover:border-gray-200 focus:border-blue-400 focus:outline-none";

const ALL_INSTRUMENTS = [
  { key: "guitar",  label: "Kitara"  },
  { key: "ukulele", label: "Ukulele" },
  { key: "piano",   label: "Piano"   },
  { key: "bass",    label: "Basso"   },
] as const;

export function ChordSheet({
  data, transpose, onTransposeChange, diagramScale, onDiagramScaleChange, onTitleChange, onSubtitleChange,
  onSectionChange, onSectionRemove, onDownload, downloading,
}: Props) {
  const setTranspose = onTransposeChange;

  const { song, progression, chords, diagrams } = useMemo(
    () => applyTransposition(data, transpose),
    [data, transpose]
  );

  const chordMap = new Map(chords.map((c) => [c.name, c]));
  // All sections share the same column count so chords line up vertically
  const n = Math.max(...progression.sections.map((s) => s.sequence.length));
  const gridTemplateColumns = `8rem repeat(${n}, minmax(80px, 1fr))`;

  const transposeLabel = `${transpose > 0 ? "+" : ""}${transpose}`;

  // Instruments shown in any section get a PDF size control
  const usedInstruments = ALL_INSTRUMENTS.filter(({ key }) =>
    progression.sections.some((s) => s.instruments.includes(key))
  );
  const scaleOf = (key: DiagramInstrument) => diagramScale[key] ?? 1;
  const setScale = (key: DiagramInstrument, value: number) =>
    onDiagramScaleChange({ ...diagramScale, [key]: clampDiagramScale(value) });

  return (
    <div className="w-full max-w-5xl mx-auto bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Song header */}
      <div className="p-6 flex items-start justify-between gap-4 flex-wrap">
        <div className="flex-1 min-w-0">
          <input
            type="text"
            value={song.title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Otsikko"
            title="Muokkaa kappaleen otsikkoa"
            aria-label="Otsikko"
            className={`block w-full max-w-md text-2xl font-bold text-gray-900 placeholder-gray-300 ${inlineEditClass}`}
          />
          <input
            type="text"
            value={song.subtitle ?? ""}
            onChange={(e) => onSubtitleChange(e.target.value)}
            placeholder="Alaotsikko / tekijät"
            title="Muokkaa alaotsikkoa"
            aria-label="Alaotsikko"
            className={`block w-full max-w-md text-base text-gray-500 placeholder-gray-300 mt-0.5 ${inlineEditClass}`}
          />
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          {/* Transpose control */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
              Transponointi
            </span>
            <button
              onClick={() => setTranspose(Math.max(-11, transpose - 1))}
              className="w-7 h-7 rounded-full border border-gray-300 hover:bg-gray-100 text-gray-600 font-bold flex items-center justify-center transition-colors"
              aria-label="Transponoi alas"
              title="Transponoi puolisävelaskel alaspäin"
            >
              −
            </button>
            <span
              className="w-16 text-center text-sm font-semibold text-gray-700"
              title={transpose === 0 ? "Alkuperäinen sävelkorkeus" : `Transponoitu ${transpose > 0 ? "+" : ""}${transpose} puolisävelaskelta`}
            >
              {transposeLabel}
            </span>
            <button
              onClick={() => setTranspose(Math.min(11, transpose + 1))}
              className="w-7 h-7 rounded-full border border-gray-300 hover:bg-gray-100 text-gray-600 font-bold flex items-center justify-center transition-colors"
              aria-label="Transponoi ylös"
              title="Transponoi puolisävelaskel ylöspäin"
            >
              +
            </button>
          </div>

          {/* Download */}
          {onDownload && (
            <button
              onClick={() => onDownload(transpose)}
              disabled={downloading}
              className="shrink-0 flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold px-5 py-2.5 rounded-lg transition-colors"
              title="Lataa sointukortti PDF-tiedostona"
            >
              {downloading ? <><Spinner /> Luodaan PDF…</> : <><DownloadIcon /> Lataa PDF</>}
            </button>
          )}
        </div>
      </div>

      {/* PDF diagram size per instrument */}
      {usedInstruments.length > 0 && (
        <div className="border-t border-gray-100 px-6 py-3 flex items-center gap-x-5 gap-y-2 flex-wrap">
          <span
            className="text-xs font-semibold text-gray-400 uppercase tracking-wide"
            title="Sointukaavioiden koko tulostettavassa PDF:ssä. 100 % = kaaviot täyttävät sointujen sarakkeet."
          >
            Kaavioiden koko PDF:ssä
          </span>
          {usedInstruments.map(({ key, label }) => {
            const scale = scaleOf(key);
            return (
              <div key={key} className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-gray-600 w-14">{label}</span>
                <button
                  onClick={() => setScale(key, scale - 0.1)}
                  disabled={scale <= DIAGRAM_SCALE_MIN}
                  className="w-6 h-6 rounded-full border border-gray-300 hover:bg-gray-100 disabled:opacity-40 text-gray-600 font-bold flex items-center justify-center transition-colors"
                  aria-label={`Pienennä ${label}-kaavioita`}
                  title={`Pienennä ${label}-kaavioita PDF:ssä`}
                >
                  −
                </button>
                <button
                  onClick={() => setScale(key, 1)}
                  className="w-12 text-center text-sm font-semibold text-gray-700 rounded hover:bg-gray-100"
                  title="Palauta oletuskokoon (100 %)"
                >
                  {Math.round(scale * 100)} %
                </button>
                <button
                  onClick={() => setScale(key, scale + 0.1)}
                  disabled={scale >= DIAGRAM_SCALE_MAX}
                  className="w-6 h-6 rounded-full border border-gray-300 hover:bg-gray-100 disabled:opacity-40 text-gray-600 font-bold flex items-center justify-center transition-colors"
                  aria-label={`Suurenna ${label}-kaavioita`}
                  title={`Suurenna ${label}-kaavioita PDF:ssä`}
                >
                  +
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Sections */}
      {progression.sections.map((section, sectionIdx) => {
        const fallbackLabel = defaultSectionLabel(sectionIdx);
        const padding = Array.from({ length: n - section.sequence.length }, (_, i) => <div key={`pad-${i}`} />);
        const instruments = section.instruments
          .map((key) => ALL_INSTRUMENTS.find((inst) => inst.key === key))
          .filter((inst): inst is typeof ALL_INSTRUMENTS[number] => inst !== undefined);

        return (
          <div key={section.id} className="border-t border-gray-100 p-6 overflow-x-auto">
            <div className="grid items-center gap-x-4 gap-y-2" style={{ gridTemplateColumns }}>
              {/* Section name + chord row */}
              <div className="flex items-center gap-1 self-center min-w-0">
                <input
                  type="text"
                  value={section.label}
                  onChange={(e) => onSectionChange(section.id, { label: e.target.value })}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) onSectionChange(section.id, { label: fallbackLabel });
                  }}
                  title="Muokkaa osan nimeä"
                  aria-label="Osan nimi"
                  className={`min-w-0 flex-1 text-xs font-semibold text-gray-500 uppercase tracking-wide ${inlineEditClass}`}
                />
                <button
                  onClick={() => onSectionRemove(section.id)}
                  title={`Poista osa ${section.label || fallbackLabel}`}
                  aria-label="Poista osa"
                  className="shrink-0 w-5 h-5 rounded-full text-gray-300 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                >
                  ×
                </button>
              </div>
              {section.sequence.map((name, i) => {
                const chord = chordMap.get(name);
                return (
                  <div
                    key={i}
                    className="rounded-full px-3 py-1 font-bold text-sm text-center text-white shadow-sm"
                    style={{ backgroundColor: chord?.color ?? "#999" }}
                  >
                    {displayChordName(name)}
                  </div>
                );
              })}
              {padding}

              {/* Instrument rows */}
              {instruments.map(({ key, label }) => (
                <React.Fragment key={key}>
                  <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide self-start pt-3">
                    {label}
                  </div>
                  {section.sequence.map((name, i) => {
                    const d = findDiagram(diagrams, key, name, sectionIdx, i);
                    return (
                      <div
                        key={i}
                        className="flex justify-center"
                        dangerouslySetInnerHTML={{ __html: d?.svg ?? "" }}
                      />
                    );
                  })}
                  {padding}
                </React.Fragment>
              ))}
            </div>

            {/* Instrument toggles */}
            <div className="flex items-center gap-2 flex-wrap mt-4">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide mr-1">Instrumentit:</span>
              {ALL_INSTRUMENTS.map(({ key, label }) => {
                const active = section.instruments.includes(key);
                return (
                  <button
                    key={key}
                    onClick={() =>
                      onSectionChange(section.id, {
                        instruments: active
                          ? section.instruments.filter((k) => k !== key)
                          : [...section.instruments, key],
                      })
                    }
                    title={active ? `Piilota ${label}-kaaviot` : `Näytä ${label}-kaaviot`}
                    className={`text-xs font-semibold px-3 py-1 rounded-full border transition-colors ${
                      active
                        ? "bg-gray-800 text-white border-gray-800"
                        : "bg-white text-gray-400 border-gray-300 hover:border-gray-400 hover:text-gray-600"
                    }`}
                  >
                    {active ? `− ${label}` : `+ ${label}`}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
    </svg>
  );
}
