"use client";
import React from "react";
import { getNoteColor } from "../../lib/services/chord-colors";
import { STRING_DEFS, TAB_LINE_ORDER, buildRows, isFretted, noteLabel } from "../../lib/services/melody";
import type { FretPosition, MelodyInstrument, MelodyItem } from "../../lib/types";

const TOP_H = 78;      // height of the figure-note area of each column
const TAB_LINE_H = 13; // spacing of tab lines

// ── Figure note ───────────────────────────────────────────────────────────────

export function FigureNoteSymbol({ letter, octave }: { letter: string; octave: number }) {
  const color = getNoteColor(letter);
  let shape: React.ReactNode;
  if (octave <= 2) {
    shape = (
      <>
        <line x1={6} y1={6} x2={34} y2={34} stroke={color} strokeWidth={8} strokeLinecap="round" />
        <line x1={34} y1={6} x2={6} y2={34} stroke={color} strokeWidth={8} strokeLinecap="round" />
      </>
    );
  } else if (octave === 3) {
    shape = <rect x={4} y={4} width={32} height={32} fill={color} rx={3} />;
  } else if (octave === 4) {
    shape = <circle cx={20} cy={20} r={17} fill={color} />;
  } else if (octave === 5) {
    shape = <polygon points="20,3 37,37 3,37" fill={color} />;
  } else {
    shape = <polygon points="20,2 38,20 20,38 2,20" fill={color} />;
  }
  return <svg width={40} height={40} viewBox="0 0 40 40">{shape}</svg>;
}

// ── Small remove button shown on hover ────────────────────────────────────────

function RemoveButton({ label, onRemove, className = "-top-1 -right-1" }: { label: string; onRemove: () => void; className?: string }) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onRemove(); }}
      aria-label={label}
      className={`absolute ${className} w-4 h-4 bg-gray-200 hover:bg-red-100 rounded-full text-gray-500 hover:text-red-500 text-xs hidden group-hover:flex items-center justify-center leading-none z-10`}
    >
      ×
    </button>
  );
}

// ── Tab staff segment under one column ────────────────────────────────────────

function TabSegment({
  instrument, position, barline,
}: {
  instrument: "guitar" | "ukulele";
  position?: FretPosition;
  barline?: boolean;
}) {
  const order = TAB_LINE_ORDER[instrument];
  const h = order.length * TAB_LINE_H;
  return (
    <div className="relative w-full" style={{ height: h }}>
      {order.map((_, line) => (
        <div key={line} className="absolute left-0 right-0 bg-gray-300" style={{ top: line * TAB_LINE_H + TAB_LINE_H / 2, height: 1 }} />
      ))}
      {barline && (
        <div className="absolute bg-gray-400" style={{ left: "50%", width: 2, top: TAB_LINE_H / 2, height: h - TAB_LINE_H, transform: "translateX(-50%)" }} />
      )}
      {position && (
        <span
          className="absolute left-1/2 -translate-x-1/2 bg-white px-0.5 text-[11px] font-bold text-gray-800 leading-none flex items-center"
          style={{ top: order.indexOf(position.string) * TAB_LINE_H, height: TAB_LINE_H }}
        >
          {position.fret}
        </span>
      )}
    </div>
  );
}

function TabHeader({ instrument }: { instrument: "guitar" | "ukulele" }) {
  const order = TAB_LINE_ORDER[instrument];
  return (
    <div className="flex flex-col pr-1">
      <div style={{ height: TOP_H }} />
      {order.map((si) => (
        <div key={si} className="text-[10px] font-bold text-gray-400 leading-none flex items-center justify-end" style={{ height: TAB_LINE_H }}>
          {STRING_DEFS[instrument][si].name}
        </div>
      ))}
    </div>
  );
}

// ── Sequence ──────────────────────────────────────────────────────────────────

