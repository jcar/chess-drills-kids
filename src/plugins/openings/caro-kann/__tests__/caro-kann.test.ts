// Caro-Kann Shield: the teaching layer does what the lessons say. The engine
// side (every player move in engineCheckedLines is sound) is `npm run validate`.

import { existsSync, readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import plugin from "../index.ts";
import { START_FEN, after, sanList } from "../../../../chess/position.ts";
import { chooseBotMove } from "../../../../engine/BotAdapter.ts";
import type { ExplorerTree } from "../../../../engine/explorer.ts";
import type { OpeningNode } from "../../../types.ts";

const node = (name: string): OpeningNode => {
  const n = plugin.nodes.find((x) => x.id === `caro-kann.${name}`);
  if (!n) throw new Error(`no node ${name}`);
  return n;
};

/** [before, after] for `san` played after `moves`. */
const play = (moves: string, san: string): [Chess, Chess] => {
  const fen = after(moves);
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
  it("has the SPEC §7.2 nodes in order, 2.7 after the boss", () => {
    expect(plugin.nodes.map((n) => n.id.split(".")[1])).toEqual(["helper-pawn", "advance-escape", "exchange-activate", "kick-the-queen", "same-shield-vs-d4", "caro-boss-arena", "shield-vs-anything"]);
    expect(plugin.nodes.map((n) => n.order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("is a Black world: every node starts with a White lead-in, except 2.7 where the bot picks White's first move", () => {
    for (const n of plugin.nodes) expect(n.leadInOpponentMoveSan).toBe(n.id.endsWith("vs-d4") ? "d4" : n.id.endsWith("vs-anything") ? undefined : "e4");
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

  it("boss games: 12 moves, 14 in the arena, which meets every persona", () => {
    for (const n of plugin.nodes) expect(n.bossMoves).toBe(n.kind === "boss" ? 14 : 12);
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
        const [b, a] = play(drill, answer);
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
