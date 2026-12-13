// Caro-Kann Shield: the teaching layer does what the lessons say. The engine
// side (every kid move in engineCheckedLines is sound) is `npm run validate`.

import { existsSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import plugin from "../index.ts";
import { after, sanList } from "../../../../chess/position.ts";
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
};

describe("caro-kann plugin", () => {
  it("has the six SPEC §7.2 nodes in order", () => {
    expect(plugin.nodes.map((n) => n.id.split(".")[1])).toEqual(["helper-pawn", "advance-escape", "exchange-activate", "kick-the-queen", "same-shield-vs-d4", "caro-boss-arena"]);
    expect(plugin.nodes.map((n) => n.order)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("is a Black world: every node starts with a White lead-in", () => {
    for (const n of plugin.nodes) expect(n.leadInOpponentMoveSan).toBe(n.id.endsWith("vs-d4") ? "d4" : "e4");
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

    it("the blueprint's kid moves are all on plan", () => {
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
