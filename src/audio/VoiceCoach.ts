// The coach's voice. Every line has a recorded clip (public/voice/<key>.m4a,
// made by scripts/assets) and `npm run validate` fails if one is missing.
// The browser's built-in voice is a last resort only: when a clip is missing
// (dev, before recording) or fails to load. A new speak() cuts off the old one.

import { useSyncExternalStore } from "react";
import recorded from "../generated/voice.json";
import type { VoiceLine } from "../plugins/types.ts";
import { settingsStore } from "../store/localStore.ts";
import { spokenText, voiceKey } from "./voiceKey.ts";

const RECORDED = new Set<string>(recorded as string[]);

let player: HTMLAudioElement | null = null;
let generation = 0;
let last: VoiceLine[] = [];

// "Is the coach talking?" for the mascot animation.
let talking = false;
const listeners = new Set<() => void>();
function setTalking(on: boolean) {
  if (talking === on) return;
  talking = on;
  listeners.forEach((l) => l());
}
/** "Is the coach talking?" for non-React code (the clue timers wait for the coach). */
export function isSpeaking(): boolean {
  return talking;
}
export function onSpeakingChange(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function useSpeaking(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => talking,
    () => false,
  );
}

const audio = () => (player ??= new Audio());

function playClip(key: string): Promise<boolean> {
  return new Promise((resolve) => {
    const a = audio();
    const finish = (ok: boolean) => {
      a.onended = a.onerror = null;
      resolve(ok);
    };
    a.onended = () => finish(true);
    a.onerror = () => finish(false);
    a.src = `${import.meta.env.BASE_URL}voice/${key}.m4a`;
    a.play().catch(() => finish(false));
  });
}

function browserSay(text: string): Promise<void> {
  return new Promise((resolve) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth) return resolve();
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    u.onend = u.onerror = () => resolve();
    synth.speak(u);
    // iOS sometimes never fires onend.
    setTimeout(resolve, 600 + text.split(" ").length * 450);
  });
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Say lines in order. Resolves when done, or when cut off by a newer speak(). */
export async function speak(lines: VoiceLine | VoiceLine[] | null | undefined): Promise<void> {
  const list = (Array.isArray(lines) ? lines : lines ? [lines] : []).filter(Boolean);
  if (!list.length) return;
  last = list;
  const gen = ++generation;
  stopNow();
  if (settingsStore.getSnapshot().voiceMuted) {
    // Still give readers of the board time, as if it were spoken.
    await pause(list.reduce((n, l) => n + 400 + l.voiceText.split(" ").length * 280, 0));
    return;
  }
  setTalking(true);
  for (const line of list) {
    if (gen !== generation) return;
    const text = spokenText(line.voiceText);
    const key = voiceKey(text);
    let ok = false;
    if (RECORDED.has(key)) ok = await playClip(key);
    else if (import.meta.env.DEV) console.warn(`[voice] no clip yet for ${line.voiceId}: "${text}"`);
    if (!ok && gen === generation) await browserSay(text);
  }
  if (gen === generation) setTalking(false);
}

export function replayLast(): void {
  void speak(last);
}

function stopNow() {
  player?.pause();
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

export function stopSpeaking(): void {
  generation++;
  stopNow();
  setTalking(false);
}

let primed = false;
/** iOS only lets sound start inside a tap: unlock the player on the first tap. */
export function primeAudioOnFirstTap(): void {
  if (primed || typeof window === "undefined") return;
  primed = true;
  window.addEventListener(
    "pointerdown",
    () => {
      const a = audio();
      a.src = SILENCE;
      a.play().catch(() => {});
    },
    { once: true },
  );
}

const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
