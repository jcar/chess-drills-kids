import { afterAll, describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { coachAnalysis } from "../../engine/CoachEvaluator.ts";
import type { Analysis } from "../../engine/uci.ts";
import { after, sanToUci, uciToSan } from "../../chess/position.ts";
import { PROGRESS } from "../../lines/progress.ts";
import london from "../../plugins/openings/london-system/index.ts";
import { createNodeEngine } from "../../../scripts/lib/nodeEngine.ts";
import { clueLine, clueShapes, moveClue, threatClue, wrongStep } from "../clues.ts";
import { pickMove } from "../advice.ts";

const node = london.nodes[0];
const isTheme = node.isThemeMove!;
const fake = (fen: string, lines: [string, number][]): Analysis => ({
  lines: lines.map(([san, cp]) => ({ uci: sanToUci(fen, san)!, pv: [sanToUci(fen, san)!], cp, mate: null })),
  bestMove: sanToUci(fen, lines[0][0]),
  depth: 10,
  aborted: false,
});

describe("clue ladder (pure)", () => {
  it("step 1 glows the piece, step 2 adds the move", () => {
    const c = moveClue("c1f4");
    expect(clueShapes(c, 0)).toEqual([]);
    expect(clueShapes(c, 1)).toEqual([{ orig: "c1", brush: "gold" }]);
    expect(clueShapes(c, 2)).toEqual([
      { orig: "c1", brush: "gold" },
      { orig: "c1", dest: "f4", brush: "emerald" },
    ]);
  });
  it("Threat Check: the piece in danger glows, then its attackers' arrows", () => {
    const c = threatClue([{ square: "f4", piece: "b", attackers: ["h5", "e5"] }])!;
    expect(clueShapes(c, 1)).toEqual([{ orig: "f4", brush: "gold" }]);
    expect(clueShapes(c, 2)).toContainEqual({ orig: "h5", dest: "f4", brush: "crimson" });
    expect(clueShapes(c, 2)).toContainEqual({ orig: "e5", dest: "f4", brush: "crimson" });
    expect(threatClue([])).toBeNull();
  });
  it("wrong tries: `after` of them → step 1, one more → step 2", () => {
    expect([0, 1, 2, 3, 4].map((n) => wrongStep(n, 2))).toEqual([0, 0, 1, 2, 2]);
    expect([2, 3, 4].map((n) => wrongStep(n, 3))).toEqual([0, 1, 2]);
  });
  it("the coach's lines rotate and are short", () => {
    const a = clueLine(1);
    const b = clueLine(1);
    expect(a).not.toEqual(b);
    expect(PROGRESS.clue1).toContainEqual(a);
    expect(PROGRESS.clue2).toContainEqual(clueLine(2));
  });
  it("prefers a sound plan move over a slightly better off-plan one", () => {
    const fen = after("d4 d5");
    expect(pickMove(fen, fake(fen, [["c4", 40], ["Bf4", 20], ["Nc3", 10]]), node)).toBe("c1f4");
  });
  it("falls back to the engine's best when no plan move is sound", () => {
    const fen = after("d4 d5");
    expect(pickMove(fen, fake(fen, [["c4", 120], ["Bf4", 20]]), node)).toBe("c2c4");
    expect(pickMove(fen, fake(fen, [["c4", 40], ["Bf4", 20]]))).toBe("c2c4");
    expect(pickMove(fen, { lines: [], bestMove: null, depth: 0, aborted: true }, node)).toBeNull();
  });
});

describe("clue targets with real Stockfish", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.dispose());
  const opts = { depth: 10, movetime: 20_000 };
  const target = async (moves: string, withPlan: boolean) => {
    const fen = after(moves);
    const uci = pickMove(fen, await coachAnalysis(engine, fen, opts), withPlan ? node : undefined);
    return { fen, uci: uci!, san: uciToSan(fen, uci!)! };
  };

  it("points at a plan move in the London", async () => {
    const { fen, san } = await target("d4 d5", true);
    const g = new Chess(fen);
    g.move(san);
    expect(isTheme(new Chess(fen), g, san), san).toBe(true);
  });
  it("a free piece beats the plan", async () => {
    expect((await target("d4 Nf6 Bf4 Ne4 e3 Ng5", true)).san).toBe("Bxg5");
  });
  it("mate in one is always the clue", async () => {
    expect((await target("e4 e5 Bc4 Nc6 Qh5 Nf6", true)).san).toBe("Qxf7#");
  });
});
