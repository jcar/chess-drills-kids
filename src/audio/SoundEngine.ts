// Procedural sound effects with Web Audio: no files, works offline.
// Wood clack for moves, a thud for captures, rising chimes for combos, a soft
// low "hmm" for retries, a metallic clang for a blocked threat, and a fanfare.

import { settingsStore } from "../store/localStore.ts";

let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (typeof window === "undefined" || !settingsStore.getSnapshot().sfx) return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(a: AudioContext, freq: number, start: number, length: number, type: OscillatorType = "sine", peak = 0.16) {
  const t0 = a.currentTime + 0.01 + start;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  osc.connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + length + 0.05);
}

function noise(a: AudioContext, length: number, filterFreq: number, peak: number) {
  const t0 = a.currentTime + 0.01;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * length), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = filterFreq;
  f.Q.value = 1.2;
  const g = a.createGain();
  g.gain.value = peak;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0);
}

export const sfx = {
  move() {
    const a = ac();
    if (a) noise(a, 0.08, 1800, 0.9);
  },
  capture() {
    const a = ac();
    if (!a) return;
    noise(a, 0.14, 700, 1.1);
    tone(a, 140, 0, 0.12, "sine", 0.2);
  },
  /** Rising harmonic chime; higher for a bigger combo (1..5). */
  chime(combo = 1) {
    const a = ac();
    if (!a) return;
    const root = 523.25 * Math.pow(2, (Math.min(combo, 5) - 1) / 12 * 2);
    [1, 1.25, 1.5].forEach((m, i) => tone(a, root * m, i * 0.07, 0.35));
  },
  retry() {
    const a = ac();
    if (!a) return;
    tone(a, 294, 0, 0.2, "triangle", 0.12);
    tone(a, 247, 0.15, 0.28, "triangle", 0.12);
  },
  clang() {
    const a = ac();
    if (!a) return;
    [880, 1320, 1980].forEach((f) => tone(a, f, 0, 0.5, "square", 0.04));
  },
  star() {
    const a = ac();
    if (a) tone(a, 1046.5, 0, 0.25);
  },
  fanfare() {
    const a = ac();
    if (!a) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(a, f, i * 0.12, i === 3 ? 0.6 : 0.16));
  },
};
