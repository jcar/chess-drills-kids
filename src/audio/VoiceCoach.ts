// The coach's voice. Every line has a recorded clip (public/voice/<key>.m4a,
// made by scripts/assets) and `npm run validate` fails if one is missing.
// The coach only ever speaks in that recorded voice: the device's built-in
// voice is never used. If a clip will not play (the tablet took the sound away,
// a file failed to load) it is tried once more, and then the line passes in
// silence for as long as it would have taken, with its caption and arrows; the
// next tap unlocks sound again. A new speak() cuts off the old one.

import { useSyncExternalStore } from "react";
import recorded from "../generated/voice.json";
import { download } from "../net/download.ts";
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

// What the coach is saying, or said last, as text: for players who read along
// (levels with captions). It stays up after the clip ends so it can be read at
// any pace; the screen showing it clears it when it closes.
let caption: VoiceLine | null = null;
const captionListeners = new Set<() => void>();
function setCaption(line: VoiceLine | null) {
  if (caption === line) return;
  caption = line;
  captionListeners.forEach((l) => l());
}
export function clearCaption(): void {
  setCaption(null);
}
export function useCaption(): VoiceLine | null {
  return useSyncExternalStore(
    (l) => {
      captionListeners.add(l);
      return () => captionListeners.delete(l);
    },
    () => caption,
    () => null,
  );
}

const audio = () => (player ??= new Audio());

const clipPath = (key: string) => `${import.meta.env.BASE_URL}voice/${key}.m4a`;

// Clips are fetched whole and played from memory. Safari asks for media in byte
// ranges, which an offline cache answers badly; a whole file in memory always plays.
const loaded = new Map<string, string>();
const MAX_LOADED = 80;
async function clipSource(key: string): Promise<string> {
  const have = loaded.get(key);
  if (have) return have;
  try {
    const bytes = await download(clipPath(key));
    if (!bytes) return clipPath(key);
    const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mp4" }));
    if (loaded.size >= MAX_LOADED) {
      const [oldKey, oldUrl] = loaded.entries().next().value!;
      loaded.delete(oldKey);
      URL.revokeObjectURL(oldUrl);
    }
    loaded.set(key, url);
    return url;
  } catch {
    return clipPath(key);
  }
}

/** Ends the wait of the clip that is playing (a newer speak() or a stop took over). */
let cancelClip: (() => void) | null = null;
/** Sound has to be unlocked by a tap again (a clip would not start). */
let needsUnlock = false;

/** Longest any one line may hold the lesson up, even if the tablet never says it ended. */
const CLIP_TIMEOUT_MS = 20_000;

/** Play one clip. True when it played to the end; false when it would not play or was cut off. */
async function playClip(key: string, gen: number, direct = false): Promise<boolean> {
  const src = direct ? clipPath(key) : await clipSource(key);
  if (gen !== generation) return false;
  return new Promise((resolve) => {
    const a = audio();
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("error", onError);
      clearTimeout(timer);
      if (cancelClip === cancel) cancelClip = null;
      resolve(ok);
    };
    const onEnded = () => finish(true);
    const onError = () => finish(false);
    const cancel = () => finish(false);
    // Some tablets never report the end: don't hold the lesson up for it.
    const timer = setTimeout(() => finish(true), CLIP_TIMEOUT_MS);
    a.addEventListener("ended", onEnded);
    a.addEventListener("error", onError);
    cancelClip = cancel;
    a.src = src;
    a.play().catch(() => finish(false));
  });
}

/** How long a line takes to read or hear, for when it passes without sound. */
const readingTime = (text: string) => 400 + text.split(" ").length * 280;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Say lines in order. Resolves when done, or when cut off by a newer speak(). */
export async function speak(lines: VoiceLine | VoiceLine[] | null | undefined): Promise<void> {
  const list = (Array.isArray(lines) ? lines : lines ? [lines] : []).filter(Boolean);
  if (!list.length) return;
  last = list;
  const gen = ++generation;
  stopNow();
  if (settingsStore.getSnapshot().voiceMuted) {
    // Still give readers of the board (and of the caption) time, as if it were spoken.
    for (const line of list) {
      if (gen !== generation) return;
      setCaption(line);
      await pause(readingTime(line.voiceText));
    }
    return;
  }
  setTalking(true);
  for (const line of list) {
    if (gen !== generation) return;
    setCaption(line);
    const text = spokenText(line.voiceText);
    const key = voiceKey(text);
    let ok = false;
    if (RECORDED.has(key)) {
      ok = await playClip(key, gen);
      // Once more, straight from the file, before giving up on this line.
      if (!ok && gen === generation) {
        await pause(200);
        if (gen === generation) ok = await playClip(key, gen, true);
      }
    } else if (import.meta.env.DEV) console.warn(`[voice] no clip yet for ${line.voiceId}: "${text}"`);
    if (!ok && gen === generation) {
      // Never the device's own voice: the line passes in silence, with its caption.
      if (RECORDED.has(key)) needsUnlock = true;
      await pause(readingTime(text));
    }
  }
  if (gen === generation) setTalking(false);
}

export function replayLast(): void {
  void speak(last);
}

function stopNow() {
  cancelClip?.();
  player?.pause();
}

export function stopSpeaking(): void {
  generation++;
  stopNow();
  setTalking(false);
}

let primed = false;
let unlocked = false;
/**
 * iOS only lets sound start inside a tap: unlock the player on the first tap, and again
 * on the next tap whenever a clip would not start (the tablet can take sound away while
 * the app is in the background).
 */
export function primeAudioOnFirstTap(): void {
  if (primed || typeof window === "undefined") return;
  primed = true;
  window.addEventListener("pointerdown", () => {
    // Nothing to do once sound works; and never cut into a clip that is in the player.
    if ((unlocked && !needsUnlock) || cancelClip) return;
    unlocked = true;
    needsUnlock = false;
    const a = audio();
    a.src = SILENCE;
    a.play().catch(() => {});
  });
}

const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
