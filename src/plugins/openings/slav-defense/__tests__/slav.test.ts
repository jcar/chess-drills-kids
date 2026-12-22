// Slav Defense: the teaching layer does what the lessons say. The engine side
// (every player move in engineCheckedLines is sound) is `npm run validate`.

import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import plugin, { ARENA_DRILLS, GUARD_DRILLS, HOLD_DRILLS, PUSH_DRILLS, SWAP_DRILLS, WAIT_DRILLS, type Drill } from "../index.ts";
import { hintSan, slavHints } from "../predicates.ts";
import { after, sanList } from "../../../../chess/position.ts";
import { branchBonuses } from "../../../../engine/BotAdapter.ts";
import { explorerMoves, type ExplorerTree } from "../../../../engine/explorer.ts";
import type { OpeningNode } from "../../../types.ts";

const node = (name: string): OpeningNode => {
  const n = plugin.nodes.find((x) => x.id === `slav-defense.${name}`);
  if (!n) throw new Error(`no node ${name}`);
  return n;
};
const any = plugin.nodes[0];

/** [before, after] for `san` played after `moves`. */
const play = (moves: string, san: string): [Chess, Chess] => {
  const fen = after(moves);
  const b = new Chess(fen);
  const a = new Chess(fen);
  a.move(san);
  return [b, a];
};
const hint = (moves: string) => {
  const c = new Chess(after(moves));
  return hintSan(c, slavHints(c));
};
const isPlan = (moves: string, san: string) => any.isThemeMove!(...play(moves, san), san);
const praise = (moves: string, san: string) => any.praise!(...play(moves, san), san)?.voiceId ?? null;

const DRILLS: Record<string, Drill[]> = {
  "hold-the-middle": HOLD_DRILLS,
  "guard-the-side-pawn": GUARD_DRILLS,
  "the-bishop-waits": WAIT_DRILLS,
  "swap-in-the-middle": SWAP_DRILLS,
  "they-push-past": PUSH_DRILLS,
  "slav-boss-arena": ARENA_DRILLS,
};

