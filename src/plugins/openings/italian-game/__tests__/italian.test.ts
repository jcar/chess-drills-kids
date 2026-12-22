// Italian-specific tests: the plan predicate, the guard nudge, praise, hints, tricks
// and review drills. Engine soundness of every taught move (drill answers included,
// since they are in engineCheckedLines) is checked by `npm run validate`.

import { Chess } from "chess.js";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import italian, { DRILLS } from "../index.ts";
import { LINES, PLAN_LINES, forkOnF7, guardFirst, hintSan, surpriseJumpReady, weakSpotOpen } from "../predicates.ts";
import { pluginLines } from "../../../validate.ts";
import { START_FEN, after, epd, sanList } from "../../../../chess/position.ts";
import { branchBonuses } from "../../../../engine/BotAdapter.ts";
import type { OpeningNode } from "../../../types.ts";

const node = (name: string): OpeningNode => italian.nodes.find((n) => n.id === `italian-game.${name}`)!;

/** [before, after] boards for `san` played after `moves` (from `start`). */
function boards(moves: string, san: string, start = START_FEN): [Chess, Chess] {
  const fen = after(moves, start);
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

describe("what now? plans after the house is built (3.7–3.9)", () => {
  const tour = node("knight-tour");
  const pin = node("break-the-pin");
  const center = node("center-break");
  const plans = [tour, pin, center];
  const plan = (n: OpeningNode, moves: string, san: string) => n.isThemeMove!(...boards(moves, san, n.startingFen), san);
  const says = (n: OpeningNode, moves: string, san: string) => n.praise!(...boards(moves, san, n.startingFen), san);
  const shown = (n: OpeningNode, moves: string) => {
    const g = new Chess(after(moves, n.startingFen));
    return hintSan(g, n.guidedHintShapes!(new Chess(g.fen())));
  };
  const goal = (n: OpeningNode, moves: string) => n.evaluateStructure(new Chess(after(moves, n.startingFen)), sanList(moves)).achieved;

  it("are the last three lessons, each starting later with the opponent to move", () => {
    expect(italian.nodes.slice(-3)).toEqual(plans);
    expect(plans.map((n) => n.order)).toEqual([7, 8, 9]);
    for (const n of plans) {
      expect(new Chess(n.startingFen).turn(), n.id).toBe("b");
      expect(n.kind).toBe("concept");
      expect(n.bossMoves).toBe(10);
      expect(n.bookName!.length, n.id).toBeLessThanOrEqual(64);
    }
    // The earlier lessons still come first, unchanged in order.
    expect(italian.nodes.slice(0, 6).map((n) => n.order)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("start from positions the earlier lessons reach", () => {
    const boss = node("arrow-boss-arena");
    expect(tour.startingFen).toBe(after(boss.blueprintSteps.map((s) => s.moveSan).join(" ")));
    const built = "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3";
    expect(node("aim-the-arrow").blueprintSteps.map((s) => s.moveSan).join(" ").startsWith(built)).toBe(true);
    expect(pin.startingFen).toBe(after(built));
    expect(center.startingFen).toBe(after(tour.blueprintSteps.map((s) => s.moveSan).join(" "), tour.startingFen));
  });

  it("the blueprint shows the hinted plan moves, and the bot is steered hard onto its replies", () => {
    for (const n of plans) {
      const g = new Chess(n.startingFen);
      for (const step of n.blueprintSteps) {
        if (g.turn() === "w") expect(hintSan(g, n.guidedHintShapes!(new Chess(g.fen()))), `${n.id} before ${step.moveSan}`).toBe(step.moveSan);
        // The shallow engine bot follows a line only with a big bonus (SPEC §12, round 5).
        else expect(branchBonuses(n, g.fen())[step.moveSan], `${n.id}: bonus for ${step.moveSan}`).toBeGreaterThanOrEqual(300);
        g.move(step.moveSan);
      }
    }
  });

  it("every bias names a legal reply at a position of its own (the bot reads the first entry only)", () => {
    for (const n of plans) {
      const seen = new Set<string>();
      for (const b of n.opponentBranchBiases ?? []) {
        const g = new Chess(after(b.at, n.startingFen));
        expect(g.turn(), `${n.id} at "${b.at}"`).toBe("b");
        expect(seen.has(epd(g.fen())), `${n.id}: two entries for "${b.at}"`).toBe(false);
        seen.add(epd(g.fen()));
        const legal = new Set(g.moves());
        for (const [san, bonus] of Object.entries(b.bonusesCp)) if (bonus > 0) expect(legal, `${n.id} at "${b.at}"`).toContain(san);
      }
    }
  });

  it("3.7: rook over, knight back, knight up, in that order", () => {
    expect(shown(tour, "h6")).toBe("Re1");
    expect(plan(tour, "h6", "Re1")).toBe(true);
    expect(says(tour, "h6", "Re1")).toEqual(PLAN_LINES.rookOver);
    // A sound move that isn't the plan.
    expect(plan(tour, "h6", "a4")).toBe(false);
    expect(shown(tour, "h6 Re1 Re8")).toBe("Nf1");
    expect(says(tour, "h6 Re1 Re8", "Nf1")).toEqual(PLAN_LINES.knightBack);
    expect(shown(tour, "h6 Re1 Re8 Nf1 Be6")).toBe("Ng3");
    expect(says(tour, "h6 Re1 Re8 Nf1 Be6", "Ng3")).toEqual(PLAN_LINES.knightArrives);
    // The tour is done: no arrow, and every sound move counts.
    expect(shown(tour, "h6 Re1 Re8 Nf1 Be6 Ng3 Qd7")).toBeNull();
    expect(plan(tour, "h6 Re1 Re8 Nf1 Be6 Ng3 Qd7", "Be3")).toBe(true);
    expect(goal(tour, "h6 Re1 Re8 Nf1 Be6 Ng3")).toBe(true);
    expect(goal(tour, "h6 Re1 Re8 Nf1")).toBe(false);
  });

  it("3.7: a chased bishop hides, a traded one is taken back by the pawn, and the steps wait for trouble", () => {
    expect(shown(tour, "Na5")).toBe("Bc2");
    expect(says(tour, "Na5", "Bc2")).toEqual(PLAN_LINES.bishopHides);
    // With their knight offside a center break beats the tour, so no step after that: anything sound.
    expect(shown(tour, "Na5 Bc2 h6")).toBeNull();
    expect(plan(tour, "Na5 Bc2 h6", "d4")).toBe(true);
    expect(shown(tour, "Be6 Re1 Bxb3")).toBe("axb3");
    expect(plan(tour, "Be6 Re1 Bxb3", "Qxb3")).toBe(false);
    // Their knight on the rim allows a trick, and a pawn poking the center comes first: no step.
    expect(shown(tour, "Nh5")).toBeNull();
    expect(plan(tour, "Nh5", "Nxe5")).toBe(true);
    expect(shown(tour, "d5")).toBeNull();
    expect(plan(tour, "d5", "exd5")).toBe(true);
  });

  it("3.8: ask the bishop, back up the knight, bring the other knight round to kick it", () => {
    expect(shown(pin, "Bg4")).toBe("h3");
    expect(says(pin, "Bg4", "h3")).toEqual(PLAN_LINES.askBishop);
    expect(plan(pin, "Bg4", "Nbd2")).toBe(false);
    expect(shown(pin, "Bg4 h3 Bh5")).toBe("Nbd2");
    expect(says(pin, "Bg4 h3 Bh5", "Nbd2")).toEqual(PLAN_LINES.backUp);
    // The pawn chase is sharp: sound or not, it is not this lesson's plan.
    expect(plan(pin, "Bg4 h3 Bh5", "g4")).toBe(false);
    expect(shown(pin, "Bg4 h3 Bh5 Nbd2 O-O")).toBe("Re1");
    expect(shown(pin, "Bg4 h3 Bh5 Nbd2 O-O Re1 h6")).toBe("Nf1");
    expect(shown(pin, "Bg4 h3 Bh5 Nbd2 O-O Re1 h6 Nf1 a6")).toBe("Ng3");
    expect(says(pin, "Bg4 h3 Bh5 Nbd2 O-O Re1 h6 Nf1 a6", "Ng3")).toEqual(PLAN_LINES.kickBishop);
  });

  it("3.8: the queen (or the knight behind) takes back, never the pawn by the king", () => {
    expect(shown(pin, "Bg4 h3 Bxf3")).toBe("Qxf3");
    expect(says(pin, "Bg4 h3 Bxf3", "Qxf3")).toEqual(PLAN_LINES.queenBack);
    expect(plan(pin, "Bg4 h3 Bxf3", "gxf3")).toBe(false);
    expect(shown(pin, "Bg4 h3 Bh5 Nbd2 O-O Re1 Bxf3")).toBe("Nxf3");
    expect(plan(pin, "Bg4 h3 Bh5 Nbd2 O-O Re1 Bxf3", "Qxf3")).toBe(true);
    expect(plan(pin, "Bg4 h3 Bh5 Nbd2 O-O Re1 Bxf3", "gxf3")).toBe(false);
    // After the trade the tour is too slow (engine): no arrow, anything sound.
    expect(shown(pin, "Bg4 h3 Bxf3 Qxf3 O-O")).toBeNull();
    expect(plan(pin, "Bg4 h3 Bxf3 Qxf3 O-O", "a4")).toBe(true);
  });

  it("3.8: a bishop that runs to offer a trade is traded; without a pin there is no step", () => {
    expect(shown(pin, "Bg4 h3 Be6")).toBe("Bxe6");
    expect(says(pin, "Bg4 h3 Be6", "Bxe6")).toEqual(PLAN_LINES.tradeBishops);
    expect(shown(pin, "Bg4 h3 Be6 Bxe6 fxe6")).toBe("Nbd2");
    expect(shown(pin, "a6")).toBeNull();
    expect(plan(pin, "a6", "h3")).toBe(true);
    // A bishop left to be taken is taken, and a checkmate comes before a take-back.
    expect(shown(pin, "Bg4 h3 O-O")).toBe("hxg4");
    // Engine: a piece of theirs left in the middle is taken first, by the pawn.
    expect(shown(pin, "Bg4 h3 Nxe4")).toBe("dxe4");
    expect(shown(pin, "Bg4 h3 Be3")).toBe("Bxe3");
    // Anywhere else the pinning bishop is still the one to take.
    expect(shown(pin, "Bg4 h3 Bb4")).toBe("hxg4");
    expect(shown(pin, "Bg4 h3 Bxf3 Qxf3 Nxe4")).toBe("Qxf7#");
    // They left the traded bishop to be taken: it steps back to safety, and a piece ahead there is no building step.
    expect(shown(pin, "Bg4 h3 Be6 Bxe6 O-O")).toBe("Bb3");
    expect(shown(pin, "Bg4 h3 Be6 Bxe6 O-O Bb3 a6")).toBeNull();
  });

  it("3.8's goal: the bishop was asked and the pin is gone", () => {
    expect(goal(pin, "Bg4 h3 Bh5 Nbd2 O-O Re1 h6 Nf1 a6 Ng3 Bxf3 Qxf3")).toBe(true);
    expect(goal(pin, "Bg4 h3 Bh5 Nbd2 O-O Re1 h6 Nf1 a6 Ng3 Bg6")).toBe(true);
    // Still pinned.
    expect(goal(pin, "Bg4 h3 Bh5 Nbd2 O-O Re1 h6")).toBe(false);
    // Never asked: the other knight alone doesn't break it.
    expect(goal(pin, "Bg4 Nbd2 O-O Re1 h6")).toBe(false);
    // Never pinned: the house with three little pieces out is enough.
    expect(goal(pin, "a6 Nbd2 O-O Bb3")).toBe(true);
  });

  it("3.9: the break, the take-backs, the fork and the push past", () => {
    expect(shown(center, "Rb8")).toBe("d4");
    expect(says(center, "Rb8", "d4")).toEqual(PLAN_LINES.centerBreak);
    expect(plan(center, "Rb8", "Bc2")).toBe(false);
    expect(shown(center, "Rb8 d4 exd4")).toBe("cxd4");
    expect(says(center, "Rb8 d4 exd4", "cxd4")).toEqual(PLAN_LINES.helperTakes);
    expect(plan(center, "Rb8 d4 exd4", "Nxd4")).toBe(false);
    expect(shown(center, "Rb8 d4 Bxb3")).toBe("axb3");
    expect(says(center, "Rb8 d4 Bxb3", "axb3")).toEqual(PLAN_LINES.pawnBack);
    // Engine: the queen taking leaves the break square short of a guard.
    expect(plan(center, "Rb8 d4 Bxb3", "Qxb3")).toBe(false);
    expect(shown(center, "Rb8 d4 b5")).toBe("d5");
    expect(says(center, "Rb8 d4 b5", "d5")).toEqual(PLAN_LINES.pawnFork);
    expect(shown(center, "Rb8 d4 exd4 cxd4 d5")).toBe("e5");
    expect(says(center, "Rb8 d4 exd4 cxd4 d5", "e5")).toEqual(LINES.pushPast);
    // Before the pawns are traded their poke is taken instead.
    expect(shown(center, "Rb8 d4 d5")).toBe("exd5");
    // Engine: a pawn forking bishop and knight takes the bishop.
    expect(shown(center, "Rb8 d4 d5 exd5 b5")).toBe("dxe6");
    expect(goal(center, "Rb8 d4 Bxb3 axb3 exd4 cxd4 d5 e5")).toBe(true);
    expect(goal(center, "Rb8 Bc2")).toBe(false);
  });

  it("3.9: no break while their knight chases the bishop or their pawn pokes first", () => {
    // Engine: the break loses about half a pawn with their knight on the rim.
    expect(shown(center, "Na5")).not.toBe("d4");
    expect(shown(center, "d5")).not.toBe("d4");
    // The trade first, then the break.
    expect(shown(center, "Bxb3")).toBe("axb3");
    expect(shown(center, "Bxb3 axb3 Qd7")).toBe("d4");
  });

  it("when no step fits, a piece they leave in the middle is taken back toward the middle", () => {
    // Engine: the pawn takes (the knight or rook taking walks into a fork or a pin).
    expect(shown(tour, "h6 Re1 Nxe4")).toBe("dxe4");
    expect(shown(tour, "Be6 Re1 Nd5")).toBe("exd5");
  });
});
