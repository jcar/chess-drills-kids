// "Why?" from the board alone (game/reasons.ts): every line has to be true where it is said.

import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import type { LastMove } from "../../engine/CoachEvaluator.ts";
import { after, sanList, sanToUci } from "../../chess/position.ts";
import { WHY, WHY_LINES } from "../../lines/why.ts";
import type { VoiceLine } from "../../plugins/types.ts";
import { boardReason, winsOn } from "../reasons.ts";

const why = (moves: string, san: string) => {
  const g = new Chess();
  let last: LastMove | undefined;
  for (const s of sanList(moves)) {
    const m = g.move(s);
    last = { to: m.to, captured: m.captured };
  }
  const uci = sanToUci(g.fen(), san);
  expect(uci, `${san} is legal after ${moves}`).not.toBeNull();
  return boardReason(g.fen(), uci!, last);
};

const CASES: [string, string, VoiceLine | null][] = [
  // Taking things.
  ["f3 e5 g4", "Qh4#", WHY.mate],
  ["e4 c6 d4 d5 Ba6", "Nxa6", WHY.freePiece],
  ["e4 c6 Bc4 d5 Bb3", "dxe4", WHY.freePawn],
  ["e4 c6 d4 d5 exd5", "cxd5", WHY.takeBack],
  ["e4 c6 d4 d5 e5 Bf5 Bd3", "Bxd3", WHY.evenSwap],
  ["e4 c6 Nc3 d5 Nf3", "dxe4", WHY.evenSwap],
  ["d4 d5 Bf4 Nc6 e3 e5", "Bxe5", WHY.moreAttackers],
  ["e4 d5 Nc3 d4 a3", "dxc3", WHY.biggerPiece],
  // A knight for a guarded pawn is no bargain, so nothing claims it is.
  ["e4 e5 Nf3 Nc6 a3 a6", "Nxe5", null],
  // …but a sacrifice with check at least says so.
  ["e4 e5 Bc4 a6", "Bxf7+", WHY.check],
  // Answering a check or an attack.
  ["e4 e5 Nf3 d6 Bb5+", "Bd7", WHY.block],
  ["e4 e5 Nf3 d6 Bb5+", "Ke7", WHY.kingRuns],
  ["e4 e5 Bc4 b5", "Bb3", WHY.escape],
  ["e4 e5 Nf3", "Nc6", WHY.guardPawn],
  // Going after something of theirs.
  ["e4 e5", "Nf3", WHY.attackPawn],
  ["e4 c5 Nf3 Nc6 d4 e6", "d5", WHY.pawnKicks],
  // Getting ready.
  ["e4 c6 d4 d5 e5 Bf5 h3 e6 Bd3 Bxd3 Qxd3", "Ne7", WHY.knightOut],
  ["d4 d5", "Bf4", WHY.bishopOut],
  ["f4", "d5", WHY.centerPawn],
  ["d4 d5", "e3", WHY.backCenter],
  ["d4 d5", "g3", WHY.bishopDoor],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5", "O-O", WHY.castle],
  // Nothing true to say, so nothing is said.
  ["e4", "a6", null],
  ["e4 e5", "h3", null],
];

describe("boardReason", () => {
  it.each(CASES)("after %s, %s", (moves, san, want) => {
    expect(why(moves, san)?.voiceText ?? null).toBe(want?.voiceText ?? null);
  });
  it("counts a whole exchange, not just the first capture", () => {
    // The e5 pawn is guarded once and attacked once by a knight: taking it loses material.
    expect(winsOn(after("e4 e5 Nf3 Nc6 a3 a6"), "e5")).toBe(0);
    expect(winsOn(after("e4 e5 Nf3 a6"), "e5")).toBe(1);
  });
  it("every line is short, with no notation", () => {
    for (const l of WHY_LINES) {
      expect(l.voiceText.split(/\s+/).length, l.voiceText).toBeLessThanOrEqual(14);
      expect(l.voiceText).not.toMatch(/\b[a-h][1-8]\b/);
    }
    expect(new Set(WHY_LINES.map((l) => l.voiceId)).size).toBe(WHY_LINES.length);
  });
});
