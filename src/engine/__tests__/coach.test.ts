import { afterAll, describe, expect, it } from "vitest";
import { classify, coachAnalysis, gradeMove, huntFor, type ClassifyInput, type LastMove } from "../CoachEvaluator.ts";
import { createNodeEngine } from "../../../scripts/lib/nodeEngine.ts";
import { after, sanToUci } from "../../chess/position.ts";
import { CORE } from "../../lines/core.ts";
import london from "../../plugins/openings/london-system/index.ts";

const base: ClassifyInput = {
  cpLoss: 0,
  bestCp: 30,
  playedCp: 30,
  materialDrop: 0,
  isCapture: false,
  opponentDropCp: 0,
  giftAvailable: false,
  mateInOne: false,
  playedMates: false,
  missedRecapture: false,
  habit: null,
  principle: null,
  isTheme: true,
  stage: "guided",
};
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

  it("a node's calm choice counts as a good move, within limits", () => {
    const calm = { ...base, calm: true, cpLoss: 75, bestCp: 35, playedCp: -40 };
    // Without the node's say-so the same move is only "okay" (no praise).
    expect(classify({ ...calm, calm: false })).toEqual({ verdict: "okay", undo: false });
    expect(classify(calm)).toEqual({ verdict: "great", undo: false });
    expect(classify({ ...calm, cpLoss: 110, bestCp: 70 })).toEqual({ verdict: "great", undo: false });
    // Not when it leaves the player too far behind, not when it is a blunder, not off the plan.
    expect(classify({ ...calm, playedCp: -90, bestCp: -15 }).verdict).toBe("okay");
    expect(classify({ ...calm, cpLoss: 160, bestCp: 120 }).verdict).toBe("slip");
    expect(classify({ ...calm, cpLoss: 320, bestCp: 280 }).verdict).toBe("blunder");
    expect(classify({ ...calm, isTheme: false })).toEqual({ verdict: "off-plan", undo: true });
  });
  it("a move the app itself pointed at is never corrected", () => {
    for (const stage of ["guided", "recall", "boss", "free"] as const) {
      for (const bad of [{ cpLoss: 140 }, { isTheme: false }, { habit: nudge }, { principle: CORE.earlyQueen, isTheme: false }, { missedRecapture: true, cpLoss: 90 }]) {
        expect(classify({ ...base, ...bad, stage, advised: true }), JSON.stringify({ stage, bad })).toEqual({ verdict: "great", undo: false });
      }
    }
  });
  it("a plan move in practice is measured against the coach's own advice, never above it", () => {
    expect(classify({ ...base, cpLoss: 110, adviceLoss: 20 })).toEqual({ verdict: "great", undo: false });
    expect(classify({ ...base, cpLoss: 110, adviceLoss: 100 }).verdict).toBe("slip");
    // Not in a boss game, not off the plan, and a blunder stays a blunder.
    expect(classify({ ...base, cpLoss: 110, adviceLoss: 20, stage: "boss" }).verdict).toBe("slip");
    expect(classify({ ...base, cpLoss: 110, adviceLoss: 20, isTheme: false }).verdict).toBe("off-plan");
    expect(classify({ ...base, cpLoss: 320, adviceLoss: 20 }).verdict).toBe("blunder");
  });
  it("a so-so move is 'okay' with no undo", () => {
    expect(classify({ ...base, cpLoss: 70 })).toEqual({ verdict: "okay", undo: false });
  });
  it("a blunder needs material a player can see, unless the loss is huge", () => {
    expect(classify({ ...base, cpLoss: 160, materialDrop: 2 })).toEqual({ verdict: "blunder", undo: true });
    expect(classify({ ...base, cpLoss: 160, materialDrop: 0 })).toEqual({ verdict: "slip", undo: false });
    expect(classify({ ...base, cpLoss: 110, materialDrop: 0, stage: "boss" })).toEqual({ verdict: "slip", undo: false });
  });
  it("is never a blunder while still crushing", () => {
    expect(classify({ ...base, bestCp: 1500, playedCp: 900, cpLoss: 600, materialDrop: 3, stage: "boss" }).verdict).not.toBe("blunder");
  });
  it("boss blunders are not auto-undone (the controller offers a take-back)", () => {
    expect(classify({ ...base, cpLoss: 400, stage: "boss" })).toEqual({ verdict: "blunder", undo: false });
  });
  it("names the misses: mate in one, take back, free piece", () => {
    expect(classify({ ...base, mateInOne: true, cpLoss: 900 }).verdict).toBe("missed-mate");
    expect(classify({ ...base, missedRecapture: true, cpLoss: 120 }).verdict).toBe("missed-recapture");
    expect(classify({ ...base, missedRecapture: true, cpLoss: 30 }).verdict).toBe("great");
    expect(classify({ ...base, giftAvailable: true, cpLoss: 250 }).verdict).toBe("missed-gift");
  });
  it("opening principles nudge, but the node's theme moves win", () => {
    const principle = CORE.earlyQueen;
    expect(classify({ ...base, principle, isTheme: false, cpLoss: 30 })).toEqual({ verdict: "principle", undo: true });
    expect(classify({ ...base, principle, isTheme: false, cpLoss: 30, stage: "boss" })).toEqual({ verdict: "principle", undo: false });
    expect(classify({ ...base, principle, isTheme: true, cpLoss: 10 }).verdict).toBe("great");
  });
});