describe("the opening", () => {
  it("is for Black against the queen's pawn, six lessons, the boss last", () => {
    expect(plugin.playerColor).toBe("b");
    expect(plugin.repertoireSlot).toBe("black-vs-d4");
    expect(plugin.nodes.map((n) => n.order)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(plugin.nodes.at(-1)!.kind).toBe("boss");
    for (const n of plugin.nodes) expect(n.leadInOpponentMoveSan).toBe("d4");
  });

  it("every lesson says the plan's praise lines, so they get recorded", () => {
    for (const n of plugin.nodes) expect(n.extraLines!.length).toBeGreaterThan(15);
  });
});

describe("every lesson", () => {
  for (const n of plugin.nodes) {
    const name = n.id.split(".")[1];

    it(`${name}: the hint arrow follows the blueprint, and each of its moves is the plan`, () => {
      const sans = n.blueprintSteps.map((s) => s.moveSan);
      const g = new Chess();
      let hinted = 0;
      for (const san of sans) {
        if (g.turn() === "b") {
          const before = new Chess(g.fen());
          const want = hintSan(before, n.guidedHintShapes!(before));
          // After the strike in the middle (lesson 5) the game is open: no arrow, every sound move counts.
          if (want) {
            expect(want, `at ${g.history().join(" ")}`).toBe(san);
            hinted++;
          }
          const afterIt = new Chess(g.fen());
          afterIt.move(san);
          expect(n.isThemeMove!(before, afterIt, san), `${san} at ${g.history().join(" ")}`).toBe(true);
        }
        g.move(san);
      }
      expect(hinted).toBeGreaterThanOrEqual(4);
    });

    it(`${name}: the drills are positions with Black to move, and the hint is the answer`, () => {
      const drills = DRILLS[name];
      expect(n.reviewDrills).toEqual(drills.map(([position]) => position));
      for (const [position, answer] of drills) {
        expect(new Chess(after(position)).turn()).toBe("b");
        expect(hint(position), position).toBe(answer);
        expect(isPlan(position, answer), position).toBe(true);
        expect(n.engineCheckedLines).toContain(`${position} ${answer}`);
      }
    });

    it(`${name}: the bot is steered to the side pawn and along the blueprint`, () => {
      expect(branchBonuses(n, after("d4 d5")).c4).toBeGreaterThanOrEqual(300);
      if (n.kind === "boss") return;
      const sans = n.blueprintSteps.map((s) => s.moveSan);
      // White's third and fourth moves decide which lesson this is.
      for (const ply of [4, 6]) {
        const bonus = branchBonuses(n, after(sans.slice(0, ply).join(" ")))[sans[ply]] ?? 0;
        expect(bonus, `${sans.slice(0, ply + 1).join(" ")}`).toBeGreaterThanOrEqual(300);
      }
    });

    it(`${name}: the bot never brings the bishop out early (only a sharp pawn grab holds there)`, () => {
      const tree = JSON.parse(readFileSync("public/data/explorer/slav-defence.json", "utf8")) as ExplorerTree;
      for (const line of ["d4 d5 c4 c6", "d4 d5 c4 c6 Nc3 Nf6", "d4 d5 c4 c6 Nf3 Nf6"]) {
        const fen = after(line);
        const g = new Chess(fen);
        const early = explorerMoves(tree, fen)
          .map((m) => g.moves({ verbose: true }).find((x) => x.lan === m.uci)!.san)
          .filter((san) => san === "Bf4" || san === "Bg5");
        expect(early.length).toBeGreaterThan(0);
        const b = branchBonuses(n, fen);
        for (const san of early) expect(b[san] ?? 0, `${san} after ${line}`).toBeLessThanOrEqual(-600);
      }
    });
  }
});

describe("the plan", () => {
  it("helper pawn, not a capture: taking their side pawn is not the plan", () => {
    expect(hint("d4 d5 c4")).toBe("c6");
    expect(isPlan("d4 d5 c4", "dxc4")).toBe(false);
    expect(isPlan("d4 d5 c4", "e6")).toBe(false);
    expect(praise("d4 d5 c4", "c6")).toBe("slav-defense.praise.helper-pawn");
  });

  it("the bishop comes out only while no knight hits the center pawn", () => {
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3")).toBe("Bf5");
    expect(isPlan("d4 d5 c4 c6 Nf3 Nf6 e3", "e6")).toBe(false);
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Nf3")).toBe("e6");
    expect(isPlan("d4 d5 c4 c6 Nc3 Nf6 Nf3", "Bf5")).toBe(false);
    expect(praise("d4 d5 c4 c6 Nc3 Nf6 Nf3", "e6")).toBe("slav-defense.praise.door-first");
  });

  it("the helper pawn takes back; with the door closed, the door pawn does", () => {
    expect(hint("d4 d5 c4 c6 cxd5")).toBe("cxd5");
    expect(isPlan("d4 d5 c4 c6 cxd5", "Qxd5")).toBe(false);
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 cxd5")).toBe("exd5");
    expect(isPlan("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 cxd5", "cxd5")).toBe(false);
    // Bishop already out: still the door pawn, so the helper pawn stays on guard.
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 cxd5")).toBe("exd5");
    expect(praise("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 cxd5", "exd5")).toBe("slav-defense.praise.helper-stays");
    // …and then the bishop is free again.
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 cxd5 exd5 e3")).toBe("Bf5");
  });

  it("their queen eyes the side pawn: the queen steps next door, in every setup", () => {
    for (const line of ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3", "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Qb3", "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 cxd5 cxd5 Qb3"]) {
      expect(hint(line), line).toBe("Qc8");
      // Building on and leaving the pawn hanging is not the plan.
      expect(isPlan(line, "Nbd7"), line).toBe(false);
    }
  });

  it("a chased bishop steps back (into the little house if it is built) and the pawn takes toward the middle", () => {
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4")).toBe("Bg6");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4 Bg6 Nxg6")).toBe("hxg6");
    expect(isPlan("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4 Bg6 Nxg6", "fxg6")).toBe(false);
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Be2 h6 O-O Nbd7 Nh4")).toBe("Bh7");
  });

  it("a pin is broken with the bishop, and the bishop that takes the knight is taken by the bishop", () => {
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5")).toBe("Be7");
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Be7 Bxf6")).toBe("Bxf6");
    expect(isPlan("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Be7 Bxf6", "gxf6")).toBe(false);
  });

  it("the fork beside the queen is met with a check first, and a blocking bishop is traded", () => {
    expect(hint("d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 e6 Nb5")).toBe("Bb4+");
    expect(isPlan("d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 e6 Nb5", "Na6")).toBe(false);
    expect(praise("d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 e6 Nb5", "Bb4+")).toBe("slav-defense.praise.check-first");
    expect(hint("d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 e6 Nb5 Bb4+ Bd2")).toBe("Bxd2+");
    // No fork threat without their bishop: just keep building.
    expect(hint("d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Nb5")).not.toBe("Bb4+");
  });

  it("they push past: strike at once, poke later, and take the pawn they leave there", () => {
    expect(hint("d4 d5 c4 c6 c5")).toBe("e5");
    expect(hint("d4 d5 c4 c6 c5 e5 dxe5")).toBe("Bxc5");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 c5")).toBe("b6");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 c5 b6 b4")).toBe("a5");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 c5 b6 Nc3")).toBe("bxc5");
    // They don't take after the strike: we do. Once their chain's back pawn is poked too, it is taken.
    expect(hint("d4 d5 c4 c6 c5 e5 Nc3")).toBe("exd4");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 c5 b6 b4 a5 Ba3")).toBe("axb4");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 c5 b6 b4 a5 Qb3")).not.toBe("axb4");
  });

  it("after the strike the game is open: no arrow, and every move counts as the plan", () => {
    const line = "d4 d5 c4 c6 c5 e5 dxe5 Bxc5 Nf3";
    expect(hint(line)).toBeNull();
    for (const san of ["Ne7", "Bf5", "Nd7", "Qb6"]) expect(isPlan(line, san), san).toBe(true);
    // A bishop that gets chased there still has to move.
    expect(hint("d4 d5 c4 c6 c5 e5 dxe5 Bxc5 a3 Ne7 b4")).toBe("Bb6");
  });

  it("the order of two building moves is the player's choice, and both bishop squares count", () => {
    const line = "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3";
    expect(hint(line)).toBe("Nbd7");
    for (const san of ["Nbd7", "Be7", "Bd6"]) expect(isPlan(line, san), san).toBe(true);
    expect(isPlan(line, "Na6")).toBe(false);
  });

  it("something free comes before the plan, and so does a piece in danger", () => {
    // Their queen takes the guarded pawn: take the queen.
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3 e6 Qxb7")).toBe("Qxb7");
    // The center pawn doesn't take their side pawn, but it does take a bishop left there.
    expect(hint("d4 d5 c4 c6 cxd5 cxd5 Qa4+ Nc6 e3 Nf6 Bc4")).toBe("dxc4");
    // A rook left to the bishop, even while the bishop is being chased.
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4 Bg6 Rb1")).toBe("Bxb1");
    // A pawn offered in the middle that their knight can't win back.
    expect(hint("d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 e4")).toBe("dxe4");
    // A check is blocked with a new piece.
    expect(hint("d4 d5 c4 c6 cxd5 cxd5 Qa4+")).toBe("Nc6");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 cxd5 cxd5 Bb5+")).toBe("Nbd7");
  });

  it("is quiet when it is not Black's turn", () => {
    const c = new Chess(after("d4 d5 c4 c6 Nf3"));
    c.move("Nf6");
    expect(slavHints(c)).toEqual([]);
  });
});

