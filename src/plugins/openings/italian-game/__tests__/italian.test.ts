// Italian-specific tests: the plan predicate, the guard nudge, praise, hints, tricks
// and review drills. Engine soundness of every taught move (drill answers included,
// since they are in engineCheckedLines) is checked by `npm run validate`.

import { Chess } from "chess.js";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import italian, { DRILLS } from "../index.ts";
import { LINES, forkOnF7, guardFirst, hintSan, surpriseJumpReady, weakSpotOpen } from "../predicates.ts";
import { pluginLines } from "../../../validate.ts";
import { after, sanList } from "../../../../chess/position.ts";
import type { OpeningNode } from "../../../types.ts";

const node = (name: string): OpeningNode => italian.nodes.find((n) => n.id === `italian-game.${name}`)!;

/** [before, after] boards for `san` played after `moves`. */
function boards(moves: string, san: string): [Chess, Chess] {
  const fen = after(moves);
  const b = new Chess(fen);
  b.move(san);
  return [new Chess(fen), b];
}

const hint = (name: string, moves: string) => {
  const g = new Chess(after(moves));
  return hintSan(g, node(name).guidedHintShapes!(new Chess(g.fen())));
};

describe("isThemeMove", () => {
  const theme = (name: string, moves: string, san: string) => node(name).isThemeMove!(...boards(moves, san), san);

  it("counts the Italian plan and not other sound moves", () => {
    expect(theme("aim-the-arrow", "e4 e5 Nf3 Nc6", "Bc4")).toBe(true);
    expect(theme("aim-the-arrow", "e4 e5 Nf3 Nc6 Bc4 Nf6", "d3")).toBe(true);
    expect(theme("aim-the-arrow", "e4 e5 Nf3 Nc6", "Bb5")).toBe(false);
    expect(theme("aim-the-arrow", "e4 e5", "d4")).toBe(false);
  });

  it("counts the weak-spot jump only when the weak spot is open", () => {
    expect(theme("aim-the-arrow", "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6", "Ng5")).toBe(true);
    // Against the Two Knights the calm guard is the plan (the wild Fried Liver jump is never hinted).
    expect(hint("aim-the-arrow", "e4 e5 Nf3 Nc6 Bc4 Nf6")).toBe("d3");
  });

  it("counts kicking the early queen and blocking a check", () => {
    expect(theme("kick-the-queen", "e4 d5 exd5 Qxd5", "Nc3")).toBe(true);
    expect(theme("kick-the-queen", "e4 d5 exd5 Qxd5 Nc3 Qe5+", "Be2")).toBe(true);
    expect(theme("kick-the-queen", "e4 d5 exd5 Qxd5 Nc3 Qe5+ Be2 Bg4", "d4")).toBe(true);
  });
});

describe("guard-first habit (a take-back)", () => {
  it("catches castling while their knight hits the center pawn, not the guard itself", () => {
    expect(guardFirst(...boards("e4 e5 Nf3 Nc6 Bc4 Nf6", "O-O"), "O-O")?.trapId).toBe("italian.guard-center-first");
    expect(guardFirst(...boards("e4 e5 Nf3 Nc6 Bc4 Nf6", "d3"), "d3")).toBeNull();
    expect(guardFirst(...boards("e4 e5 Nf3 Nc6 Bc4 Nf6", "Nc3"), "Nc3")).toBeNull();
    // A capture is never this habit.
    expect(guardFirst(...boards("e4 e5 Nf3 Nf6", "Nxe5"), "Nxe5")).toBeNull();
  });
});

describe("tricks", () => {
  it("knows when the weak spot is open", () => {
    expect(weakSpotOpen(new Chess(after("e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6")))).toBe(true);
    expect(weakSpotOpen(new Chess(after("e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7")))).toBe(false);
    // …c6 backs up …d5, and a pin on the knight makes Ng5 drop the queen.
    expect(weakSpotOpen(new Chess(after("e4 e5 Nf3 d6 Bc4 Nf6 d3 c6")))).toBe(false);
    expect(weakSpotOpen(new Chess(after("e4 e5 Nf3 Nc6 Bc4 d6 d3 Bg4 O-O Nf6")))).toBe(false);
  });

  it("spots the fork and the surprise jump only in their exact setups", () => {
    expect(forkOnF7(new Chess(after("e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6 Ng5 Be7")))).toBe(true);
    expect(forkOnF7(new Chess(after("e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d5 Ng5 dxc4")))).toBe(false);
    expect(surpriseJumpReady(new Chess(after("e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5")))).toBe(true);
    // With the bishop still on g4, …Nxe5 would hit our queen: no trick yet.
    expect(surpriseJumpReady(new Chess(after("e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4")))).toBe(false);
  });

  it("hints the calm guard against 2…Nf6, not the sharp pawn grab", () => {
    expect(hint("guard-the-center", "e4 e5 Nf3 Nf6")).toBe("Nc3");
    expect(hint("aim-the-arrow", "e4 e5 Nf3 Nf6")).toBe("Nc3");
  });

  it("takes the attacker first when a pawn pokes the center pawn", () => {
    expect(hint("aim-the-arrow", "e4 d5")).toBe("exd5");
  });
});

