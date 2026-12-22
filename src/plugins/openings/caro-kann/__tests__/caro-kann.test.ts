// Caro-Kann Shield: the teaching layer does what the lessons say. The engine
// side (every player move in engineCheckedLines is sound) is `npm run validate`.

import { existsSync, readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import plugin from "../index.ts";
import { START_FEN, after, sanList } from "../../../../chess/position.ts";
import { branchBonuses, chooseBotMove } from "../../../../engine/BotAdapter.ts";
import type { ExplorerTree } from "../../../../engine/explorer.ts";
import type { OpeningNode } from "../../../types.ts";
import { PLAN_LINES, hintSan } from "../plans.ts";
import { LINES } from "../predicates.ts";

const node = (name: string): OpeningNode => {
  const n = plugin.nodes.find((x) => x.id === `caro-kann.${name}`);
  if (!n) throw new Error(`no node ${name}`);
  return n;
};

/** The "what now?" lessons (2.8, 2.9): they start from a later position, with White to move. */
const PLAN_NODES = ["poke-the-chain", "the-open-road"];

/** [before, after] for `san` played after `moves` (from the start position, or a node's own start). */
const play = (moves: string, san: string, from = START_FEN): [Chess, Chess] => {
  const fen = after(moves, from);
  const b = new Chess(fen);
  const a = new Chess(fen);
  a.move(san);
  return [b, a];
};

/** The plan answer for each review drill; validate engine-checks it because drill + answer starts an engine-checked line. */
const DRILL_ANSWERS: Record<string, Record<string, string>> = {
  "helper-pawn": {
    "e4 c6 d4": "d5",
    "e4 c6 Nf3": "d5",
    "e4 c6 d4 d5 exd5": "cxd5",
    "e4 c6 Nf3 d5 exd5": "cxd5",
    "e4 c6 Nc3 d5 exd5": "cxd5",
    "e4 c6 Qf3 d5 exd5": "cxd5",
  },
  "advance-escape": {
    "e4 c6 d4 d5 e5": "Bf5",
    "e4 c6 d4 d5 e5 Bf5 Nf3": "e6",
    "e4 c6 d4 d5 e5 Bf5 Nc3 e6 g4": "Bg6",
    "e4 c6 d4 d5 e5 Bf5 g4": "Be4",
    "e4 c6 d4 d5 e5 Bf5 Bd3": "Bxd3",
    "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2": "c5",
  },
  "exchange-activate": {
    "e4 c6 d4 d5 exd5": "cxd5",
    "e4 c6 d4 d5 exd5 cxd5 Bd3": "Nc6",
    "e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Bd3": "Bg4",
    "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4": "Bg4",
    "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3": "Qd7",
    "e4 c6 d4 d5 exd5 cxd5 Bb5+": "Bd7",
    "e4 c6 d4 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+": "Nxd7",
  },
  "kick-the-queen": {
    "e4 c6 Bc4": "d5",
    "e4 c6 Bc4 d5 Bb3 dxe4 Qh5": "e6",
    "e4 c6 Qh5": "Nf6",
    "e4 c6 Qh5 Nf6 Qe5": "d6",
    "e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 Qf3": "Bg4",
    "e4 c6 Bc4 d5 exd5 cxd5 Qf3": "dxc4",
    "e4 c6 Qh5 Nf6 Qe5 d6 Qg3": "Nxe4",
    "e4 c6 Qf3 d5 exd5": "cxd5",
  },
  "same-shield-vs-d4": {
    d4: "d5",
    "d4 d5 Bf4": "Bf5",
    "d4 d5 Bf4 Bf5 e3": "e6",
    "d4 d5 Nf3 Bf5 e3": "e6",
    "d4 d5 Bf4 Bf5 e3 e6 Nf3 Nf6 Bd3": "Bxd3",
    "d4 d5 Bf4 Bf5 e3 e6 c4 c6 Nc3 Nf6 Qb3": "Qc8",
    "d4 d5 c4": "c6",
  },
  "caro-boss-arena": {
    "e4 c6 d4 d5 Nc3": "dxe4",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4": "Bf5",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3": "Bg6",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4": "h6",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5": "Bh7",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Bd3": "Qxd4",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+": "exf6",
  },
  "poke-the-chain": {
    Nf3: "c5",
    "Nf3 c5 c3": "cxd4",
    "Nf3 c5 c3 cxd4 cxd4": "Nc6",
    "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O": "Nge7",
    "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3": "Nf5",
    "Nf3 c5 dxc5": "Bxc5",
    "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3 Nf5 g4": "Nh4",
  },
  "the-open-road": {
    Re1: "Bh5",
    "Re1 Bh5 h3": "Bg6",
    "Re1 Bh5 h3 Bg6 Bxg6": "hxg6",
    "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Rc1": "Rac8",
    "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Rc1 Rac8 a3": "Rc7",
    "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Rc1 Rac8 a3 Rc7 Qe2": "Rfc8",
    "Re1 Bh5 Nf1 Bg6 Ng3": "Bxd3",
    Qb3: "Rab8",
  },
  "shield-vs-anything": {
    Nf3: "d5",
    c4: "e6",
    "Nf3 d5 g3": "Bg4",
    "Nf3 d5 b3": "Bf5",
    "Nc3 d5 e3": "Nf6",
    "Nf3 d5 g3 Bg4 Bg2": "e6",
    "Nf3 d5 g3 Bg4 Bg2 e6 h3": "Bxf3",
    "Nf3 d5 g3 Bg4 Bg2 e6 O-O": "c6",
  },
};

describe("caro-kann plugin", () => {
  it("has the SPEC §7.2 nodes in order, 2.7 after the boss, then the two plan lessons", () => {
    expect(plugin.nodes.map((n) => n.id.split(".")[1])).toEqual(["helper-pawn", "advance-escape", "exchange-activate", "kick-the-queen", "same-shield-vs-d4", "caro-boss-arena", "shield-vs-anything", ...PLAN_NODES]);
    expect(plugin.nodes.map((n) => n.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("is a Black world: every node starts with a White lead-in, except 2.7 and the plan lessons, where the bot picks White's first move", () => {
    const botStarts = (n: OpeningNode) => n.id.endsWith("vs-anything") || PLAN_NODES.includes(n.id.split(".")[1]);
    for (const n of plugin.nodes) expect(n.leadInOpponentMoveSan).toBe(n.id.endsWith("vs-d4") ? "d4" : botStarts(n) ? undefined : "e4");
    expect(node("shield-vs-anything").blueprintSteps[0].moveSan).toBe("Nf3");
  });

  it("ships the explorer data each node's bot loads", () => {
    for (const n of plugin.nodes) expect(existsSync(`public/data/explorer/${n.explorer ?? plugin.explorer}.json`)).toBe(true);
  });

  it("the recipe is legal and is the dream setup (Advance structure achieved)", () => {
    const sans = sanList(plugin.recipe!);
    const g = new Chess();
    for (const s of sans) g.move(s);
    expect(node("advance-escape").evaluateStructure(g, sans).achieved).toBe(true);
  });

  it("boss games: 12 moves, 14 in the arena, which meets every persona; 10 in the plan lessons", () => {
    for (const n of plugin.nodes) expect(n.bossMoves).toBe(n.kind === "boss" ? 14 : PLAN_NODES.includes(n.id.split(".")[1]) ? 10 : 12);
    expect(new Set(node("caro-boss-arena").bossPersonas)).toEqual(new Set(["club-starter", "queen-rusher", "pawn-grabber", "scholastic", "tournament-challenger"]));
  });
});

for (const n of plugin.nodes) {
  const short = n.id.split(".")[1];
  describe(n.id, () => {
    const positions = [
      n.startingFen,
      ...n.engineCheckedLines.flatMap((l) => {
        const g = new Chess(n.startingFen);
        return sanList(l).map((s) => {
          g.move(s);
          return g.fen();
        });
      }),
    ].filter((fen) => fen.split(" ")[1] === "b");

    it("review drills end with Black to move, and the plan answer is on plan and engine-checked", () => {
      const answers = DRILL_ANSWERS[short];
      expect(Object.keys(answers).sort()).toEqual([...(n.reviewDrills ?? [])].sort());
      expect(n.reviewDrills!.length).toBeGreaterThanOrEqual(5);
      expect(n.reviewDrills!.length).toBeLessThanOrEqual(8);
      for (const [drill, answer] of Object.entries(answers)) {
        const [b, a] = play(drill, answer, n.startingFen);
        expect(b.turn(), drill).toBe("b");
        expect(n.isThemeMove!(b, a, answer), `${drill} → ${answer}`).toBe(true);
        expect(n.detectHabitTrap?.(b, a, answer) ?? null, `${drill} → ${answer}`).toBeNull();
        const line = `${drill} ${answer}`;
        expect(n.engineCheckedLines.some((l) => sanList(l).join(" ").startsWith(sanList(line).join(" "))), `${line} is engine-checked`).toBe(true);
      }
    });

    it("every praise line it can say is listed in extraLines (so it gets recorded)", () => {
      const listed = new Set((n.extraLines ?? []).map((l) => l.voiceId));
      for (const fen of positions) {
        for (const san of new Chess(fen).moves()) {
          const a = new Chess(fen);
          a.move(san);
          const line = n.praise?.(new Chess(fen), a, san);
          if (line) expect(listed.has(line.voiceId), `${line.voiceId} after ${san}`).toBe(true);
          const trap = n.detectHabitTrap?.(new Chess(fen), a, san);
          if (trap) expect(listed.has(trap.voiceId), trap.voiceId).toBe(true);
        }
      }
    });

    it("hints are legal Black moves", () => {
      for (const fen of positions) {
        const legal = new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to);
        for (const s of n.guidedHintShapes?.(new Chess(fen)) ?? []) expect(legal, fen).toContain(s.orig + s.dest);
      }
    });

    it("the blueprint's player moves are all on plan", () => {
      const g = new Chess(n.startingFen);
      for (const s of n.blueprintSteps) {
        const b = new Chess(g.fen());
        g.move(s.moveSan);
        if (b.turn() === "b") expect(n.isThemeMove!(b, new Chess(g.fen()), s.moveSan), s.moveSan).toBe(true);
      }
    });
  });
}

describe("caro-kann habits", () => {
  it("…e6 before the bishop is out: 'undo' in the Advance, a 'nudge' against a London setup", () => {
    const adv = node("advance-escape").detectHabitTrap!(...play("e4 c6 d4 d5 e5", "e6"), "e6");
    expect(adv?.trapId).toBe("caro.e6-before-bishop");
    expect(adv?.severity).toBe("undo");
    const lon = node("same-shield-vs-d4").detectHabitTrap!(...play("d4 d5 Bf4", "e6"), "e6");
    expect(lon?.severity).toBe("nudge");
  });

  it("…e6 is fine once the bishop is out, against an early side pawn, or with a take-back due", () => {
    const n = node("same-shield-vs-d4");
    expect(n.detectHabitTrap!(...play("d4 d5 Bf4 Bf5 e3", "e6"), "e6")).toBeNull();
    expect(n.detectHabitTrap!(...play("d4 d5 c4 c6 Nf3 Nf6 e3", "e6"), "e6")).toBeNull();
    expect(node("helper-pawn").detectHabitTrap!(...play("e4 c6 Nc3 d5 exd5", "e6"), "e6")).toBeNull();
  });

  it("never sends the bishop where it hangs (exchange with their bishop on the long diagonal)", () => {
    const [b] = play("e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4", "a6");
    const hint = node("exchange-activate").guidedHintShapes!(b);
    expect(hint[0]).toMatchObject({ orig: "c8", dest: "g4" });
  });

  it("taking back with the queen instead of the helper pawn is an 'undo'", () => {
    const t = node("helper-pawn").detectHabitTrap!(...play("e4 c6 d4 d5 exd5", "Qxd5"), "Qxd5");
    expect(t?.trapId).toBe("caro.queen-takes-back");
    expect(t?.severity).toBe("undo");
  });
});

describe("caro-kann ideas", () => {
  it("recaptures and saving a chased piece count as plan moves", () => {
    expect(node("exchange-activate").isThemeMove!(...play("e4 c6 d4 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+", "Qxd7"), "Qxd7")).toBe(true);
    expect(node("advance-escape").isThemeMove!(...play("e4 c6 d4 d5 e5 Bf5 g4", "Bd7"), "Bd7")).toBe(true);
  });

  it("names the idea: helper pawn, take back, bishop first, kick, guard, little house", () => {
    const say = (name: string, moves: string, san: string) => node(name).praise!(...play(moves, san), san)?.voiceId;
    expect(say("helper-pawn", "e4", "c6")).toBe("caro-kann.praise.helper-pawn");
    expect(say("helper-pawn", "e4 c6 d4 d5 exd5", "cxd5")).toBe("caro-kann.praise.take-back-helper");
    expect(say("advance-escape", "e4 c6 d4 d5 e5", "Bf5")).toBe("caro-kann.praise.bishop-first");
    expect(say("advance-escape", "e4 c6 d4 d5 e5 Bf5 Nf3", "e6")).toBe("caro-kann.praise.close-door");
    expect(say("kick-the-queen", "e4 c6 Qh5", "Nf6")).toBe("caro-kann.praise.kick-queen");
    expect(say("kick-the-queen", "e4 c6 Bc4 d5 Bb3 dxe4 Qh5", "e6")).toBe("caro-kann.praise.guard-king-pawn");
    expect(say("caro-boss-arena", "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4", "h6")).toBe("caro-kann.praise.little-house");
    expect(say("exchange-activate", "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3", "Qd7")).toBe("caro-kann.praise.guard-pawn");
  });

  it("routine moves get no voice line", () => {
    const n = node("helper-pawn");
    expect(n.praise!(...play("e4 c6 d4 d5 exd5 cxd5 Nf3", "a6"), "a6")).toBeNull();
  });

  it("Star 2 needs the plan: …e6 before the bishop fails the Advance goal", () => {
    const sans = sanList("e4 c6 d4 d5 e5 e6 Nf3 Bd7 Be2 Ne7 O-O Ng6 Nbd2 Be7 Nb3 O-O");
    const g = new Chess();
    for (const s of sans) g.move(s);
    const r = node("advance-escape").evaluateStructure(g, sans);
    expect(r.achieved).toBe(false);
    expect(r.progressRatio).toBeGreaterThan(0.5);
  });
});

describe("caro-kann 2.7: the shield against any other start", () => {
  const n = node("shield-vs-anything");
  const tree = JSON.parse(readFileSync("public/data/explorer/reti.json", "utf8")) as ExplorerTree;
  const hint = (moves: string) => {
    const [s] = n.guidedHintShapes!(new Chess(after(moves)));
    return s ? new Chess(after(moves)).move({ from: s.orig, to: s.dest! }).san : null;
  };

  it("each review drill's hint arrow shows its plan answer", () => {
    for (const [drill, answer] of Object.entries(DRILL_ANSWERS["shield-vs-anything"])) expect(hint(drill), drill).toBe(answer);
  });

  it("the hints follow the blueprint: center pawn, bishop, door, helper pawn, knights, bishop, castle", () => {
    const g = new Chess();
    for (const s of n.blueprintSteps) {
      if (g.turn() === "b") expect(hint(g.history().join(" ")), g.history().join(" ")).toBe(s.moveSan);
      g.move(s.moveSan);
    }
  });

  it("the bot never opens 1.e4 or 1.d4, and spreads over the other real starts", async () => {
    let seed = 7;
    const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const seen = new Map<string, number>();
    for (const persona of n.bossPersonas) {
      for (let i = 0; i < 300; i++) {
        const c = await chooseBotMove({ fen: START_FEN, persona, explorer: tree, node: n, rng, tempScale: 1.4 });
        seen.set(c!.san, (seen.get(c!.san) ?? 0) + 1);
      }
    }
    expect(seen.has("e4") || seen.has("d4")).toBe(false);
    for (const san of ["Nf3", "e3", "c4", "g3", "b3", "Nc3", "f4"]) expect(seen.get(san) ?? 0, san).toBeGreaterThan(15);
  });

  it("against 1.c4 the door closes first (the bishop must guard the b-pawn), and there is no habit nudge", () => {
    const [b, a] = play("c4", "e6");
    expect(n.detectHabitTrap!(b, a, "e6")).toBeNull();
    expect(n.praise!(b, a, "e6")?.voiceId).toBe("caro-kann.anything.praise.door-first");
    expect(hint("c4 e6 Nf3 d5 d4")).toBe("Nf6");
  });

  it("a chased bishop on g4 swaps itself for their knight (praised), or hops away from a knight", () => {
    const [b, a] = play("Nf3 d5 g3 Bg4 Bg2 e6 h3", "Bxf3");
    expect(n.praise!(b, a, "Bxf3")?.voiceId).toBe("caro-kann.anything.praise.swap-knight");
    expect(hint("Nf3 d5 g3 Bg4 Ne5")).toBe("Bf5");
  });

  it("bishop out early only against a knight on f3 (to g4 when it backs a pawn on g3 or d3); else the knight first", () => {
    expect(hint("Nf3 d5 d4")).toBe("Bf5");
    expect(hint("Nf3 d5 Nc3")).toBe("Bf5");
    expect(hint("Nf3 d5 d3")).toBe("Bg4");
    expect(hint("g3 d5 Nc3")).toBe("Nf6");
    expect(hint("e3 d5 Nf3")).toBe("Nf6");
    expect(hint("e3 d5 d4 Nf6 Nf3")).toBe("Bf5");
  });

  it("their queen hits the b-pawn: guard it with …Qb6; never an arrow into a checking fork", () => {
    expect(hint("e3 d5 d4 Bf5 c4 c6 Qb3")).toBe("Qb6");
    // After c3, …e6 would drop the g4 bishop to Qa4+.
    expect(hint("Nf3 d5 g3 Bg4 c3")).not.toBe("e6");
  });

  it("praise: the helper pawn that finishes the pyramid", () => {
    const [b, a] = play("Nf3 d5 g3 Bg4 Bg2 e6 O-O", "c6");
    expect(n.praise!(b, a, "c6")?.voiceId).toBe("caro-kann.d4.bp.c6");
  });

  it("other nodes keep their own hints (shieldHints is unchanged)", () => {
    const [b] = play("d4 d5 Bf4 Bf5 e3 e6 c4 c6 Nc3 Nf6 Qb3", "a6");
    expect(node("same-shield-vs-d4").guidedHintShapes!(b)[0]).toMatchObject({ orig: "d8", dest: "c8" });
  });
});

describe("caro-kann 2.8–2.9: what now? plans after the shield", () => {
  const poke = node("poke-the-chain");
  const road = node("the-open-road");
  const plans = [poke, road];
  const epd = (fen: string) => fen.split(" ").slice(0, 4).join(" ");
  const hint = (n: OpeningNode, moves: string) => {
    const g = new Chess(after(moves, n.startingFen));
    return hintSan(g, n.guidedHintShapes!(new Chess(g.fen())));
  };
  const plan = (n: OpeningNode, moves: string, san: string) => n.isThemeMove!(...play(moves, san, n.startingFen), san);
  const praise = (n: OpeningNode, moves: string, san: string) => n.praise!(...play(moves, san, n.startingFen), san);
  /** Every position the node's engine-checked lines pass through. */
  const checked = (n: OpeningNode) => {
    const seen = new Set([epd(n.startingFen)]);
    for (const line of n.engineCheckedLines) {
      const g = new Chess(n.startingFen);
      for (const s of sanList(line)) {
        g.move(s);
        seen.add(epd(g.fen()));
      }
    }
    return seen;
  };

  it("come last, start where an earlier lesson ends up, with White to move, and have no habit nudges", () => {
    expect(plugin.nodes.slice(-2)).toEqual(plans);
    for (const n of plans) {
      expect(new Chess(n.startingFen).turn()).toBe("w");
      expect(n.detectHabitTrap).toBeUndefined();
      expect(n.stageMoves).toEqual({ guided: 6, recall: 6 });
    }
    // 2.8 starts inside a line lesson 2.2 teaches; 2.9 where lesson 2.3's blueprint ends.
    const start = "e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6";
    expect(epd(poke.startingFen)).toBe(epd(after(start)));
    expect(node("advance-escape").engineCheckedLines.some((l) => l.startsWith(`${start} `))).toBe(true);
    expect(epd(road.startingFen)).toBe(epd(after(node("exchange-activate").blueprintSteps.map((s) => s.moveSan).join(" "))));
  });

  it("the hint arrows follow each blueprint from start to finish", () => {
    for (const n of plans) {
      const g = new Chess(n.startingFen);
      for (const step of n.blueprintSteps) {
        if (g.turn() === "b") expect(hintSan(g, n.guidedHintShapes!(new Chess(g.fen()))), `${n.id} before ${step.moveSan}`).toBe(step.moveSan);
        g.move(step.moveSan);
      }
    }
  });

  it("each review drill's hint arrow shows its plan answer", () => {
    for (const n of plans) for (const [drill, answer] of Object.entries(DRILL_ANSWERS[n.id.split(".")[1]])) expect(hint(n, drill), `${n.id}: ${drill}`).toBe(answer);
  });

  it("the bot is steered hard along each blueprint for the whole guided stage", () => {
    for (const n of plans) {
      const g = new Chess(n.startingFen);
      for (const step of n.blueprintSteps.slice(0, 2 * n.stageMoves.guided)) {
        if (g.turn() === "w") expect(branchBonuses(n, g.fen())[step.moveSan], `${n.id} before ${step.moveSan}`).toBeGreaterThanOrEqual(300);
        g.move(step.moveSan);
      }
    }
  });

  it("every reply the bot is steered to leads to a position the engine-checked lines pass through, and the hint there is the checked move", () => {
    for (const n of plans) {
      const seen = checked(n);
      expect(n.opponentBranchBiases!.length).toBeGreaterThan(10);
      for (const bias of n.opponentBranchBiases!) {
        const fen = after(bias.at, n.startingFen);
        expect(new Chess(fen).turn(), `${n.id} at "${bias.at}"`).toBe("w");
        expect(seen.has(epd(fen)), `${n.id} at "${bias.at}"`).toBe(true);
        for (const san of Object.keys(bias.bonusesCp)) {
          const g = new Chess(fen);
          g.move(san);
          expect(seen.has(epd(g.fen())), `${n.id}: ${bias.at} ${san}`).toBe(true);
          const answer = hintSan(g, n.guidedHintShapes!(new Chess(g.fen())));
          expect(answer, `${n.id}: ${bias.at} ${san}`).not.toBeNull();
          g.move(answer!);
          expect(seen.has(epd(g.fen())), `${n.id}: ${bias.at} ${san} ${answer}`).toBe(true);
        }
      }
    }
  });

  it("2.8: in the real-games part the bot holds the chain up (Nf3, then c3) at every level", async () => {
    const tree = JSON.parse(readFileSync("public/data/explorer/caro-kann.json", "utf8")) as ExplorerTree;
    let seed = 11;
    const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const tempScale of [0.75, 1, 1.4]) {
      for (const [at, want] of [
        ["", "Nf3"],
        ["Nf3 c5", "c3"],
      ]) {
        const fen = after(at, poke.startingFen);
        let hits = 0;
        for (let i = 0; i < 200; i++) if ((await chooseBotMove({ fen, persona: "club-starter", explorer: tree, node: poke, rng, tempScale, hangScale: 0 }))!.san === want) hits++;
        expect(hits, `${want} at temperature ${tempScale}`).toBeGreaterThanOrEqual(190);
      }
    }
  });

  it("2.8: poke, swap, knight out, knight around, and the right way to take back", () => {
    expect(praise(poke, "Nf3", "c5")).toEqual(LINES.pokeChain);
    // A sound building move, but not this lesson's plan.
    expect(plan(poke, "Nf3", "Nd7")).toBe(false);
    // The swap is the arrow; the knight first is the player's choice (it is the engine's first choice too).
    expect(hint(poke, "Nf3 c5 c3")).toBe("cxd4");
    expect(praise(poke, "Nf3 c5 c3", "cxd4")).toEqual(PLAN_LINES.swapBottom);
    expect(praise(poke, "Nf3 c5 c3", "Nc6")).toEqual(PLAN_LINES.knightPushes);
    expect(hint(poke, "Nf3 c5 c3 Nc6 O-O")).toBe("cxd4");
    // The second knight walks around only once the road is open.
    expect(plan(poke, "Nf3 c5 c3 Nc6 O-O", "Nge7")).toBe(false);
    expect(praise(poke, "Nf3 c5 c3 cxd4 cxd4", "Ne7")).toEqual(PLAN_LINES.knightAround);
    expect(plan(poke, "Nf3 c5 c3 cxd4 cxd4", "h6")).toBe(false);
    expect(praise(poke, "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3", "Nf5")).toEqual(PLAN_LINES.secondKnight);
    // They take instead: the bishop takes back, and nothing else is the plan.
    expect(praise(poke, "Nf3 c5 dxc5", "Bxc5")).toEqual(PLAN_LINES.bishopTakesBack);
    expect(plan(poke, "Nf3 c5 dxc5", "Nc6")).toBe(false);
    // Castling and the rook's road finish it, each with a chime or its own line.
    expect(praise(poke, "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3 Nf5 Be3 Be7 Rac1", "O-O")).toBeNull();
    expect(praise(poke, "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3 Nf5 Be3 Be7 Rac1 O-O Rfd1", "Rc8")).toEqual(PLAN_LINES.rookRoad);
  });

  it("2.8: checks, a chased knight, an eyed side pawn and free things come before the plan", () => {
    // A check: the queen blocks and guards the side pawn; a new piece that blocks is praised.
    expect(hint(poke, "Nf3 c5 Qb5+")).toBe("Qd7");
    expect(praise(poke, "Nf3 c5 Qb5+", "Nd7")).toEqual(LINES.blockCheck);
    // The knight on f5 chased by a pawn: it offers a swap on the edge, or takes the bishop next to it.
    expect(praise(poke, "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3 Nf5 g4", "Nh4")).toEqual(PLAN_LINES.knightSwap);
    expect(hint(poke, "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Be3 Nf5 g4")).toBe("Nxe3");
    // Never onto a pawn there (the queen that takes back gets trapped): it steps back instead.
    expect(hint(poke, "Nf3 c5 c3 cxd4 cxd4 Nc6 Nc3 Nge7 h4 Nf5 g4")).toBe("Nfe7");
    // Their queen eyes the side pawn.
    expect(praise(poke, "Nf3 c5 c3 cxd4 cxd4 Nc6 Qb5", "Qd7")).toEqual(LINES.guardPawn);
    // A free pawn: the arrow takes it, and with no plan step every sound move counts.
    expect(hint(poke, "Nf3 c5 O-O cxd4 Nxd4 Nc6 Nc3")).toBe("Nxe5");
    expect(plan(poke, "Nf3 c5 O-O cxd4 Nxd4 Nc6 Nc3", "Nge7")).toBe(true);
    // The queen in danger and a pawn too: the arrow moves the queen (guarding the pawn is no help).
    expect(hint(poke, "Bg5 Qxg5 g3 c5 Nd2 cxd4 Ndf3")).toMatch(/^Q/);
    // Their bishop pokes the queen: a new piece steps between.
    expect(hint(poke, "Nf3 c5 Bg5")).toBe("Be7");
    // A free pawn is not worth leaving the side pawn to their queen (the rook behind it is boxed in).
    expect(hint(poke, "Nf3 c5 Nh4 Qxh4 Qb3")).toBe("b6");
    // In check, a block that drops the rook's guard is worse than stepping the king aside.
    expect(hint(poke, "Nf3 c5 Nh4 Qxh4 Qb5+ Nd7 Qxb7 Nb6 Qc6+")).toBe("Kd8");
  });

  it("2.9: walk the bishop around, swap their best bishop, take back toward the middle", () => {
    expect(praise(road, "Re1", "Bh5")).toEqual(PLAN_LINES.walkAround);
    expect(praise(road, "h3", "Bh5")).toEqual(LINES.bishopEscape);
    // The straight offer is sound here, but it drops a pawn once their queen backs the bishop: not the plan.
    expect(plan(road, "Re1", "Bf5")).toBe(false);
    expect(praise(road, "Re1 Bh5 h3", "Bg6")).toEqual(PLAN_LINES.offerSwap);
    expect(hint(road, "h3 Bh5 g4")).toBe("Bg6");
    expect(praise(road, "Re1 Bh5 h3 Bg6 Bxg6", "hxg6")).toEqual(PLAN_LINES.towardMiddle);
    expect(plan(road, "Re1 Bh5 h3 Bg6 Bxg6", "fxg6")).toBe(false);
    // They don't take: we do, wherever their bishop has stepped to on that road.
    expect(praise(road, "Re1 Bh5 Nf1 Bg6 Ng3", "Bxd3")).toEqual(PLAN_LINES.bestBishopGone);
    expect(praise(road, "Re1 Bh5 Bc2 Bg6 Nf1", "Bxc2")).toEqual(PLAN_LINES.bestBishopGone);
  });

  it("2.9: either rook takes the open road, steps up, and the other follows", () => {
    const traded = "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Rc1";
    expect(hint(road, traded)).toBe("Rac8");
    expect(praise(road, traded, "Rac8")).toEqual(PLAN_LINES.rookRoad);
    expect(praise(road, traded, "Rfc8")).toEqual(PLAN_LINES.rookRoad);
    expect(praise(road, `${traded} Rac8 a3`, "Rc7")).toEqual(PLAN_LINES.makeRoom);
    expect(praise(road, `${traded} Rac8 a3 Rc7 Qe2`, "Rfc8")).toEqual(PLAN_LINES.twoRooks);
    expect(praise(road, `${traded} Rfc8 a3 Rc7 Qe2`, "Rac8")).toEqual(PLAN_LINES.twoRooks);
    // The rook first and the bishop walk second is the player's choice.
    expect(plan(road, "Re1", "Rac8")).toBe(true);
    // Plan done: no arrow, and every sound move counts.
    expect(hint(road, `${traded} Rac8 a3 Rc7 Qe2 Rfc8 Nb3`)).toBeNull();
    expect(plan(road, `${traded} Rac8 a3 Rc7 Qe2 Rfc8 Nb3`, "a6")).toBe(true);
  });

  it("2.9: an eyed side pawn gets a rook; their knight in the middle is never taken by a plan step; a free queen is", () => {
    expect(praise(road, "Qb3", "Rab8")).toEqual(LINES.guardPawn);
    expect(praise(road, "Re1 Bh5 h3 Bg6 Bxg6 hxg6 a3 Rac8 Qb3", "Rc7")).toEqual(LINES.guardPawn);
    // With their rook behind it, taking the knight loses a piece to the pawn fork.
    expect(hint(road, "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Ne5")).toBe("Rac8");
    expect(plan(road, "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Ne5", "Nxe5")).toBe(false);
    // The same with a rook there: the pawn that takes back forks queen and knight, so it is not free.
    expect(hint(road, "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Re5")).not.toBe("Nxe5");
    // Their knight steps out of the pin: the bishop takes the queen.
    expect(hint(road, "Ne5")).toBe("Bxd1");
  });

  it("Star 2 needs the plan's own moves, with nothing lost", () => {
    const goal = (n: OpeningNode, moves: string) => n.evaluateStructure(new Chess(after(moves, n.startingFen)), sanList(moves));
    expect(goal(poke, "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3 Nf5 Be3 Be7 Rac1 O-O").achieved).toBe(true);
    // Pieces out and castled, but the chain was never poked.
    const quiet = goal(poke, "Nf3 Ne7 O-O Nd7 Nc3 Ng6 Be3 Be7 a3 O-O");
    expect(quiet.achieved).toBe(false);
    expect(quiet.progressRatio).toBeGreaterThan(0);
    expect(goal(road, "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Rc1 Rac8").achieved).toBe(true);
    // A rook on the road, but their best bishop still aims at the king.
    expect(goal(road, "Re1 Rac8 h3 Bh5 a3 Rc7").achieved).toBe(false);
    // The swap and the rook, but a pawn dropped on the way.
    expect(goal(road, "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Qb3 Rac8 Qxb7").achieved).toBe(false);
  });

  it("every new line is short, in words, and has its own id", () => {
    const lines = [...new Map(plans.flatMap((n) => [...n.blueprintSteps.flatMap((s) => (s.voice ? [s.voice] : [])), n.blueprintOutro!, n.guidedPrompt, n.recallPrompt, ...(n.extraLines ?? [])]).map((l) => [l.voiceId, l])).values()];
    for (const l of lines) {
      expect(l.voiceId.startsWith("caro-kann.")).toBe(true);
      expect(l.voiceText.trim().split(/\s+/).length, l.voiceText).toBeLessThanOrEqual(14);
    }
    expect(new Set(lines.map((l) => l.voiceText)).size).toBe(lines.length);
  });
});