describe("goals", () => {
  const structure = (name: string, line: string) => node(name).evaluateStructure(new Chess(after(line)), sanList(line));

  it("lesson 1 wants the helper pawn and the bishop out before the door closes", () => {
    expect(structure("hold-the-middle", "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Be7 b3 O-O").achieved).toBe(true);
    // Door first here: built and castled, but the bishop never got out in time.
    const shut = structure("hold-the-middle", "d4 d5 c4 c6 Nf3 Nf6 e3 e6 Nc3 Nbd7 Bd3 Be7 O-O O-O");
    expect(shut.achieved).toBe(false);
    expect(shut.progressRatio).toBeGreaterThan(0.5);
  });

  it("lesson 3 wants the door first", () => {
    expect(structure("the-bishop-waits", "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 e3 Nbd7 Bd3 Be7 O-O O-O").achieved).toBe(true);
    expect(structure("the-bishop-waits", "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Be7 b3 O-O").achieved).toBe(false);
  });

  it("lesson 2 wants the side pawn kept", () => {
    expect(structure("guard-the-side-pawn", "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3 e6 Be2 Nbd7 O-O Be7 Bd2 O-O").achieved).toBe(true);
    expect(structure("guard-the-side-pawn", "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 e6 Qxb7 Nbd7 Nc3 Be7 Be2 O-O").achieved).toBe(false);
  });

  it("lessons 4 and 5 want the take-back and the answer to the push", () => {
    expect(structure("swap-in-the-middle", "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Bf4 Nc6 e3 Be7 Bd3 O-O").achieved).toBe(true);
    expect(structure("they-push-past", "d4 d5 c4 c6 c5 e5 dxe5 Bxc5 Nf3 Ne7 Nc3 O-O e3 Nd7").achieved).toBe(true);
    expect(structure("they-push-past", "d4 d5 c4 c6 c5 Nf6 Nc3 e6 Nf3 Be7 e3 O-O").achieved).toBe(false);
  });
});
