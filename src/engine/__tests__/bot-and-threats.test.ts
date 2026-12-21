import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { afterAll, describe, expect, it } from "vitest";
import { PERSONAS, chooseBotMove, sampleIndex } from "../BotAdapter.ts";
import { newDangers, piecesInDanger } from "../threats.ts";
import { ALL_THREAT_LINES, translateThreat } from "../ThreatTranslator.ts";
import type { ExplorerTree } from "../explorer.ts";
import type { EngineLike } from "../uci.ts";
import { after, sanToUci } from "../../chess/position.ts";
import { wordCount, MAX_WORDS } from "../../plugins/validate.ts";
import { createNodeEngine } from "../../../scripts/lib/nodeEngine.ts";
import london from "../../plugins/openings/london-system/index.ts";

const tree = JSON.parse(readFileSync("public/data/explorer/london-system.json", "utf8")) as ExplorerTree;

/** Deterministic rng (mulberry32). */
function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("sampleIndex", () => {
  it("picks by weight", () => {
    expect(sampleIndex([1, 0, 0], 0.99)).toBe(0);
    expect(sampleIndex([0, 0, 1], 0.01)).toBe(2);
    expect(sampleIndex([1, 1], 0.75)).toBe(1);
  });
});

describe("chooseBotMove", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.dispose());

  it("answers 1.d4 from real sub-1200 games, steered to the node's branches", async () => {
    const rng = seeded(7);
    const fen = after("d4");
    const counts: Record<string, number> = {};
    for (let i = 0; i < 200; i++) {
      const c = await chooseBotMove({ fen, persona: "club-starter", explorer: tree, node: london.nodes[0], rng });
      expect(c?.source).toBe("explorer");
      counts[c!.san] = (counts[c!.san] ?? 0) + 1;
    }
    const onBranch = (counts.d5 ?? 0) + (counts.Nf6 ?? 0) + (counts.e6 ?? 0);
    expect(onBranch).toBeGreaterThan(150);
  });

  it("falls back to shallow engine play out of book, always legal", async () => {
    const fen = after("d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 O-O O-O c5 c3 Nc6 Nbd2 b6 Ne5 Bb7");
    for (const persona of Object.keys(PERSONAS) as (keyof typeof PERSONAS)[]) {
      const c = await chooseBotMove({ fen, persona, engine, explorer: tree, rng: seeded(1) });
      expect(c).not.toBeNull();
      expect(() => new Chess(fen).move(c!.san)).not.toThrow();
    }
  });

  it("a level's depth bonus deepens the search; its hang scale can stop the bot hanging pieces", async () => {
    const fen = after("d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 O-O O-O c5 c3 Nc6 Nbd2 b6 Ne5 Bb7");
    const depths: number[] = [];
    const spy: EngineLike = {
      analyze: (f, o) => (depths.push(o?.depth ?? 0), engine.analyze(f, o)),
      abortAnalysis: () => engine.abortAnalysis(),
      warmUp: () => engine.warmUp(),
      dispose: () => {},
    };
    await chooseBotMove({ fen, persona: "tournament-challenger", engine: spy, rng: seeded(1) });
    await chooseBotMove({ fen, persona: "tournament-challenger", engine: spy, rng: seeded(1), depthBonus: 2 });
    expect(depths).toEqual([PERSONAS["tournament-challenger"].depth, PERSONAS["tournament-challenger"].depth + 2]);
    // "scholastic" hangs pieces often; with the scale at 0 it never takes that path.
    for (let i = 0; i < 40; i++) {
      const c = await chooseBotMove({ fen, persona: "scholastic", engine, rng: seeded(i), hangScale: 0 });
      expect(c?.source).toBe("engine");
    }
  });

  it("returns null when the game is over", async () => {
    const mated = after("f3 e5 g4 Qh4#");
    expect(await chooseBotMove({ fen: mated, persona: "club-starter", engine })).toBeNull();
  });
});

describe("threats", () => {
  it("spots an undefended piece and only new dangers", () => {
    const before = after("e4 e5");
    const fenAfter = after("e4 e5 Nf3");
    expect(piecesInDanger(fenAfter, "b").map((d) => d.square)).toEqual(["e5"]);
    expect(newDangers(before, fenAfter, "b").map((d) => d.square)).toEqual(["e5"]);
  });

  it("counts a piece attacked by something cheaper even if defended", () => {
    // ...a6 then b4-b5 style: a pawn attacking a defended knight.
    const fen = after("e4 Nc6 d4 e6 d5");
    expect(piecesInDanger(fen, "b").map((d) => d.square)).toContain("c6");
  });

  it("explains a knight fork", () => {
    // White knight on c7 forks king and rook after ...? Use a known fork: Nxc7+ hits king e8 and rook a8.
    const fen = after("e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7");
    // Black to move; best reply takes on g2 with the queen.
    const t = translateThreat(fen, sanToUci(fen, "Qxg2")!, 200);
    expect(t.line.voiceText).toBe("Careful! Their queen can take your pawn.");
    const forkFen = after("e4 d5 exd5 Nf6 Nc3 Nxd5 Bc4 Nb4 Qf3");
    const f = translateThreat(forkFen, sanToUci(forkFen, "Nxc2+")!, 300);
    expect(f.line.voiceText).toBe("Careful! Their knight can take your pawn.");
    const pureFork = after("e4 e5 Nf3 Nc6 Bc4 Nd4 d3 Nf6 O-O");
    const pf = translateThreat(pureFork, sanToUci(pureFork, "Ne2+")!, 300);
    expect(pf.line.voiceId).toBe("threat.fork.knight");
  });

  it("keeps every threat line short", () => {
    for (const l of ALL_THREAT_LINES) expect(wordCount(l.voiceText)).toBeLessThanOrEqual(MAX_WORDS);
  });
});

describe("bots that leave pieces hanging (round 2)", () => {
  const pos = after("d4 Nf6 Bf4 Ne4 e3");
  const move = (san: string) => new Chess(pos).moves({ verbose: true }).find((m) => m.san === san)!;

  it("hangValue spots a move that leaves a knight en prise", async () => {
    const { hangValue } = await import("../BotAdapter.ts");
    expect(hangValue(new Chess(pos), move("Ng5"))).toBe(3);
    expect(hangValue(new Chess(pos), move("e6"))).toBe(0);
  });

  it("the scholastic bot hangs a piece when its dice say so; the challenger never does", async () => {
    const hang = await chooseBotMove({ fen: pos, persona: "scholastic", rng: () => 0 });
    expect(hang?.source).toBe("random");
    expect(PERSONAS.scholastic.hangRate).toBeGreaterThan(PERSONAS["club-starter"].hangRate);
    expect(PERSONAS["tournament-challenger"].hangRate).toBe(0);
  });
});
