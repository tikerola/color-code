"use client";
import React from "react";
import { getNoteColor } from "../../lib/services/chord-colors";
import { MAX_FRET, STRING_DEFS, displayLetter, midiToNote, noteLabel } from "../../lib/services/melody";
import type { FretPosition } from "../../lib/types";

export type NotePressHandler = (letter: string, octave: number, position?: FretPosition) => void;

// ── Piano keyboard ────────────────────────────────────────────────────────────

const WHITE_KEYS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const WHITE_KEY_W = 36;
const WHITE_KEY_H = 100;
const BLACK_KEY_W = 22;
const BLACK_KEY_H = 62;
const OCTAVE_W = WHITE_KEY_W * 7;
const KEYBOARD_OCTAVES = [3, 4, 5] as const;

const BLACK_KEY_OFFSETS = [
  { letter: "C#", left: 25 },
  { letter: "D#", left: 61 },
  { letter: "F#", left: 133 },
  { letter: "G#", left: 169 },
  { letter: "A#", left: 205 },
];

const octaveLabel = (oct: number): string => (oct <= 3 ? "c" : `c${oct - 3}`);

export function PianoKeyboardInput({ onNotePress }: { onNotePress: NotePressHandler }) {
  const totalW = OCTAVE_W * KEYBOARD_OCTAVES.length;
  return (
    <div className="overflow-x-auto">
      <div style={{ width: totalW }} className="flex mb-1">
        {KEYBOARD_OCTAVES.map((oct) => (
          <div key={oct} style={{ width: OCTAVE_W }} className="text-xs text-gray-400 font-semibold pl-1">
            {octaveLabel(oct)}
          </div>
        ))}
      </div>
      <div className="relative select-none" style={{ width: totalW, height: WHITE_KEY_H }}>
        {KEYBOARD_OCTAVES.map((oct, octIdx) => {
          const octOffset = octIdx * OCTAVE_W;
          return (
            <React.Fragment key={oct}>
              {WHITE_KEYS.map((letter, i) => (
                <button
                  key={`${letter}${oct}`}
                  onClick={() => onNotePress(letter, oct)}
                  title={noteLabel(letter, oct)}
                  style={{ position: "absolute", left: octOffset + i * WHITE_KEY_W, top: 0, width: WHITE_KEY_W - 1, height: WHITE_KEY_H }}
                  className="bg-white hover:bg-blue-50 active:bg-blue-100 border border-gray-300 rounded-b-md flex items-end justify-center pb-2 text-xs text-gray-500 font-medium transition-colors"
                >
                  {displayLetter(letter)}
                </button>
              ))}
              {BLACK_KEY_OFFSETS.map(({ letter, left }) => (
                <button
                  key={`${letter}${oct}`}
                  onClick={() => onNotePress(letter, oct)}
                  title={noteLabel(letter, oct)}
                  style={{ position: "absolute", left: octOffset + left, top: 0, width: BLACK_KEY_W, height: BLACK_KEY_H, zIndex: 1 }}
                  className="bg-gray-900 hover:bg-gray-700 active:bg-gray-600 rounded-b-md text-gray-400 text-[9px] flex items-end justify-center pb-1 transition-colors"
                >
                  {letter}
                </button>
              ))}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

// ── Fretboard (guitar & ukulele) ──────────────────────────────────────────────

const FB_LABEL_W = 28;
const FB_OPEN_W  = 38;
const FB_NUT_W   = 4;
const FB_FRET_W  = 42;
const FB_ROW_H   = 22;

const MARKERS: Record<"guitar" | "ukulele", Set<number>> = {
  guitar: new Set([3, 5, 7, 9]),
  ukulele: new Set([5, 7, 10]),
};

export function FretboardInput({
  instrument,
  onNotePress,
}: {
  instrument: "guitar" | "ukulele";
  onNotePress: NotePressHandler;
}) {
  const stringDefs = STRING_DEFS[instrument];
  const frets = MAX_FRET;
  const markers = MARKERS[instrument];
  const totalW  = FB_LABEL_W + FB_OPEN_W + FB_NUT_W + frets * FB_FRET_W;
  const totalH  = stringDefs.length * FB_ROW_H;
  const inlayCY = Math.floor(stringDefs.length / 2) * FB_ROW_H;

  function fretButton(si: number, fret: number, width: number, faintClass: string) {
    const { letter, octave } = midiToNote(stringDefs[si].openMidi + fret);
    const color = getNoteColor(letter);
    return (
      <button
        key={fret}
        onClick={() => onNotePress(letter, octave, { string: si, fret })}
        title={`${noteLabel(letter, octave)}${fret === 0 ? " (avoin)" : ` — ${fret}. nauha`}`}
        style={{ width, height: FB_ROW_H }}
        className="relative flex items-center justify-center hover:bg-blue-50/70 active:bg-blue-100/70 transition-colors group shrink-0"
      >
        <div
          className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-white text-xs font-bold ${faintClass} group-hover:opacity-100 transition-opacity`}
          style={{ backgroundColor: color }}
        >
          {displayLetter(letter).replace("#", "♯")}
        </div>
      </button>
    );
  }

  return (
    <div className="overflow-x-auto select-none">
      {/* Fret numbers */}
      <div className="flex mb-1" style={{ width: totalW }}>
        <div style={{ width: FB_LABEL_W }} />
        <div style={{ width: FB_OPEN_W }} className="text-center text-xs text-gray-400">0</div>
        <div style={{ width: FB_NUT_W }} />
        {Array.from({ length: frets }, (_, i) => (
          <div key={i} style={{ width: FB_FRET_W }} className="text-center text-xs text-gray-400">{i + 1}</div>
        ))}
      </div>

      <div style={{ position: "relative", width: totalW, height: totalH }}>
        {/* String lines */}
        {stringDefs.map((_, si) => (
          <div key={si} style={{
            position: "absolute", left: FB_LABEL_W, top: si * FB_ROW_H + FB_ROW_H / 2,
            width: totalW - FB_LABEL_W, height: 1 + (stringDefs.length - 1 - si) * 0.2,
            backgroundColor: "#ccc", pointerEvents: "none",
          }} />
        ))}

        {/* Nut */}
        <div style={{
          position: "absolute", left: FB_LABEL_W + FB_OPEN_W, top: 0, width: FB_NUT_W, height: totalH,
          backgroundColor: "#555", pointerEvents: "none",
        }} />

        {/* Fret wires */}
        {Array.from({ length: frets }, (_, i) => (
          <div key={i} style={{
            position: "absolute", left: FB_LABEL_W + FB_OPEN_W + FB_NUT_W + (i + 1) * FB_FRET_W, top: 0,
            width: 1, height: totalH, backgroundColor: "#e5e7eb", pointerEvents: "none",
          }} />
        ))}

        {/* Inlay dots */}
        {Array.from({ length: frets }, (_, i) => {
          const fret = i + 1;
          const cx = FB_LABEL_W + FB_OPEN_W + FB_NUT_W + (fret - 0.5) * FB_FRET_W;
          const dot = (left: number, key?: string) => (
            <div key={key} style={{ position: "absolute", left, top: inlayCY - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: "#ddd", pointerEvents: "none" }} />
          );
          if (fret === 12) return <React.Fragment key={fret}>{dot(cx - 9)}{dot(cx + 1)}</React.Fragment>;
          return markers.has(fret) ? <React.Fragment key={fret}>{dot(cx - 4)}</React.Fragment> : null;
        })}

        {/* String labels + buttons */}
        {stringDefs.map((str, si) => (
          <div key={si} style={{ position: "absolute", top: si * FB_ROW_H, left: 0, height: FB_ROW_H, display: "flex", alignItems: "center" }}>
            <div style={{ width: FB_LABEL_W }} className="text-xs font-bold text-gray-500 text-center shrink-0">{str.name}</div>
            {fretButton(si, 0, FB_OPEN_W, "opacity-20")}
            <div style={{ width: FB_NUT_W, height: FB_ROW_H, flexShrink: 0 }} />
            {Array.from({ length: frets }, (_, fi) => fretButton(si, fi + 1, FB_FRET_W, "opacity-0"))}
          </div>
        ))}
      </div>
    </div>
  );
}
