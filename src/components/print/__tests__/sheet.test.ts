// The reader's sheet: every opening has one, and what it prints is real chess.

import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { after, START_FEN } from "../../../chess/position.ts";
import { PLUGINS } from "../../../plugins/registry.ts";
import { buildSheet, numbered } from "../sheet.ts";

describe("numbered", () => {
  it("writes moves the way books do, from any position", () => {
    expect(numbered(START_FEN, ["e4", "c6", "d4", "d5"])).toBe("1. e4 c6 2. d4 d5");
    expect(numbered(after("e4 c6 d4"), ["d5", "e5", "Bf5"])).toBe("2. … d5 3. e5 Bf5");
    expect(numbered(START_FEN, ["e4", "c6", "d4", "d5"], 3)).toBe("1. e4 c6 2. d4");
  });
});

describe.each(PLUGINS.map((p) => [p.title, p] as const))("%s", (_, p) => {
  const s = buildSheet(p);
  it("has a setup, a reason for each first move, and a topic for every lesson but the boss", () => {
    expect(s.setup.startsWith("1. ")).toBe(true);
    expect(s.why.length).toBeGreaterThan(2);
    expect(s.topics).toHaveLength(p.nodes.filter((n) => n.kind !== "boss").length);
    // Only the player's own moves are explained.
    const own = new Chess(p.nodes[0].startingFen);
    const mine = p.nodes[0].blueprintSteps.map((x) => own.move(x.moveSan)).filter((m) => m.color === p.playerColor).map((m) => m.san);
    for (const w of s.why) expect(mine).toContain(w.san);
    for (const t of s.topics) expect(t.idea).toBeTruthy();
  });
  it("has a fork, a pin and a skewer to find, with the player to move", () => {
    expect(s.tricks.map((t) => t.motif)).toEqual(["fork", "pin", "skewer"]);
    for (const t of s.tricks) expect(new Chess(t.fen).turn()).toBe(p.playerColor);
  });
});
