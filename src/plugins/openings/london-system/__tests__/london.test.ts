// London-specific tests: the plan predicate, habit nudges, praise, hints and
// review drills. Engine soundness of every taught move (drill answers included,
// since they are in engineCheckedLines) is checked by `npm run validate`.

import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import london, { DRILLS } from "../index.ts";
import { LINES, calm, e3BeforeBishop, hintSan, isLondonMove, nc3BlocksPyramid } from "../predicates.ts";
import { pluginLines } from "../../../validate.ts";
import { branchBonuses } from "../../../../engine/BotAdapter.ts";
import { after, sanList } from "../../../../chess/position.ts";
import type { OpeningNode } from "../../../types.ts";

const node = (name: string): OpeningNode => london.nodes.find((n) => n.id === `london-system.${name}`)!;

/** [before, after] boards for `san` played after `moves` from `from`. */
function boards(moves: string, san: string, from?: string): [Chess, Chess] {
  const fen = after(moves, from);
  const b = new Chess(fen);
  b.move(san);
  return [new Chess(fen), b];
}

const theme = (moves: string, san: string) => isLondonMove(...boards(moves, san), san);

describe("isLondonMove", () => {
  it("counts plan moves and not other sound moves", () => {
    expect(theme("d4 d5", "Bf4")).toBe(true);
    expect(theme("d4 d5 Bf4 Nf6 e3 c5", "c3")).toBe(true);
    expect(theme("d4 d5", "c4")).toBe(false);
    expect(theme("d4 d5 Bf4 Nf6 e3 e6", "a3")).toBe(false);
  });

  it("counts a chased bishop stepping to safety, even when the pawn guards it", () => {
    for (const san of ["Bg5", "Be5", "Bg3"]) expect(theme("d4 d5 Bf4 Nf6 e3 e6 Nf3 Nh5", san)).toBe(true);
    expect(theme("d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 h3 O-O Bd3 Nh5", "Bh2")).toBe(true);
    expect(theme("d4 d5 Bf4 Nc6 e3 e5", "Bg3")).toBe(true);
  });

  it("counts guarding the pawn their queen eyes, and taking back", () => {
    expect(theme("d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 Qb6", "Qc2")).toBe(true);
    expect(theme("d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 Qb6", "Qb3")).toBe(true);
    expect(theme("d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 cxd4", "exd4")).toBe(true);
    expect(theme("d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 cxd4", "cxd4")).toBe(true);
  });
});

describe("habit nudges", () => {
  it("e3 before the bishop is nudged only in a calm position", () => {
    expect(e3BeforeBishop(...boards("d4 d5", "e3"), "e3")?.trapId).toBe("london.e3-before-bf4");
    // 1…e5: the free pawn matters more than move order (e3 there is a real mistake).
    expect(calm(new Chess(after("d4 e5")))).toBe(false);
    expect(e3BeforeBishop(...boards("d4 e5", "e3"), "e3")).toBeNull();
    expect(e3BeforeBishop(...boards("d4 d5 Bf4 Nf6", "e3"), "e3")).toBeNull();
  });

  it("Nc3 is nudged when it blocks the pyramid, not when it answers their queen", () => {
    expect(nc3BlocksPyramid(...boards("d4 d5 Bf4 Nf6 e3 e6", "Nc3"), "Nc3")?.trapId).toBe("london.nc3-blocks-pyramid");
    expect(nc3BlocksPyramid(...boards("d4 d5 Bf4 c5 e3 Qb6", "Nc3"), "Nc3")).toBeNull();
    expect(nc3BlocksPyramid(...boards("d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bd3 Bxf4", "Nc3"), "Nc3")).toBeNull();
  });
});

