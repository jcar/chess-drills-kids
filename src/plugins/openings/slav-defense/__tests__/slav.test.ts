// Slav Defense: the teaching layer does what the lessons say. The engine side
// (every player move in engineCheckedLines is sound) is `npm run validate`.

import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import plugin, { ARENA_DRILLS, EARLY_DRILLS, GUARD_DRILLS, HOLD_DRILLS, MIDDLE_DRILLS, PUSH_DRILLS, STRIKE_DRILLS, SWAP_DRILLS, WAIT_DRILLS, type Drill } from "../index.ts";
import { hintSan, isSlavCalm, slavHints } from "../predicates.ts";
import { START_FEN } from "../../../../chess/position.ts";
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
  "the-bishop-comes-early": EARLY_DRILLS,
  "knight-to-the-middle": MIDDLE_DRILLS,
  "the-helper-strikes": STRIKE_DRILLS,
};

/** Lessons that start from move one (the others, "what now?", start from a built setup). */
const fromTheStart = (n: OpeningNode) => n.startingFen === START_FEN;
const EARLY = "the-bishop-comes-early";

describe("the opening", () => {
  it("is for Black against the queen's pawn: six lessons to the boss, then three more", () => {
    expect(plugin.playerColor).toBe("b");
    expect(plugin.repertoireSlot).toBe("black-vs-d4");
    expect(plugin.nodes.map((n) => n.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(plugin.nodes.filter((n) => n.kind === "boss").map((n) => n.order)).toEqual([6]);
    for (const n of plugin.nodes.filter(fromTheStart)) expect(n.leadInOpponentMoveSan).toBe("d4");
    // The "what now?" lessons start from a built setup with White to move.
    const later = plugin.nodes.filter((n) => !fromTheStart(n));
    expect(later.map((n) => n.order)).toEqual([8, 9]);
    for (const n of later) {
      expect(n.leadInOpponentMoveSan).toBeUndefined();
      expect(new Chess(n.startingFen).turn()).toBe("w");
    }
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
      const g = new Chess(n.startingFen);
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
      expect(hinted).toBeGreaterThanOrEqual(fromTheStart(n) ? 4 : 3);
    });

    it(`${name}: the drills are positions with Black to move, and the hint is the answer`, () => {
      const drills = DRILLS[name];
      expect(n.reviewDrills).toEqual(drills.map(([position]) => position));
      for (const [position, answer] of drills) {
        const c = new Chess(after(position, n.startingFen));
        expect(c.turn()).toBe("b");
        expect(hintSan(c, slavHints(c)), position).toBe(answer);
        const next = new Chess(c.fen());
        next.move(answer);
        expect(n.isThemeMove!(c, next, answer), position).toBe(true);
        expect(n.engineCheckedLines).toContain(`${position} ${answer}`);
      }
    });

    it(`${name}: the bot is steered to the side pawn and along the blueprint`, () => {
      if (!fromTheStart(n)) {
        // From a built setup: White's first move is steered along the blueprint.
        const first = n.blueprintSteps[0].moveSan;
        expect(branchBonuses(n, n.startingFen)[first] ?? 0, first).toBeGreaterThanOrEqual(300);
        return;
      }
      expect(branchBonuses(n, after("d4 d5")).c4).toBeGreaterThanOrEqual(300);
      if (n.kind === "boss") return;
      const sans = n.blueprintSteps.map((s) => s.moveSan);
      // White's third and fourth moves decide which lesson this is.
      for (const ply of [4, 6]) {
        const bonus = branchBonuses(n, after(sans.slice(0, ply).join(" ")))[sans[ply]] ?? 0;
        expect(bonus, `${sans.slice(0, ply + 1).join(" ")}`).toBeGreaterThanOrEqual(300);
      }
    });

    if (fromTheStart(n))
      it(`${name}: the bishop comes out early only in the lesson about it`, () => {
        const tree = JSON.parse(readFileSync("public/data/explorer/slav-defence.json", "utf8")) as ExplorerTree;
        for (const line of ["d4 d5 c4 c6", "d4 d5 c4 c6 Nc3 Nf6", "d4 d5 c4 c6 Nf3 Nf6"]) {
          const fen = after(line);
          const g = new Chess(fen);
          const early = explorerMoves(tree, fen)
            .map((m) => g.moves({ verbose: true }).find((x) => x.lan === m.uci)!.san)
            .filter((san) => san === "Bf4" || san === "Bg5");
          expect(early.length).toBeGreaterThan(0);
          const b = branchBonuses(n, fen);
          // Lesson 7 brings it out after either knight (not on move three: 3% of games, and a second calm move in a row).
          const wanted = name === EARLY && line !== "d4 d5 c4 c6";
          for (const san of early) {
            if (wanted) expect(b[san] ?? 0, `${san} after ${line}`).toBeGreaterThanOrEqual(600);
            else expect(b[san] ?? 0, `${san} after ${line}`).toBeLessThanOrEqual(-600);
          }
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

describe("their bishop comes early (lesson 7)", () => {
  const starts = ["d4 d5 c4 c6 Nc3 Nf6 Bg5", "d4 d5 c4 c6 Nf3 Nf6 Bg5", "d4 d5 c4 c6 Nc3 Nf6 Bf4", "d4 d5 c4 c6 Nf3 Nf6 Bf4"];
  const calm = (moves: string, san: string) => isSlavCalm(new Chess(after(moves)), san);

  it("the same wall, door first: the calm choice, with its own praise", () => {
    for (const s of starts) {
      expect(hint(s), s).toBe("e6");
      expect(praise(s, "e6"), s).toBe("slav-defense.praise.early-bishop");
      expect(calm(s, "e6"), s).toBe(true);
    }
  });

  it("taking their side pawn is still not the plan, and it is not a calm choice", () => {
    for (const s of starts) {
      expect(isPlan(s, "dxc4"), s).toBe(false);
      expect(calm(s, "dxc4"), s).toBe(false);
    }
  });

  it("a calm choice exists only while their bishop is out early and the side pawn could be taken", () => {
    // The usual order: their bishop is still at home.
    expect(calm("d4 d5 c4 c6 Nc3 Nf6 Nf3", "e6")).toBe(false);
    expect(calm("d4 d5 c4 c6 Nf3 Nf6 e3", "Bf5")).toBe(false);
    // Their door pawn has moved: the side pawn is guarded, and the usual limit applies again.
    expect(calm("d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 e3", "Be7")).toBe(false);
    // Still loose a move later: building on is calm too.
    expect(calm("d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 Nf3", "Bd6")).toBe(true);
    // A move that is not the plan never is.
    expect(calm("d4 d5 c4 c6 Nc3 Nf6 Bg5", "h6")).toBe(false);
    expect(calm("d4 d5 c4 c6 Nc3 Nf6 Bg5", "Ne4")).toBe(false);
    // Only this opening's nodes declare one, and every node of it does or none needs to: lesson 7 must.
    expect(node(EARLY).isCalmChoice).toBe(isSlavCalm);
  });

  it("against the bishop on g5 the pin is broken; if it takes the knight first, the queen takes back", () => {
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 e3")).toBe("Be7");
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 Bxf6")).toBe("Qxf6");
    expect(praise("d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 Bxf6", "Qxf6")).toBe("slav-defense.praise.queen-takes-back");
    // With the bishop already between, it takes back as before.
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Be7 Bxf6")).toBe("Bxf6");
  });

  it("against the bishop on f4 ours stands in front of it, and trades", () => {
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 e3")).toBe("Bd6");
    expect(praise("d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 e3", "Bd6")).toBe("slav-defense.praise.offer-trade");
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 e3 Bd6 Bxd6")).toBe("Qxd6");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 Bf4 e6 e3 Bd6 Nc3")).toBe("Bxf4");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 Bf4 e6 e3 Bd6 Bg3")).toBe("O-O");
    // Not in the Exchange (the side lane is open: the fork lesson's moves apply there).
    expect(hint("d4 d5 c4 c6 cxd5 cxd5 Bf4 Nf6 e3 e6 Nc3")).not.toBe("Bd6");
  });

  it("their knight jumps in between the bishops: castle, and then no arrow", () => {
    const between = "d4 d5 c4 c6 Nf3 Nf6 Bf4 e6 e3 Bd6 Ne5";
    expect(hint(between)).toBe("O-O");
    expect(hint(`${between} O-O Nc3`)).toBeNull();
    // No arrow means every sound move counts.
    expect(isPlan(`${between} O-O Nc3`, "c5")).toBe(true);
  });

  it("with their bishop on f4 a pawn that pushes past is not poked: keep building", () => {
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 Bf4 e6 c5")).toBe("Nbd7");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 c5")).toBe("b6");
  });

  it("their queen eyes the side pawn with the bishop on f4: one square further out", () => {
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 cxd5 exd5 Nf3 Bf5 Qb3")).toBe("Qb6");
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Qb3")).toBe("Qc8");
  });
});

describe("what now? (lessons 8 and 9)", () => {
  const middle = node("knight-to-the-middle");
  /** The same setup with the king's bishop on its other square. */
  const ON_E7 = "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Be2 h6 O-O Nbd7 b3 Be7 Bb2 O-O";
  const strike = node("the-helper-strikes");
  const from = (n: OpeningNode, moves: string) => {
    const c = new Chess(after(moves, n.startingFen));
    return hintSan(c, slavHints(c));
  };
  const praised = (n: OpeningNode, moves: string, san: string) => {
    const b = new Chess(after(moves, n.startingFen));
    const a = new Chess(b.fen());
    a.move(san);
    return n.praise!(b, a, san)?.voiceId ?? null;
  };

  it("both start from setups the earlier lessons' own hints build", () => {
    const fill = (white: string[]) => {
      const g = new Chess();
      for (const w of white) {
        g.move(w);
        const c = new Chess(g.fen());
        g.move(hintSan(c, slavHints(c))!);
      }
      return g.fen();
    };
    expect(fill(["d4", "c4", "Nf3", "e3", "Nc3", "Be2", "O-O", "b3", "Bb2"])).toBe(middle.startingFen);
    const built = new Chess(fill(["d4", "c4", "Nc3", "Nf3", "e3", "Bd3", "O-O"]));
    built.move("b3");
    expect(built.fen()).toBe(after("b3", strike.startingFen));
  });

  it("lesson 8: the knight goes to the middle, trades itself, and the bishop takes its place", () => {
    for (const first of ["Rc1", "h3", "a4", "Qd2"]) expect(from(middle, first), first).toBe("Ne4");
    expect(praised(middle, "Rc1", "Ne4")).toBe("slav-defense.praise.knight-middle");
    // They take: with our bishop on d6 the pawn takes back and chases their knight…
    expect(from(middle, "Rc1 Ne4 Nxe4")).toBe("dxe4");
    expect(praised(middle, "Rc1 Ne4 Nxe4", "dxe4")).toBe("slav-defense.praise.pawn-chases");
    // …with it on e7 the bishop takes back and stays in the middle.
    expect(hint(`${ON_E7} Rc1 Ne4 Nxe4`)).toBe("Bxe4");
    expect(praise(`${ON_E7} Rc1 Ne4 Nxe4`, "Bxe4")).toBe("slav-defense.praise.bishop-for-knight");
    expect(hint(`${ON_E7} Rc1`)).toBe("Ne4");
    expect(from(middle, "Rc1 Ne4 h3")).toBe("Nxc3");
    expect(from(middle, "Rc1 Ne4 h3 Nxc3 Bxc3")).toBe("Be4");
    expect(praised(middle, "Rc1 Ne4 h3 Nxc3 Bxc3", "Be4")).toBe("slav-defense.praise.bishop-middle");
  });

  it("lesson 8: not into two attackers, not while the bishop is chased, and no trade into a pin", () => {
    // A second knight covers the square: no jump.
    expect(from(middle, "Nd2")).not.toBe("Ne4");
    // The chased bishop steps into its little house first.
    expect(from(middle, "Nh4")).toBe("Bh7");
    // Their bishop offers a trade: that comes first too.
    expect(from(middle, "Bd3")).toBe("Bxd3");
    // Their rook behind the knight: a pin is better than the trade, so there is no arrow for it.
    expect(from(middle, "Re1 Ne4 h3")).not.toBe("Nxc3");
    // Their knight left f3: the bishop would be kicked out of the middle, so no arrow.
    expect(from(middle, "Rc1 Ne4 Ne1 Nxc3 Bxc3")).toBeNull();
    // A queen left hanging is taken before anything else.
    expect(from(middle, "Qc2")).toBe("Bxc2");
  });

  it("lesson 9: side door, bishop out, then the helper pawn strikes", () => {
    expect(from(strike, "b3")).toBe("b6");
    expect(from(strike, "b3 b6 Bb2")).toBe("Bb7");
    for (const w of ["Qe2", "Rc1", "Qc2", "Re1", "h3", "a4"]) expect(from(strike, `b3 b6 Bb2 Bb7 ${w}`), w).toBe("c5");
    expect(praised(strike, "b3 b6 Bb2 Bb7 Qe2", "c5")).toBe("slav-defense.praise.helper-strikes");
  });

  it("lesson 9: after the strike, take back with the door pawn, take if they wait, knight takes the striker's taker", () => {
    expect(from(strike, "b3 b6 Bb2 Bb7 Qe2 c5 cxd5")).toBe("exd5");
    expect(praised(strike, "b3 b6 Bb2 Bb7 Qe2 c5 cxd5", "exd5")).toBe("slav-defense.praise.door-holds");
    expect(from(strike, "b3 b6 Bb2 Bb7 Qe2 c5 Rfd1")).toBe("cxd4");
    expect(from(strike, "b3 b6 Bb2 Bb7 Re1 c5 dxc5")).toBe("Nxc5");
    // Once the middle has changed there is no arrow for a later take.
    expect(from(strike, "b3 b6 Bb2 Bb7 Qe2 c5 cxd5 exd5 Rac1")).not.toBe("cxd4");
    // They don't take back. Their knight still there: take it. Four of theirs on our pawn: it takes on.
    // Three: the pawn beside it holds it.
    expect(from(strike, "b3 b6 Bb2 Bb7 Qe2 c5 h3 cxd4 Rfd1")).toBe("dxc3");
    expect(from(strike, "b3 b6 Bb2 Bb7 Qc2 c5 Qd1 cxd4 Ne2")).toBe("dxe3");
    expect(from(strike, "b3 b6 Bb2 Bb7 Qe2 c5 h3 cxd4 Nb5")).toBe("dxe3");
    expect(from(strike, "b3 b6 Bb2 Bb7 Qe2 c5 h3 cxd4 Nb1")).toBe("e5");
    expect(from(strike, "b3 b6 Bb2 Bb7 Qe2 c5 h3 cxd4 Na4")).toBe("e5");
  });

  it("lesson 9: no strike with their knight already in the middle, and their middle push is taken first", () => {
    expect(from(strike, "b3 b6 Bb2 Bb7 Ne5")).not.toBe("c5");
    expect(from(strike, "Qe2 b6 e4")).toBe("dxe4");
  });

  it("the door pawn's take-back line fits the pawns", () => {
    // Helper pawn still home: it "stays home on guard"; already struck: the door pawn "holds the middle".
    expect(praise("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 cxd5", "exd5")).toBe("slav-defense.praise.helper-stays");
  });

  it("goals: the knight reached the middle; the helper pawn struck", () => {
    const run = (n: OpeningNode, moves: string) => n.evaluateStructure(new Chess(after(moves, n.startingFen)), sanList(moves));
    expect(run(middle, "Rc1 Ne4 h3 Nxc3 Bxc3 Be4").achieved).toBe(true);
    expect(run(middle, "Rc1 Re8 h3 a5").achieved).toBe(false);
    expect(run(strike, "b3 b6 Bb2 Bb7 Qe2 c5 Rfd1 cxd4").achieved).toBe(true);
    expect(run(strike, "b3 b6 Bb2 Bb7 Qe2 Re8").achieved).toBe(false);
  });
});

describe("free pieces", () => {
  it("a piece takes a free piece on the edge or in the middle, not the pawn that would leave its post", () => {
    expect(hint("d4 d5 c4 c6 Bh6")).toBe("Nxh6");
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 e3 Nbd7 Bd3 Be7 O-O O-O Be4")).toBe("Nxe4");
    // A pawn pushed into the middle is still taken by the center pawn.
    expect(hint("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 e3 Nbd7 Bd3 Be7 O-O O-O e4")).toBe("dxe4");
  });

  it("a piece that lands on the center square is taken by the door pawn too", () => {
    expect(hint("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Be2 h6 O-O Nbd7 b3 Bd6 Bb2 O-O Nxd5")).toBe("exd5");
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
