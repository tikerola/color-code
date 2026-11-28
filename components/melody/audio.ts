"use client";
import { useRef } from "react";
import { noteToMidi } from "../../lib/services/melody";

function noteToFrequency(letter: string, octave: number): number {
  return 440 * Math.pow(2, (noteToMidi(letter, octave) - 69) / 12);
}

function playPianoNote(ctx: AudioContext, frequency: number) {
  const now = ctx.currentTime;

  const master = ctx.createGain();
  master.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = Math.min(frequency * 10, 10000);
  filter.Q.value = 0.8;
  filter.connect(master);

  [[1, 1.0], [2, 0.45], [3, 0.2], [4, 0.1], [5, 0.05]].forEach(([mult, gain]) => {
    const osc = ctx.createOscillator();
    const g   = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency * mult;
    g.gain.value = gain;
    osc.connect(g);
    g.connect(filter);
    osc.start(now);
    osc.stop(now + 2.5);
  });

  master.gain.setValueAtTime(0, now);
  master.gain.linearRampToValueAtTime(0.35, now + 0.008);
  master.gain.exponentialRampToValueAtTime(0.18, now + 0.12);
  master.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
}

/** Returns a function that plays a note with a lazily created AudioContext. */
export function useNotePlayer() {
  const ctxRef = useRef<AudioContext | null>(null);
  return function play(letter: string, octave: number) {
    if (typeof window === "undefined") return;
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    const ctx = ctxRef.current;
    if (ctx.state === "suspended") ctx.resume();
    playPianoNote(ctx, noteToFrequency(letter, octave));
  };
}