describe("praise", () => {
  const praise = (name: string, moves: string, san: string) => {
    const n = node(name);
    return n.praise!(...boards(moves, san, n.startingFen), san);
  };

  it("names the idea, and stays quiet for routine moves", () => {
    expect(praise("escape-the-gate", "d4 d5", "Bf4")).toEqual(LINES.bishopFirst);
    expect(praise("escape-the-gate", "d4 d5 Bf4 Nf6 e3 e6", "a3")).toBeNull();
    expect(praise("pawn-pyramid", "d4 d5 Bf4 Nf6 e3 c5", "c3")).toEqual(LINES.pyramid);
    expect(praise("pawn-pyramid", "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 Qb6", "Qc2")).toEqual(LINES.guarded);
    expect(praise("pawn-pyramid", "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 cxd4", "exd4")).toEqual(LINES.takeBack);
    expect(praise("pawn-pyramid", "d4 d5 Bf4 Nf6 e3 Bf5 Nf3 e6 Nbd2 c5 Bd3 Bxd3", "cxd3")).toEqual(LINES.pawnTakesBack);
    expect(praise("bishop-hideout-castle", "e6 Nf3 Be7", "h3")).toEqual(LINES.littleHouse);
    expect(praise("bishop-hideout-castle", "e6 Nf3 Be7 h3 O-O Bd3 Nh5", "Bh2")).toEqual(LINES.intoHouse);
    expect(praise("chaos-punisher", "d4 e5", "dxe5")).toEqual(LINES.freePawn);
    expect(praise("chaos-punisher", "d4 e5 dxe5 Bb4+", "c3")).toEqual(LINES.blockPawn);
    expect(praise("chaos-punisher", "d4 e5 dxe5 Qh4", "Nf3")).toEqual(LINES.queenKick);
    expect(praise("london-boss-arena", "d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 O-O", "O-O")).toEqual(LINES.castle);
    const raid = "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+";
    expect(praise("queen-raid-masters", raid, "Bd2")).toEqual(LINES.raidBlock);
    expect(praise("queen-raid-masters", `${raid} Bd2 Qxb2`, "Nc3")).toEqual(LINES.raidKnightOut);
    expect(praise("queen-raid-masters", `${raid} Bd2 Qxb2 Nc3 Bb4`, "Rb1")).toEqual(LINES.raidRookChase);
    expect(praise("queen-raid-masters", `${raid} Bd2 Qxb2 Nc3 Bb4 Rb1 Qa3`, "Nd5")).toEqual(LINES.raidKnightJump);
    expect(praise("queen-raid-masters", `${raid} Bd2 Qxb2 Nc3 Nb4`, "Nd4")).toEqual(LINES.raidKnightGuard);
    expect(praise("queen-raid-masters", "d4 e6 Bf4 Qf6", "Bxc7")).toEqual(LINES.raidFreePawn);
    expect(praise("queen-raid-masters", "d4 e6 Bf4 Qh4 Bxc7 d6", "Nf3")).toEqual(LINES.queenKick);
  });

  // One test per lesson, each position once (lines share most of their positions).
  for (const n of london.nodes) {
    it(`${n.id}: every line praise or a habit can say is in the node's lines (so it gets recorded)`, () => {
      const known = new Set(pluginLines({ ...london, nodes: [n] }).map((l) => l.voiceId));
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
        if (before.turn() !== "w") continue;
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
  for (const n of london.nodes) {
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

describe("structure goals", () => {
  it("the hideout goal needs the little house (or the bishop traded off)", () => {
    const n = node("bishop-hideout-castle");
    const noHouse = "e6 Nf3 Be7 Bd3 O-O O-O";
    const r = n.evaluateStructure(new Chess(after(noHouse, n.startingFen)), sanList(noHouse));
    expect(r.achieved).toBe(false);
    expect(r.progressRatio).toBe(0.75);
  });

  it("the pyramid counts once built, even after a pawn takes back", () => {
    const n = node("pawn-pyramid");
    const moves = "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 cxd4 exd4 Bg4 Nbd2 e6 Bd3 Bd6 Bxd6 Qxd6 O-O";
    expect(n.evaluateStructure(new Chess(after(moves)), sanList(moves)).achieved).toBe(true);
    const noPyramid = "d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 O-O O-O";
    expect(n.evaluateStructure(new Chess(after(noPyramid)), sanList(noPyramid)).achieved).toBe(false);
  });

  it("chaos goal: castled with no material lost", () => {
    const n = node("chaos-punisher");
    const lost = "d4 e5 Nf3 e4 Bf4 exf3 e3 fxg2 Bxg2 Nc6 Nd2 Nf6 O-O";
    expect(n.evaluateStructure(new Chess(after(lost)), sanList(lost)).achieved).toBe(false);
  });
});

describe("plugin extras", () => {
  it("the recipe is legal and builds the whole fortress", () => {
    const moves = sanList(london.recipe!);
    const g = new Chess(after(london.recipe!));
    expect(node("london-boss-arena").evaluateStructure(g, moves).achieved).toBe(true);
    expect(g.get("g1")).toMatchObject({ type: "k", color: "w" });
  });

  it("boss settings: scholastic in the early nodes, every persona in the arena", () => {
    expect(node("queen-raid-masters").bossPersonas).toEqual(["queen-rusher", "scholastic", "tournament-challenger"]);
    expect(node("queen-raid-masters").bossMoves).toBe(12);
    expect(node("escape-the-gate").bossPersonas).toContain("scholastic");
    expect(node("chaos-punisher").bossPersonas).toEqual(expect.arrayContaining(["queen-rusher", "scholastic"]));
    expect(new Set(node("london-boss-arena").bossPersonas).size).toBe(5);
    expect(node("london-boss-arena").kind).toBe("boss");
    expect(node("london-boss-arena").bossMoves).toBe(14);
  });
});

describe("queen raids: out of 1.4, taught in 1.6 (parent's decision, SPEC §12)", () => {
  const raidLine = "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Bb4 Rb1 Qa3";
  const RAID_MOVES = ["Qb4+", "Qf6", "Qh4"];

  it("1.4 no longer teaches the queen check defence or Bxc7, and its bot steers away from them", () => {
    const chaos = node("chaos-punisher");
    for (const line of [...chaos.engineCheckedLines, ...chaos.reviewDrills!]) {
      expect(line, line).not.toMatch(/Qb4\+|Bxc7/);
    }
    // (…Qh4 after 1…e5 2.dxe5 stays: chasing it with the knight is a 1.4 topic.)
    for (const b of chaos.opponentBranchBiases!) {
      const raids = b.at.startsWith("d4 e6") ? RAID_MOVES : ["Qb4+"];
      for (const san of raids) expect(b.bonusesCp[san] ?? 0, `${b.at} ${san}`).toBeLessThanOrEqual(0);
    }
    for (const at of ["d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4", "d4 e5 dxe5 Qe7 Bf4"]) {
      expect(branchBonuses(chaos, after(at))["Qb4+"]).toBeLessThan(0);
    }
    expect(branchBonuses(chaos, after("d4 e6 Bf4"))).toMatchObject({ Qf6: expect.any(Number), Qh4: expect.any(Number) });
    expect(branchBonuses(chaos, after("d4 e6 Bf4")).Qf6).toBeLessThan(0);
    expect(branchBonuses(chaos, after("d4"))).not.toHaveProperty("e6");
  });

  it("1.6 comes after the boss arena, so it unlocks later", () => {
    const raid = node("queen-raid-masters");
    expect(raid.order).toBe(6);
    expect(raid.kind).toBe("tactics");
    expect(raid.order).toBeGreaterThan(node("london-boss-arena").order);
    expect(london.nodes[london.nodes.indexOf(node("london-boss-arena")) + 1].id).toBe(raid.id);
  });

  it("1.6's bot is steered into both raids: its biggest bonus at each step is the raid move", () => {
    const raid = node("queen-raid-masters");
    for (const line of [raidLine, "d4 e6 Bf4 Qf6", "d4 e6 Bf4 Qh4"]) {
      const sans = sanList(line);
      sans.forEach((san, i) => {
        if (i % 2 === 0) return; // the player's moves
        const bonuses = branchBonuses(raid, after(sans.slice(0, i).join(" ")));
        if (line === raidLine && san === "Qa3") return; // the queen's only square
        const best = Math.max(...Object.values(bonuses));
        expect(bonuses[san], `${line}: ${san}`).toBeGreaterThanOrEqual(Math.min(best, 150));
      });
    }
  });

  it("1.6's hint arrows follow its whole blueprint, castling included", () => {
    const raid = node("queen-raid-masters");
    const g = new Chess(raid.startingFen);
    for (const { moveSan } of raid.blueprintSteps) {
      if (g.turn() === "w") expect(hintSan(g, raid.guidedHintShapes!(new Chess(g.fen()))), g.fen()).toBe(moveSan);
      g.move(moveSan);
    }
  });

  it("1.6's goal: castled with no material lost after the raid", () => {
    const raid = node("queen-raid-masters");
    const moves = raid.blueprintSteps.map((s) => s.moveSan);
    expect(raid.evaluateStructure(new Chess(after(moves.join(" "))), moves).achieved).toBe(true);
    const grabbed = `${raidLine} e3 Qxa2 Be2 Nf6 O-O`;
    expect(raid.evaluateStructure(new Chess(after(grabbed)), sanList(grabbed)).achieved).toBe(false);
  });
});

describe("what now? plans after the setup (1.7–1.9, SPEC §12 round 5)", () => {
  const stepBack = node("step-back");
  const outpost = node("knight-outpost");
  const door = node("open-the-door");
  const plans = [stepBack, outpost, door];
  const hint = (n: OpeningNode, moves: string) => {
    const g = new Chess(after(moves, n.startingFen));
    return hintSan(g, n.guidedHintShapes!(new Chess(g.fen())));
  };
  const plan = (n: OpeningNode, moves: string, san: string) => n.isThemeMove!(...boards(moves, san, n.startingFen), san);
  const praise = (n: OpeningNode, moves: string, san: string) => n.praise!(...boards(moves, san, n.startingFen), san);

  it("come after everything else, start with the opponent to move, and have no habit nudges", () => {
    expect(london.nodes.slice(-3)).toEqual(plans);
    expect(plans.map((n) => n.order)).toEqual([7, 8, 9]);
    for (const n of plans) {
      expect(new Chess(n.startingFen).turn()).toBe("b");
      expect(n.detectHabitTrap).toBeUndefined();
    }
  });

  it("the hint arrows follow each blueprint from start to finish", () => {
    for (const n of plans) {
      const g = new Chess(n.startingFen);
      for (const step of n.blueprintSteps) {
        if (g.turn() === "w") expect(hintSan(g, n.guidedHintShapes!(new Chess(g.fen()))), `${n.id} before ${step.moveSan}`).toBe(step.moveSan);
        g.move(step.moveSan);
      }
    }
  });

  it("the bot is steered hard along each blueprint (its shallow search would wander off)", () => {
    for (const n of plans) {
      const g = new Chess(n.startingFen);
      for (const step of n.blueprintSteps) {
        if (g.turn() === "b") expect(branchBonuses(n, g.fen())[step.moveSan], `${n.id} at ${g.fen()}`).toBeGreaterThanOrEqual(300);
        g.move(step.moveSan);
      }
    }
  });

  it("1.7: step back, and take back with the rook's pawn, not the other one", () => {
    expect(hint(stepBack, "Bd6")).toBe("Bg3");
    expect(plan(stepBack, "Bd6", "Bg3")).toBe(true);
    // The trade is a good move, but not this lesson's plan.
    expect(plan(stepBack, "Bd6", "Bxd6")).toBe(false);
    expect(hint(stepBack, "Bd6 Bg3 Bxg3")).toBe("hxg3");
    expect(plan(stepBack, "Bd6 Bg3 Bxg3", "fxg3")).toBe(false);
    expect(praise(stepBack, "Bd6", "Bg3")).toEqual(LINES.stepBack);
    expect(praise(stepBack, "Bd6 Bg3 Bxg3", "hxg3")).toEqual(LINES.openRoad);
    // No castling step: the rook wants its open file.
    expect(hint(stepBack, "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5 c3 Nc6 Bd3 h6")).toBe("Ne5");
    // The order of two building moves is the player's choice.
    expect(plan(stepBack, "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5", "c3")).toBe(true);
    expect(plan(stepBack, "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5", "Bd3")).toBe(true);
    expect(plan(stepBack, "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5", "a3")).toBe(false);
    // They didn't offer the trade: no step fits, so any sound move counts.
    expect(plan(stepBack, "Be7", "Bd3")).toBe(true);
    expect(plan(stepBack, "Be7", "h3")).toBe(true);
  });

  it("1.8: jump in, take back with the pawn, swing the queen, bring the other knight", () => {
    expect(plan(outpost, "Bb7", "Ne5")).toBe(true);
    expect(plan(outpost, "Bb7", "Re1")).toBe(false);
    expect(praise(outpost, "Bb7", "Ne5")).toEqual(LINES.outpost);
    expect(plan(outpost, "Bb7 Ne5 Nxe5", "Bxe5")).toBe(false);
    expect(praise(outpost, "Bb7 Ne5 Nxe5", "dxe5")).toEqual(LINES.pawnKick);
    expect(praise(outpost, "Bb7 Ne5 Nxe5 dxe5 Nd7", "Qg4")).toEqual(LINES.queenSwing);
    expect(praise(outpost, "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 Kh8", "Nf3")).toEqual(LINES.joinAttack);
    // They don't trade: no step (a queen step loses a piece against …Qc7), any sound move counts.
    expect(hint(outpost, "Bb7 Ne5 Rc8")).toBeNull();
    expect(plan(outpost, "Bb7 Ne5 Rc8", "Qf3")).toBe(true);
    expect(plan(outpost, "Bb7 Ne5 Rc8", "Re1")).toBe(true);
    // Their knight chases the bishop first: the bishop's little house, not the jump.
    expect(hint(outpost, "Nh5")).toBe("Bh2");
    // The second knight follows only once they have answered the queen.
    expect(hint(outpost, "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 g6")).toBe("Nf3");
    expect(hint(outpost, "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 f5")).not.toBe("Nf3");
    expect(hint(outpost, "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 a5")).toBeNull();
    // A pawn chases the bishop: it moves first, and that counts as the plan.
    expect(hint(outpost, "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 Kh8 Nf3 c4")).toMatch(/^B/);
    expect(plan(outpost, "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 Kh8 Nf3 c4", "Bc2")).toBe(true);
    // Their knight jumps forward instead: no queen arrow (it needs an only-move later).
    expect(hint(outpost, "Bb7 Ne5 Nxe5 dxe5 Ne4")).not.toBe("Qg4");
    // They take the center pawn first: take back before any jumping.
    expect(hint(outpost, "cxd4")).toBe("exd4");
    expect(plan(outpost, "cxd4", "exd4")).toBe(true);
  });

  it("1.9: rook behind the pawn, push, and the right way to take back", () => {
    expect(praise(door, "b6", "Re1")).toEqual(LINES.rookBehind);
    expect(praise(door, "b6 Re1 Bb7", "e4")).toEqual(LINES.openDoor);
    expect(plan(door, "b6", "e4")).toBe(false);
    expect(praise(door, "b6 Re1 Bb7 e4 dxe4", "Nxe4")).toEqual(LINES.knightBack);
    expect(plan(door, "b6 Re1 Bb7 e4 dxe4", "Bxe4")).toBe(false);
    expect(praise(door, "b6 Re1 Bb7 e4 cxd4", "e5")).toEqual(LINES.pawnFork);
    // Their own break first: the push would be a mistake, so the steps stand down.
    expect(hint(door, "e5")).not.toBe("Re1");
    expect(plan(door, "e5", "dxe5")).toBe(true);
    // They take the center pawn before the push: take back first.
    expect(hint(door, "b6 Re1 cxd4")).toBe("exd4");
    // A free piece comes before the plan.
    expect(hint(door, "b6 Re1 Ba6")).toBe("Bxa6");
  });

  it("goals: the key move played and no material lost", () => {
    for (const n of plans) {
      const sans = n.blueprintSteps.map((s) => s.moveSan);
      expect(n.evaluateStructure(new Chess(n.startingFen), []).achieved, n.id).toBe(false);
      expect(n.evaluateStructure(new Chess(after(sans.join(" "), n.startingFen)), sans).achieved, n.id).toBe(true);
    }
    // The trade instead of the step back: sound, but not this lesson's goal.
    const traded = "Bd6 Bxd6 Qxd6 Nbd2 O-O Bd3";
    expect(stepBack.evaluateStructure(new Chess(after(traded, stepBack.startingFen)), sanList(traded)).achieved).toBe(false);
    // Jumped in but dropped the knight for nothing.
    const lost = "Bb7 Ne5 Nxe5 a3";
    expect(outpost.evaluateStructure(new Chess(after(lost, outpost.startingFen)), sanList(lost)).achieved).toBe(false);
  });
});

