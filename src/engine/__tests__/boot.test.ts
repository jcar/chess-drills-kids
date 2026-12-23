// The engine's file can stall while it downloads: the engine is then started afresh.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOOT_MS, UciEngine, type UciTransport } from "../uci.ts";

/** An engine that answers, or one that never does. */
function fake(alive: boolean) {
  const subs = new Set<(line: string) => void>();
  const say = (...lines: string[]) => lines.forEach((l) => subs.forEach((s) => s(l)));
  const t = {
    dead: false,
    post: (cmd: string) => {
      if (!alive) return;
      queueMicrotask(() => {
        if (cmd === "uci") say("uciok");
        if (cmd === "isready") say("readyok");
        if (cmd.startsWith("go")) say("info depth 1 multipv 1 score cp 20 pv e2e4", "bestmove e2e4");
      });
    },
    onLine: (cb: (line: string) => void) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    terminate: () => {
      t.dead = true;
    },
  };
  return t satisfies UciTransport;
}

describe("starting the engine", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("starts again when it does not answer, and the waiting question is answered", async () => {
    const made = [fake(false), fake(false), fake(true)];
    let n = 0;
    const engine = new UciEngine(() => made[n++]);
    const answer = engine.analyze("startpos", { depth: 1 });
    await vi.advanceTimersByTimeAsync(BOOT_MS - 1);
    expect(n).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(n).toBe(2);
    expect(made[0].dead).toBe(true);
    // The second try gets twice as long.
    await vi.advanceTimersByTimeAsync(BOOT_MS * 2 - 1);
    expect(n).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect((await answer).bestMove).toBe("e2e4");
    // Once it runs it is left alone.
    await vi.advanceTimersByTimeAsync(BOOT_MS * 100);
    expect(n).toBe(3);
    expect(made[2].dead).toBe(false);
  });

  it("stops trying when it is thrown away", async () => {
    let n = 0;
    const engine = new UciEngine(() => (n++, fake(false)));
    void engine.warmUp();
    engine.dispose();
    await vi.advanceTimersByTimeAsync(BOOT_MS * 100);
    expect(n).toBe(1);
  });
});