describe("praise", () => {
  const praise = (name: string, moves: string, san: string) => node(name).praise!(...boards(moves, san), san);

  it("names the idea, and stays quiet for routine moves", () => {
    expect(praise("aim-the-arrow", "e4 e5 Nf3 Nc6", "Bc4")).toEqual(LINES.arrow);
    expect(praise("aim-the-arrow", "e4 e5", "Nf3")).toEqual(LINES.kingKnight);
    expect(praise("aim-the-arrow", "e4 e5 Nf3 Nc6 Bc4 Nf6", "d3")).toEqual(LINES.guardCenter);
    expect(praise("aim-the-arrow", "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6", "c3")).toEqual(LINES.helperPawn);
    expect(praise("aim-the-arrow", "e4 e5 Nf3 Nc6 Bc4 Bc5", "a3")).toBeNull();
    expect(praise("guard-the-center", "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Ng4", "h3")).toEqual(LINES.kickKnight);
    expect(praise("kick-the-queen", "e4 d5 exd5 Qxd5", "Nc3")).toEqual(LINES.queenKick);
    expect(praise("kick-the-queen", "e4 d5 exd5 Qxd5 Nc3 Qe5+ Be2 Bg4", "d4")).toEqual(LINES.pawnKick);
    expect(praise("kick-the-queen", "e4 d5 exd5 Qxd5 Nc3 Qe5+", "Be2")).toEqual(LINES.blockPiece);
    expect(praise("big-center", "e4 d6", "d4")).toEqual(LINES.bigCenter);
    expect(praise("big-center", "e4 e6 d4 d5", "exd5")).toEqual(LINES.swapCenter);
    expect(praise("big-center", "e4 Nf6", "e5")).toEqual(LINES.pushPast);
    expect(praise("weak-spot-tricks", "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6", "Ng5")).toEqual(LINES.weakSpot);
    expect(praise("weak-spot-tricks", "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6 Ng5 Be7", "Nxf7")).toEqual(LINES.fork);
    expect(praise("weak-spot-tricks", "e4 e5 Nf3 Nc6 Bc4 Nd4", "Nxd4")).toEqual(LINES.swapKnights);
    expect(praise("weak-spot-tricks", "e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5", "Nxe5")).toEqual(LINES.surpriseJump);
    expect(praise("weak-spot-tricks", "e4 e5 Nf3 Qh4", "Nxh4")).toEqual(LINES.freePiece);
  });

  // One test per lesson, each position once (lines share most of their positions).
  for (const n of italian.nodes) {
    it(`${n.id}: every line praise or a habit can say is in the node's lines (so it gets recorded)`, () => {
      const known = new Set(pluginLines({ ...italian, nodes: [n] }).map((l) => l.voiceId));
      const fens = new Set<string>();
      for (const line of ["", ...n.engineCheckedLines]) {
        const g = new Chess(n.startingFen);
        fens.add(g.fen());
        for (const s of sanList(line)) {
          g.move(s);
          fens.add(g.fen());
        }
      }
      for (const fen of fens) {
        const before = new Chess(fen);
        if (before.turn() !== "w" || before.isGameOver()) continue;
        for (const san of before.moves()) {
          const a = new Chess(fen);
          a.move(san);
          const said = [n.praise?.(new Chess(fen), a, san), n.detectHabitTrap?.(new Chess(fen), a, san)];
          for (const l of said) if (l) expect(known, `${n.id}: ${san} at ${fen} says ${l.voiceId}`).toContain(l.voiceId);
        }
      }
    });
  }
});

describe("review drills", () => {
  for (const n of italian.nodes) {
    const drills = DRILLS[n.id];
    it(`${n.id}: 5–8 drills, player to move, the hint shows the plan move`, () => {
      expect(drills.length).toBeGreaterThanOrEqual(5);
      expect(drills.length).toBeLessThanOrEqual(8);
      expect(n.reviewDrills).toEqual(drills.map(([pos]) => pos));
      for (const [pos, answer] of drills) {
        const g = new Chess(after(pos, n.startingFen));
        expect(g.turn(), pos).toBe("w");
        expect(hintSan(g, n.guidedHintShapes!(new Chess(g.fen()))), pos).toBe(answer);
        const a = new Chess(g.fen());
        a.move(answer);
        expect(n.isThemeMove!(new Chess(g.fen()), a, answer), `${pos} ${answer}`).toBe(true);
        expect(n.engineCheckedLines, "drill answers are engine-checked by validate").toContain(`${pos} ${answer}`);
      }
    });
  }
});

describe("blueprints and goals", () => {
  it("each blueprint ends with the node's goal built", () => {
    for (const n of italian.nodes) {
      const moves = n.blueprintSteps.map((s) => s.moveSan);
      const r = n.evaluateStructure(new Chess(after(moves.join(" "), n.startingFen)), moves);
      expect(r.achieved, n.id).toBe(true);
    }
  });

  it("the big-center goal needs a pawn (or a take-back) on d4", () => {
    const n = node("big-center");
    const noD4 = "e4 d6 Nf3 Nf6 Nc3 g6 Be2 Bg7 O-O O-O";
    expect(n.evaluateStructure(new Chess(after(noD4)), sanList(noD4)).achieved).toBe(false);
    const sicilian = "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O";
    expect(n.evaluateStructure(new Chess(after(sicilian)), sanList(sicilian)).achieved).toBe(true);
  });

  it("the recipe is legal and builds the Italian house", () => {
    const moves = sanList(italian.recipe!);
    const g = new Chess(after(italian.recipe!));
    expect(node("arrow-boss-arena").evaluateStructure(g, moves).achieved).toBe(true);
    expect(g.get("g1")).toMatchObject({ type: "k", color: "w" });
  });

  it("ships the explorer data each node's bot needs", () => {
    for (const n of italian.nodes) expect(existsSync(`public/data/explorer/${n.explorer ?? italian.explorer}.json`)).toBe(true);
  });

  it("boss settings: every persona in the arena", () => {
    const boss = node("arrow-boss-arena");
    expect(boss.kind).toBe("boss");
    expect(new Set(boss.bossPersonas).size).toBe(5);
    expect(boss.bossMoves).toBe(14);
  });
});