interface SequenceViewProps {
  /** Items as displayed (already transposed); uids match the stored items */
  items: MelodyItem[];
  instrument: MelodyInstrument;
  selectedUid: string | null;
  onToggleSelect: (uid: string) => void;
  onRemove: (uid: string) => void;
  onPlay: (letter: string, octave: number) => void;
}

export function SequenceView({ items, instrument, selectedUid, onToggleSelect, onRemove, onPlay }: SequenceViewProps) {
  const rows = buildRows(items);
  const tab = isFretted(instrument) ? instrument : null;

  return (
    <>
      {rows.map((row, rowIdx) => (
        <div key={rowIdx}>
          {row.label !== null && (
            <div className="flex items-center gap-2 mt-2 mb-1">
              <span className="text-sm font-bold text-gray-700 bg-gray-100 rounded-md px-2 py-0.5">{row.label}</span>
              {row.labelUid && (
                <button
                  onClick={(e) => { e.stopPropagation(); onRemove(row.labelUid!); }}
                  aria-label={`Poista otsikko ${row.label}`}
                  className="w-4 h-4 bg-gray-200 hover:bg-red-100 rounded-full text-gray-500 hover:text-red-500 text-xs flex items-center justify-center"
                >
                  ×
                </button>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-start gap-y-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0">
            {tab && row.items.length > 0 && <TabHeader instrument={tab} />}
            {row.items.map((item) => {
              if (item.kind === "note") {
                const color = getNoteColor(item.letter);
                const selected = selectedUid === item.uid;
                return (
                  <div key={item.uid} className="flex flex-col items-stretch">
                    <div style={{ height: TOP_H }} className="flex items-center justify-center px-1">
                      <div
                        onClick={(e) => { e.stopPropagation(); onToggleSelect(item.uid); onPlay(item.letter, item.octave); }}
                        className={`relative group flex flex-col items-center gap-1 rounded-lg p-1 cursor-pointer transition-all ${
                          selected ? "ring-2 ring-blue-400 ring-offset-1 bg-blue-50" : "hover:bg-gray-50"
                        }`}
                      >
                        <RemoveButton label={`Poista ${noteLabel(item.letter, item.octave)}`} onRemove={() => onRemove(item.uid)} />
                        <FigureNoteSymbol letter={item.letter} octave={item.octave} />
                        <span className="text-base font-bold" style={{ color }}>{noteLabel(item.letter, item.octave)}</span>
                      </div>
                    </div>
                    {tab && <TabSegment instrument={tab} position={item.position} />}
                  </div>
                );
              }
              if (item.kind === "barline") {
                return (
                  <div key={item.uid} className="flex flex-col items-stretch w-5">
                    <div style={{ height: TOP_H }} className="relative group flex items-center justify-center">
                      <RemoveButton label="Poista tahtiviiva" onRemove={() => onRemove(item.uid)} className="top-1 left-1/2 -translate-x-1/2" />
                      <div className="w-0.5 h-10 bg-gray-400 rounded-full" />
                    </div>
                    {tab && <TabSegment instrument={tab} barline />}
                  </div>
                );
              }
              return (
                <div key={item.uid} className="flex flex-col items-stretch">
                  <div style={{ height: TOP_H }} className="relative group flex items-center justify-center px-1.5">
                    <RemoveButton label="Poista toisto" onRemove={() => onRemove(item.uid)} className="top-3 -right-0" />
                    <span className="text-sm font-bold text-gray-500 border border-dashed border-gray-300 rounded-lg px-2 py-1">×{item.count}</span>
                  </div>
                  {tab && <TabSegment instrument={tab} />}
                </div>
              );
            })}
            {row.linebreakUid && (
              <div className="relative group flex items-center ml-1" style={{ height: TOP_H }}>
                <RemoveButton label="Poista rivinvaihto" onRemove={() => onRemove(row.linebreakUid!)} className="top-4 -right-1" />
                <span className="text-gray-300 text-xl select-none" title="Rivinvaihto (vie hiiri päälle poistaaksesi)">↵</span>
              </div>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
