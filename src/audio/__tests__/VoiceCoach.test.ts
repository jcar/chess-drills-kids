// The coach speaks only in recorded clips: never in the device's built-in voice,
// whatever goes wrong with a clip.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CORE } from "../../lines/core.ts";
import { voiceKey } from "../voiceKey.ts";

type Listener = () => void;

/** A stand-in for the browser's audio player: each play() is recorded and ended or failed by the test. */
class FakeAudio {
  static made: FakeAudio[] = [];
  /** What the next play() calls do: "ok" starts playing, "refuse" rejects (as a tablet does without a tap). */
  static script: ("ok" | "refuse")[] = [];
  src = "";
  played: string[] = [];
  private listeners = new Map<string, Set<Listener>>();
  constructor() {
    FakeAudio.made.push(this);
  }
  addEventListener(type: string, l: Listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(l);
  }
  removeEventListener(type: string, l: Listener) {
    this.listeners.get(type)?.delete(l);
  }
  emit(type: string) {
    for (const l of [...(this.listeners.get(type) ?? [])]) l();
  }
  count(type: string) {
    return this.listeners.get(type)?.size ?? 0;
  }
  play() {
    this.played.push(this.src);
    return (FakeAudio.script.shift() ?? "ok") === "ok" ? Promise.resolve() : Promise.reject(new Error("NotAllowedError"));
  }
  pause() {}
}

const deviceVoice = { speak: vi.fn(), cancel: vi.fn() };
const line = CORE.castled;
const other = CORE.tookBack;
const file = (l: { voiceText: string }) => `voice/${voiceKey(l.voiceText)}.m4a`;

async function load() {
  vi.resetModules();
  return import("../VoiceCoach.ts");
}
/** Let pending promises and timers of `ms` run. */
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  FakeAudio.made = [];
  FakeAudio.script = [];
  deviceVoice.speak.mockClear();
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("speechSynthesis", deviceVoice);
  vi.stubGlobal("window", { speechSynthesis: deviceVoice, addEventListener: vi.fn() });
  vi.stubGlobal("SpeechSynthesisUtterance", class {});
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, blob: async () => new Blob(["clip"]) })),
  );
  let n = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:clip-${++n}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the coach's voice", () => {
  it("plays the recorded clip, fetched whole, and waits for it to end", async () => {
    const { speak, isSpeaking } = await load();
    let done = false;
    void speak(line).then(() => (done = true));
    await tick();
    const a = FakeAudio.made[0];
    expect(vi.mocked(fetch).mock.calls[0][0]).toContain(file(line));
    expect(a.played).toEqual(["blob:clip-1"]);
    expect(isSpeaking()).toBe(true);
    expect(done).toBe(false);
    a.emit("ended");
    await tick();
    expect(done).toBe(true);
    expect(isSpeaking()).toBe(false);
    expect(deviceVoice.speak).not.toHaveBeenCalled();
  });

  it("tries a clip that will not start once more, straight from its file", async () => {
    const { speak } = await load();
    FakeAudio.script = ["refuse", "ok"];
    let done = false;
    void speak(line).then(() => (done = true));
    await tick(250);
    const a = FakeAudio.made[0];
    expect(a.played).toHaveLength(2);
    expect(a.played[1]).toContain(file(line));
    a.emit("ended");
    await tick();
    expect(done).toBe(true);
    expect(deviceVoice.speak).not.toHaveBeenCalled();
  });

  it("never falls back to the device's voice: a clip that will not play passes in silence", async () => {
    const { speak } = await load();
    FakeAudio.script = ["refuse", "refuse"];
    let done = false;
    void speak(line).then(() => (done = true));
    await tick(250);
    expect(FakeAudio.made[0].played).toHaveLength(2);
    expect(done).toBe(false);
    // …for about as long as the line takes to say.
    await tick(5000);
    expect(done).toBe(true);
    expect(deviceVoice.speak).not.toHaveBeenCalled();
  });

  it("a clip that fails to load is handled the same way", async () => {
    const { speak } = await load();
    vi.mocked(fetch).mockRejectedValue(new Error("offline"));
    let done = false;
    void speak(line).then(() => (done = true));
    await tick();
    const a = FakeAudio.made[0];
    expect(a.played[0]).toContain(file(line));
    a.emit("error");
    await tick(250);
    a.emit("error");
    await tick(5000);
    expect(done).toBe(true);
    expect(deviceVoice.speak).not.toHaveBeenCalled();
  });

  it("a newer line cuts the old one off, and both waits end", async () => {
    const { speak } = await load();
    let first = false;
    let second = false;
    void speak(line).then(() => (first = true));
    await tick();
    void speak(other).then(() => (second = true));
    await tick();
    const a = FakeAudio.made[0];
    expect(FakeAudio.made).toHaveLength(1);
    expect(first).toBe(true);
    expect(second).toBe(false);
    // Only the new clip is listening for its end (the old one cleaned up after itself).
    expect(a.count("ended")).toBe(1);
    a.emit("ended");
    await tick();
    expect(second).toBe(true);
    expect(a.count("ended")).toBe(0);
    expect(deviceVoice.speak).not.toHaveBeenCalled();
  });

  it("stopSpeaking ends the wait at once", async () => {
    const { speak, stopSpeaking, isSpeaking } = await load();
    let done = false;
    void speak([line, other]).then(() => (done = true));
    await tick();
    stopSpeaking();
    await tick();
    expect(done).toBe(true);
    expect(isSpeaking()).toBe(false);
    expect(FakeAudio.made[0].played).toHaveLength(1);
  });

  it("a tablet that never reports the end of a clip does not hold the lesson up forever", async () => {
    const { speak } = await load();
    let done = false;
    void speak(line).then(() => (done = true));
    await tick(19_000);
    expect(done).toBe(false);
    await tick(2000);
    expect(done).toBe(true);
    expect(FakeAudio.made[0].played).toHaveLength(1);
  });
});

describe("no device voice anywhere in the app", () => {
  it("no source file mentions the browser's speech synthesis", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) {
          if (f !== "__tests__") walk(p);
        } else if (/\.(ts|tsx)$/.test(p)) files.push(p);
      }
    };
    walk("src");
    expect(files.length).toBeGreaterThan(50);
    const offenders = files.filter((f) => /speechSynthesis|SpeechSynthesisUtterance/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
