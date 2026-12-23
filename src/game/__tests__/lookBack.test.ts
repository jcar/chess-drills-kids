// Which boss-game moves the look-back shows again (game/lookBack.ts).

import { describe, expect, it } from "vitest";
import { after, START_FEN } from "../../chess/position.ts";
import { CORE } from "../../lines/core.ts";
import { PROGRESS } from "../../lines/progress.ts";
import { costOf, MAX_MOMENTS, pickMoments, type PlayedMove } from "../lookBack.ts";

const mv = (o: Partial<PlayedMove>): PlayedMove => ({ fen: START_FEN, san: "e4", verdict: "great", bestSan: null, bestCp: 20, playedCp: 20, mates: false, line: null, praise: null, replyUci: null, ...o });
const slip = (o: Partial<PlayedMove> = {}) => mv({ verdict: "slip", bestCp: 30, playedCp: -90, ...o });

describe("pickMoments", () => {
  it("shows the costliest moves, at most three, in the order they were played", () => {
    const got = pickMoments([slip({ san: "a3", playedCp: -200 }), slip({ san: "b3", playedCp: -80 }), slip({ san: "c3", playedCp: -300 }), mv({}), slip({ san: "d3", playedCp: -150 })]);
    expect(got.map((m) => m.san)).toEqual(["a3", "c3", "d3"]);
    expect(got).toHaveLength(MAX_MOMENTS);
    expect(got.every((m) => m.kind === "mistake")).toBe(true);
  });
  it("never shows a move the coach called good, whatever the numbers say", () => {
    for (const verdict of ["great", "gift", "okay"] as const) expect(costOf(mv({ verdict, bestCp: 300, playedCp: -300 }))).toBe(0);
  });
  it("a lost pawn in a won game is not worth a look, but a missed checkmate is", () => {
    expect(pickMoments([slip({ bestCp: 1200, playedCp: 1000 })])).toEqual([]);
    const got = pickMoments([mv({ verdict: "missed-mate", bestCp: 9900, playedCp: 1200, line: CORE.mateMissed })]);
    expect(got[0]).toMatchObject({ kind: "mistake", line: CORE.mateMissed });
  });
  it("a blunder shows what it allowed; a slip has no red arrow", () => {
    // Any position will do: the reply takes the pawn on d4.
    const fen = after("d4 e5");
    const [blunder] = pickMoments([mv({ fen, san: "Nf3", verdict: "blunder", bestCp: 40, playedCp: -250, replyUci: "e5d4" })]);
    expect(blunder.line.voiceText).toBe("Careful! Their pawn can take your pawn.");
    expect(blunder.shapes[0]).toMatchObject({ orig: "e5", dest: "d4", brush: "crimson" });
    expect(blunder.move).toEqual(["g1", "f3"]);
    expect(pickMoments([slip()])[0]).toMatchObject({ line: PROGRESS.lookBack.slip, shapes: [] });
  });
  it("with nothing costly, shows the best move: mate, then a free piece, then the plan", () => {
    const plan = mv({ san: "d4", praise: PROGRESS.goalDone });
    const gift = mv({ san: "c4", verdict: "gift", praise: CORE.gift });
    expect(pickMoments([gift, plan])[0]).toMatchObject({ kind: "best", san: "c4", line: PROGRESS.lookBack.best });
    expect(pickMoments([gift, mv({ san: "e4", mates: true }), plan])[0].san).toBe("e4");
    // Routine moves only: nothing to show, so no button.
    expect(pickMoments([mv({}), mv({ verdict: "okay" })])).toEqual([]);
  });
});
