import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { after } from "../../chess/position.ts";
import { materialBalance } from "../../engine/material.ts";
import { seededRng } from "../../game/rng.ts";
import { PLUGINS } from "../../plugins/registry.ts";
import { motifAt, winsOn, type Motif } from "../motifs.ts";
import { PER_LESSON, planLesson, starsFor, stepsOf, TACTIC_LESSONS, TACTIC_PUZZLES, wonLine } from "../puzzles.ts";
import { TACTICS } from "../../lines/tactics.ts";

const seen = (moves: string) => {
  const g = new Chess(after(moves));
  const last = new Chess();
  for (const s of moves.split(" ").slice(0, -1)) last.move(s);
  return motifAt(g, last.move(moves.split(" ").at(-1)!).to);
};

describe("motifs on the board", () => {
  it("sees a knight fork of queen and rook", () => {
    expect(seen("e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bb4 Nxf7")).toEqual({ motif: "fork", by: "f7", targets: ["d8", "h8"] });
  });
  it("sees a queen pinned to its king, and a queen skewered in front of a rook", () => {
    expect(seen("e4 d5 exd5 Qxd5 Nc3 Qc6 Bb5")).toMatchObject({ motif: "pin", by: "b5", targets: ["c6", "e8"] });
    expect(seen("d4 e6 Bf4 Qf6 Bg3 g5 Be5")).toMatchObject({ motif: "skewer", by: "e5", targets: ["f6", "h8"] });
  });
  it("does not count a piece that can just be taken", () => {
    expect(seen("e4 e5 Qh5 Nc6 Qxf7+")).toBeNull();
  });
});

describe("the puzzles", () => {
  it.each(TACTIC_PUZZLES.map((p) => [`${p.opening} ${p.motif} ${p.answer}: ${p.moves}`, p] as const))("%s", (_, p) => {
    const s = stepsOf(p);
    expect(s.me).toBe(PLUGINS.find((x) => x.id === p.opening)!.playerColor);
    expect(s.after.found.motif).toBe(p.motif);
    expect(s.after.found.targets).toHaveLength(Math.max(2, s.after.found.targets.length));
    // Whichever second move is played, it wins at least two pawns' worth.
    expect(s.take.right.length).toBeGreaterThan(0);
    const before = materialBalance(new Chess(s.trick.fen), s.me);
    for (const uci of s.take.right) {
      const g = new Chess(s.take.fen);
      const m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      expect(materialBalance(g, s.me) - winsOn(g.fen(), m.to) - before).toBeGreaterThanOrEqual(2);
      // The coach names what fell.
      const said = wonLine(s.take.fen, uci);
      expect(said).toBe(m.captured === "q" ? TACTICS.won.q : m.captured === "r" ? TACTICS.won.r : TACTICS.won.minor);
    }
  });
  it("are all different", () => {
    expect(new Set(TACTIC_PUZZLES.map((p) => p.moves)).size).toBe(TACTIC_PUZZLES.length);
  });
});

describe("a lesson", () => {
  const ids = PLUGINS.map((p) => p.id);
  it("has an example and six different puzzles, whichever openings are on", () => {
    for (const on of [ids, ...ids.map((i) => [i])])
      for (const l of TACTIC_LESSONS) {
        const { example, puzzles } = planLesson(l, on, 0, seededRng(1));
        expect(puzzles).toHaveLength(PER_LESSON);
        expect(new Set([example, ...puzzles]).size).toBe(PER_LESSON + 1);
        if (l.kind === "boss") expect(new Set(puzzles.map((p) => p.motif)).size).toBe(3);
        else for (const p of [example!, ...puzzles]) expect(p.motif).toBe(l.kind as Motif);
      }
  });
  it("uses only the player's openings where they have enough, and mixes them", () => {
    const fork = TACTIC_LESSONS[0];
    for (const id of ids) expect(planLesson(fork, [id], 0, seededRng(1)).puzzles.every((p) => p.opening === id)).toBe(true);
    expect(new Set(planLesson(fork, ids, 0, seededRng(1)).puzzles.map((p) => p.opening)).size).toBe(ids.length);
  });
  it("brings new puzzles the next time", () => {
    const [a, b] = [0, 1].map((plays) => planLesson(TACTIC_LESSONS[0], ids, plays, seededRng(1)).puzzles);
    expect(a.some((p) => b.includes(p))).toBe(false);
  });
  it("gives stars for puzzles solved first time", () => {
    expect([0, 2, 3, 4, 5, 6].map(starsFor)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});
