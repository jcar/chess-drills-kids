import { afterAll, describe, expect, it } from "vitest";
import { classify, gradeMove, type ClassifyInput } from "../CoachEvaluator.ts";
import { createNodeEngine } from "../../../scripts/lib/nodeEngine.ts";
import { after, sanToUci } from "../../chess/position.ts";
import { CORE } from "../../lines/core.ts";
import london from "../../plugins/openings/london-system/index.ts";

const base: ClassifyInput = { cpLoss: 0, bestCp: 30, playedCp: 30, isCapture: false, opponentDropCp: 0, habit: null, isTheme: true, stage: "guided" };
const nudge = { trapId: "t", severity: "nudge" as const, voiceId: "x.t", voiceText: "t", shapes: [] };

describe("classify (decision table)", () => {
  it("celebrates grabbing a gift even off plan", () => {
    expect(classify({ ...base, isCapture: true, opponentDropCp: 300, cpLoss: 10, isTheme: false })).toEqual({ verdict: "gift", undo: false });
  });
  it("a big cp loss is a blunder and is undone", () => {
    expect(classify({ ...base, cpLoss: 300 })).toEqual({ verdict: "blunder", undo: true });
  });
  it("allowing mate is a blunder even when the cp loss looks small", () => {
    expect(classify({ ...base, bestCp: -800, playedCp: -9600, cpLoss: 50 })).toEqual({ verdict: "blunder", undo: true });
  });
  it("is not a blunder when already getting mated either way", () => {
    expect(classify({ ...base, bestCp: -9700, playedCp: -9750, cpLoss: 50 }).verdict).not.toBe("blunder");
  });
  it("a nudge habit is off-plan in practice but fine in a boss game", () => {
    expect(classify({ ...base, habit: nudge })).toEqual({ verdict: "off-plan", undo: true });
    expect(classify({ ...base, habit: nudge, stage: "boss" })).toEqual({ verdict: "great", undo: false });
  });
  it("a sound non-theme move is off-plan in practice only", () => {
    expect(classify({ ...base, isTheme: false, stage: "recall" }).verdict).toBe("off-plan");
    expect(classify({ ...base, isTheme: false, stage: "free" }).verdict).toBe("great");
  });
  it("a so-so move is 'okay' with no undo", () => {
    expect(classify({ ...base, cpLoss: 70 })).toEqual({ verdict: "okay", undo: false });
  });
});

describe("gradeMove with real Stockfish", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.dispose());
  const node = london.nodes[0];
  const opts = { depth: 10, movetime: 20_000 };
  const grade = (moves: string, san: string, stage: "guided" | "boss" = "guided", opponentDropCp = 0) => {
    const fen = after(moves);
    return gradeMove(engine, fen, sanToUci(fen, san)!, { node, stage, opponentDropCp }, opts);
  };

  it("Bf4 in the London is a great theme move", async () => {
    const g = await grade("d4 d5", "Bf4");
    expect(g.verdict).toBe("great");
    expect(g.undo).toBe(false);
  });

  it("e3 before the bishop is out gets the bishop nudge in practice", async () => {
    const g = await grade("d4 d5", "e3");
    expect(g.verdict).toBe("off-plan");
    expect(g.line?.voiceId).toBe("london-system.habit.e3-traps-bishop");
    expect(g.shapes.some((s) => s.orig === "c1" && s.brush === "crimson")).toBe(true);
  });

  it("e3 before the bishop is not undone in a boss game", async () => {
    const g = await grade("d4 d5", "e3", "boss");
    expect(g.undo).toBe(false);
  });

  it("a sound but non-London move is off-plan with the general line", async () => {
    const g = await grade("d4 d5", "c4");
    expect(g.verdict).toBe("off-plan");
    expect(g.line).toEqual(CORE.offPlan);
  });

  it("hanging the queen is a blunder with the capture explained", async () => {
    const g = await grade("e4 e5 Qh5 Nc6", "Qxe5+");
    expect(g.verdict).toBe("blunder");
    expect(g.undo).toBe(true);
    expect(g.line?.voiceText).toBe("Careful! Their knight can take your queen.");
    expect(g.shapes[0]).toMatchObject({ orig: "c6", dest: "e5", brush: "crimson" });
  });

  it("taking a knight that was left hanging is a gift", async () => {
    const g = await grade("d4 Nf6 Bf4 Ne4 e3 Ng5", "Bxg5", "guided", 300);
    expect(g.verdict).toBe("gift");
    expect(g.line).toEqual(CORE.gift);
  });
});
