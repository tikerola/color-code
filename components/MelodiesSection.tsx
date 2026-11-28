"use client";
import React, { useMemo, useState } from "react";
import { PianoKeyboardInput, FretboardInput, type NotePressHandler } from "./melody/inputs";
import { SequenceView } from "./melody/SequenceView";
import { useNotePlayer } from "./melody/audio";
import {
  INSTRUMENT_LABEL, createMelody, hasNotes, melodyDisplayName, transposeMelodyItems,
} from "../lib/services/melody";
import { defaultSectionLabel } from "../lib/services/sections";
import type { ChordSection, Melody, MelodyInstrument, MelodyItem } from "../lib/types";

const uid = () => Math.random().toString(36).slice(2);

interface MelodiesSectionProps {
  melodies: Melody[];
  onMelodiesChange: React.Dispatch<React.SetStateAction<Melody[]>>;
  sections: ChordSection[];
  transpose?: number;
}

export function MelodiesSection({ melodies, onMelodiesChange, sections, transpose = 0 }: MelodiesSectionProps) {
  const [activeId, setActiveId]       = useState<string | null>(null);
  const [history, setHistory]         = useState<Record<string, MelodyItem[][]>>({});
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [repeatCount, setRepeatCount] = useState(2);
  const [labelInput, setLabelInput]   = useState("");
  const play = useNotePlayer();

  const active = melodies.find((m) => m.id === activeId) ?? melodies[0];
  const activeHistory = history[active.id] ?? [];
  const locked = hasNotes(active);

  const displayedItems = useMemo(
    () => transposeMelodyItems(active.items, active.instrument, transpose),
    [active.items, active.instrument, transpose]
  );

  // ── Melody-level mutations ──────────────────────────────────────────────

  function updateActive(patch: Partial<Melody>) {
    onMelodiesChange((ms) => ms.map((m) => (m.id === active.id ? { ...m, ...patch } : m)));
  }

  function selectMelody(id: string) {
    setActiveId(id);
    setSelectedUid(null);
  }

  function addMelody() {
    // Attach to the first section that has no melody yet, otherwise to the end
    const free = sections.find((s) => !melodies.some((m) => m.sectionId === s.id));
    const melody = createMelody(`Melodia ${melodies.length + 1}`, free?.id ?? null);
    onMelodiesChange((ms) => [...ms, melody]);
    selectMelody(melody.id);
  }

  function removeMelody() {
    if (hasNotes(active) && !window.confirm(`Poistetaanko melodia "${melodyDisplayName(active, sections)}"?`)) return;
    const remaining = melodies.filter((m) => m.id !== active.id);
    onMelodiesChange(remaining.length > 0 ? remaining : [createMelody("Melodia 1", null)]);
    setActiveId(remaining[0]?.id ?? null);
    setSelectedUid(null);
  }

  // ── Item mutations (active melody) ──────────────────────────────────────

  function setItems(fn: (prev: MelodyItem[]) => MelodyItem[]) {
    const id = active.id;
    setHistory((h) => ({ ...h, [id]: [...(h[id] ?? []).slice(-49), active.items] }));
    onMelodiesChange((ms) => ms.map((m) => (m.id === id ? { ...m, items: fn(m.items) } : m)));
  }

  function undo() {
    if (activeHistory.length === 0) return;
    const prev = activeHistory[activeHistory.length - 1];
    setHistory((h) => ({ ...h, [active.id]: activeHistory.slice(0, -1) }));
    onMelodiesChange((ms) => ms.map((m) => (m.id === active.id ? { ...m, items: prev } : m)));
    setSelectedUid(null);
  }

  function insertAfterSelected(...newItems: MelodyItem[]) {
    const sel = selectedUid;
    setItems((prev) => {
      const idx = sel ? prev.findIndex((it) => it.uid === sel) : -1;
      if (idx === -1) return [...prev, ...newItems];
      return [...prev.slice(0, idx + 1), ...newItems, ...prev.slice(idx + 1)];
    });
    setSelectedUid(null);
  }

  function removeItem(itemUid: string) {
    if (selectedUid === itemUid) setSelectedUid(null);
    setItems((prev) => prev.filter((it) => it.uid !== itemUid));
  }

  function addLineBreak() {
    const item: MelodyItem = { kind: "linebreak", uid: uid() };
    const sel = selectedUid;
    setItems((prev) => {
      const idx = sel ? prev.findIndex((it) => it.uid === sel) : -1;
      if (idx === -1) return [...prev, item];
      return [...prev.slice(0, idx), item, ...prev.slice(idx)];
    });
    setSelectedUid(null);
  }

  function addLabel() {
    if (!labelInput.trim()) return;
    insertAfterSelected({ kind: "label", text: labelInput.trim(), uid: uid() });
    setLabelInput("");
  }

  const handleNotePress: NotePressHandler = (letter, octave, position) => {
    play(letter, octave);
    if (previewMode) return;
    if (selectedUid) {
      const sel = selectedUid;
      setItems((prev) => prev.map((it) => (it.uid === sel && it.kind === "note" ? { ...it, letter, octave, position } : it)));
      setSelectedUid(null);
    } else {
      setItems((prev) => [...prev, { kind: "note", letter, octave, position, uid: uid() }]);
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────

  const noteCount = active.items.filter((i) => i.kind === "note").length;
  const isReplacing = selectedUid !== null;
  const inputHint =
    previewMode ? "Esikatselutila — nuotteja ei tallenneta" :
    isReplacing ? "Paina korvataksesi valittu nuotti" :
    active.instrument !== "piano" ? "Paina nauhaa lisätäksesi nuotteja" :
                  "Paina koskettimia lisätäksesi nuotteja";

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-6" onClick={() => setSelectedUid(null)}>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Kuvionuottisarja</h3>
          <p className="text-sm text-gray-500">Rakenna melodioita kuvionuoteilla ja liitä ne sointukortin osiin</p>
        </div>
        <div className="flex items-center gap-3">
          {activeHistory.length > 0 && (
            <button onClick={undo} title="Kumoa viimeisin muutos" className="text-sm text-gray-400 hover:text-gray-600 transition-colors">
              ↩ Kumoa
            </button>
          )}
          {active.items.length > 0 && (
            <button
              onClick={() => { setItems(() => []); setSelectedUid(null); }}
              title="Poista tämän melodian kaikki nuotit, tahtiviivat ja toistot"
              className="text-sm text-red-400 hover:text-red-600 transition-colors"
            >
              Tyhjennä melodia
            </button>
          )}
        </div>
      </div>

      {/* Melody tabs */}
      <div className="flex items-end gap-1 flex-wrap border-b border-gray-200">
        {melodies.map((m) => {
          const isActive = m.id === active.id;
          return (
            <button
              key={m.id}
              onClick={(e) => { e.stopPropagation(); selectMelody(m.id); }}
              className={`text-sm font-semibold px-3 py-1.5 rounded-t-lg border border-b-0 -mb-px transition-colors ${
                isActive ? "bg-white text-gray-900 border-gray-200" : "bg-gray-50 text-gray-400 border-transparent hover:text-gray-600"
              }`}
            >
              {melodyDisplayName(m, sections)}
              {m.sectionId === null && (
                <span className="ml-1.5 text-xs font-normal text-gray-400">({INSTRUMENT_LABEL[m.instrument]})</span>
              )}
            </button>
          );
        })}
        <button
          onClick={(e) => { e.stopPropagation(); addMelody(); }}
          title="Luo uusi melodia"
          className="text-sm font-semibold px-3 py-1.5 text-blue-600 hover:text-blue-800 transition-colors"
        >
          + Uusi melodia
        </button>
      </div>

      {/* Melody settings */}
      <div className="flex items-center gap-x-5 gap-y-3 flex-wrap" onClick={(e) => e.stopPropagation()}>
        <label className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Nimi</span>
          {active.sectionId === null ? (
            <input
              type="text"
              value={active.name}
              onChange={(e) => updateActive({ name: e.target.value })}
              onBlur={(e) => { if (!e.target.value.trim()) updateActive({ name: `Melodia ${melodies.indexOf(active) + 1}` }); }}
              title="Loppuun jäävän melodian nimi — näkyy PDF:ssä"
              className="w-40 text-sm text-gray-800 border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          ) : (
            <span className="text-sm font-semibold text-gray-700" title="Osaan liitetty melodia saa nimensä osasta">
              {melodyDisplayName(active, sections)}
            </span>
          )}
        </label>

        <label className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Liitä</span>
          <select
            value={active.sectionId ?? ""}
            onChange={(e) => updateActive({ sectionId: e.target.value || null })}
            title="Minkä sointukortin osan alle melodia tulostetaan PDF:ssä"
            className="text-sm text-gray-800 border border-gray-300 rounded-lg px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {sections.map((s, i) => (
              <option key={s.id} value={s.id}>{s.label.trim() || defaultSectionLabel(i)}</option>
            ))}
            <option value="">Loppuun</option>
          </select>
        </label>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Soitin</span>
          <div
            className="flex items-center gap-1 bg-gray-100 rounded-full p-0.5"
            title={locked ? `Melodia on nauhoitettu soittimella ${INSTRUMENT_LABEL[active.instrument]}. Luo uusi melodia toiselle soittimelle.` : undefined}
          >
            {(["piano", "guitar", "ukulele"] as MelodyInstrument[]).map((inst) => {
              const isCurrent = active.instrument === inst;
              return (
                <button
                  key={inst}
                  onClick={() => updateActive({ instrument: inst })}
                  disabled={locked && !isCurrent}
                  className={`text-xs font-semibold px-3 py-1 rounded-full transition-colors ${
                    isCurrent ? "bg-white text-gray-800 shadow-sm" :
                    locked    ? "text-gray-300 cursor-not-allowed" :
                                "text-gray-400 hover:text-gray-600"
                  }`}
                >
                  {INSTRUMENT_LABEL[inst]}
                </button>
              );
            })}
          </div>
          {locked && <span className="text-xs text-gray-400">🔒</span>}
        </div>

        <button
          onClick={removeMelody}
          title="Poista tämä melodia"
          className="ml-auto text-sm text-red-400 hover:text-red-600 transition-colors"
        >
          Poista melodia
        </button>
      </div>

      {/* Input */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className={`text-xs font-semibold uppercase tracking-wide transition-colors ${
            previewMode ? "text-amber-500" : isReplacing ? "text-blue-500" : "text-gray-400"
          }`}>
            {inputHint}
          </p>
          <button
            onClick={(e) => { e.stopPropagation(); setPreviewMode((p) => !p); }}
            title={previewMode ? "Poistu esikatselutilasta — painallukset tallentuvat taas nuoteiksi" : "Siirry esikatselutilaan — voit soittaa tallentamatta nuotteja"}
            className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border transition-colors ${
              previewMode ? "bg-gray-50 text-gray-400 border-gray-200 hover:border-gray-300" : "bg-red-50 text-red-600 border-red-300"
            }`}
          >
            {!previewMode && (
              <svg width={8} height={8} viewBox="0 0 8 8" className="shrink-0"><circle cx={4} cy={4} r={4} fill="currentColor" /></svg>
            )}
            {previewMode ? "Nauhoitus pois" : "Nauhoitus päällä"}
          </button>
        </div>

        <div onClick={(e) => e.stopPropagation()}>
          {active.instrument === "piano"
            ? <PianoKeyboardInput onNotePress={handleNotePress} />
            : <FretboardInput instrument={active.instrument} onNotePress={handleNotePress} />}
        </div>
      </div>

      {/* Insert toolbar */}
      <div className="flex items-center gap-3 flex-wrap" onClick={(e) => e.stopPropagation()}>
        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Lisää:</span>

        <button
          onClick={() => insertAfterSelected({ kind: "barline", uid: uid() })}
          title="Lisää tahtiviiva sarjaan — erottaa tahteja toisistaan"
          className="flex items-center gap-1.5 text-sm text-gray-600 border border-gray-300 hover:bg-gray-50 rounded-lg px-3 py-1.5 transition-colors"
        >
          <span className="font-bold text-gray-400 text-base leading-none">|</span>
          Tahtiviiva
        </button>

        <div className="flex items-center gap-1.5 border border-gray-300 rounded-lg px-3 py-1.5">
          <span className="text-sm text-gray-500">×</span>
          <input
            type="number"
            value={repeatCount}
            onChange={(e) => setRepeatCount(Math.max(2, parseInt(e.target.value) || 2))}
            min={2}
            title="Toistomäärä — kuinka monta kertaa edellinen osio toistetaan"
            className="w-10 text-center border border-gray-200 rounded text-sm font-semibold text-gray-700 focus:outline-none focus:border-blue-400"
          />
          <button
            onClick={() => insertAfterSelected({ kind: "repeat", count: repeatCount, uid: uid() })}
            title={`Lisää toistomerkki — toistaa edellisen osion ${repeatCount} kertaa`}
            className="text-sm text-gray-600 hover:text-gray-900 font-medium transition-colors"
          >
            Toisto
          </button>
        </div>

        <button
          onClick={addLineBreak}
          title="Lisää rivinvaihto — aloittaa uuden rivin nuottisarjassa"
          className="flex items-center gap-1.5 text-sm text-gray-600 border border-gray-300 hover:bg-gray-50 rounded-lg px-3 py-1.5 transition-colors"
        >
          ↵ Uusi rivi
        </button>

        <div className="flex items-center gap-1.5 border border-gray-300 rounded-lg px-3 py-1.5">
          <input
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addLabel(); }}
            placeholder="Esim. Intro"
            title="Otsikko melodian sisälle, esim. Intro"
            className="w-24 text-sm text-gray-700 placeholder-gray-400 focus:outline-none"
          />
          <button
            onClick={addLabel}
            title="Lisää otsikko melodian sisälle"
            className="text-sm text-gray-600 hover:text-gray-900 font-medium transition-colors whitespace-nowrap"
          >
            Lisää otsikko
          </button>
        </div>
      </div>

      {/* Sequence */}
      {active.items.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
              Sarja ({noteCount} {noteCount === 1 ? "nuotti" : "nuottia"})
            </p>
            {transpose !== 0 && (
              <span className="text-xs font-semibold text-blue-500 bg-blue-50 px-2 py-0.5 rounded-full">
                Transponoitu {transpose > 0 ? "+" : ""}{transpose}
              </span>
            )}
          </div>
          <SequenceView
            items={displayedItems}
            instrument={active.instrument}
            selectedUid={selectedUid}
            onToggleSelect={(u) => setSelectedUid((prev) => (prev === u ? null : u))}
            onRemove={removeItem}
            onPlay={play}
          />
        </div>
      ) : (
        <div className="text-center py-6 text-gray-400 text-sm border-2 border-dashed border-gray-200 rounded-lg">
          {active.instrument === "piano"
            ? "Paina mitä tahansa koskettimia aloittaaksesi nuottien lisäämisen"
            : "Paina otelautaa aloittaaksesi nuottien lisäämisen"}
        </div>
      )}
    </div>
  );
}