describe("gradeMove with real Stockfish", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.dispose());
  const node = london.nodes[0];
  const opts = { depth: 10, movetime: 20_000 };
  const grade = (moves: string, san: string, stage: "guided" | "boss" = "guided", opponentDropCp = 0, lastOpponentMove?: LastMove) => {
    const fen = after(moves);
    return gradeMove(engine, fen, sanToUci(fen, san)!, { node, stage, opponentDropCp, lastOpponentMove }, opts);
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
    expect(g.praise).toEqual(CORE.gift);
  });

  it("walking past a free knight is a missed gift, with the knight circled after the rewind", async () => {
    const g = await grade("d4 Nf6 Bf4 Ne4 e3 Ng5", "Nf3", "guided", 300);
    expect(g.verdict).toBe("missed-gift");
    expect(g.line).toEqual(CORE.freeMissed);
    expect(g.afterShapes).toContainEqual({ orig: "g5", brush: "gold" });
  });

  it("not taking back is called out by piece", async () => {
    const g = await grade("d4 Nf6 Bf4 e6 e3 c5 Nf3 cxd4", "Bd3", "guided", 0, { to: "d4", captured: "p" });
    expect(g.verdict).toBe("missed-recapture");
    expect(g.line).toEqual(CORE.recapture.pawn);
    const tb = await grade("d4 Nf6 Bf4 e6 e3 c5 Nf3 cxd4", "exd4", "guided", 0, { to: "d4", captured: "p" });
    expect(tb.verdict).toBe("great");
    expect(tb.praise).toEqual(CORE.tookBack);
  });

  it("a knight on the rim is a principle nudge, not a scary blunder", async () => {
    const g = await grade("", "Nh3");
    expect(g.verdict).toBe("principle");
    expect(g.line).toEqual(CORE.rimKnight);
  });

  it("guarding the b-pawn against the queen is never called a blunder", async () => {
    const g = await grade("d4 d5 Bf4 c5 e3 Qb6", "Qc1", "boss");
    expect(g.serious).toBe(false);
    expect(g.undo).toBe(false);
  });

  it("missing mate in one is named; giving mate is celebrated by the controller", async () => {
    const miss = await grade("e4 e5 Bc4 Nc6 Qh5 Nf6", "Nf3");
    expect(miss.verdict).toBe("missed-mate");
    const mate = await grade("e4 e5 Bc4 Nc6 Qh5 Nf6", "Qxf7#");
    expect(mate.mates).toBe(true);
    expect(mate.verdict).toBe("great");
  });

  it("castling gets its own praise", async () => {
    const g = await grade("d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 O-O", "O-O");
    expect(g.verdict).toBe("great");
    expect(g.praise).toEqual(CORE.castled);
  });

  it("pre-move hunts: free piece, checkmate, and (in Guided) take it back", async () => {
    const free = after("d4 Nf6 Bf4 Ne4 e3 Ng5");
    expect(huntFor(free, await coachAnalysis(engine, free, opts), { prevPlayedCp: 0, withRecapture: false })?.kind).toBe("free");
    const mate = after("e4 e5 Bc4 Nc6 Qh5 Nf6");
    expect(huntFor(mate, await coachAnalysis(engine, mate, opts), { withRecapture: false })?.kind).toBe("mate");
    const re = after("d4 Nf6 Bf4 e6 e3 c5 Nf3 cxd4");
    const h = huntFor(re, await coachAnalysis(engine, re, opts), { last: { to: "d4", captured: "p" }, withRecapture: true });
    expect(h?.kind).toBe("recapture");
    expect(h?.line).toEqual(CORE.recapture.pawn);
  });
});

describe("principles never fight a threat", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.dispose());
  const node = london.nodes[0];
  const opts = { depth: 10, movetime: 20_000 };
  it("a chased bishop may retreat anywhere sound; a queen may guard an attacked pawn", async () => {
    for (const [moves, san] of [
      ["d4 d5 Bf4 Nf6 e3 e6 Nf3 Nh5", "Be5"],
      ["d4 d5 Bf4 Nf6 e3 e6 Nf3 Nh5", "Bg5"],
      ["d4 d5 Bf4 c5 e3 Qb6", "Qc1"],
    ]) {
      const fen = after(moves);
      const g = await gradeMove(engine, fen, sanToUci(fen, san)!, { node, stage: "boss" }, opts);
      expect(g.verdict, `${moves} ${san}`).not.toBe("principle");
    }
  });
});
