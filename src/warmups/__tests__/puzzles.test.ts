// The generated puzzles (scripts/gen-puzzles.ts) must still be what they claim:
// legal move lists, one clear answer, both colours to move.

import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { PIECE_VALUE } from "../../engine/score.ts";
import { FREE_PIECE, MATE_IN_ONE, puzzleAt, puzzlePosition, solves } from "../puzzles.ts";

describe("generated puzzles", () => {
  it("has enough of each, for both colours, with unique positions", () => {
    for (const list of [FREE_PIECE, MATE_IN_ONE]) {
      expect(list.length).toBeGreaterThanOrEqual(30);
      expect(list.filter((p) => p.toMove === "w").length).toBeGreaterThanOrEqual(10);
      expect(list.filter((p) => p.toMove === "b").length).toBeGreaterThanOrEqual(10);
      const fens = list.map((p) => puzzlePosition(p).fen.split(" ").slice(0, 4).join(" "));
      expect(new Set(fens).size).toBe(list.length);
      expect(new Set(list.map((p) => p.id)).size).toBe(list.length);
    }
  });

  it("mate in one: exactly one move mates", () => {
    for (const p of MATE_IN_ONE) {
      const { fen } = puzzlePosition(p);
      const g = new Chess(fen);
      expect(g.turn()).toBe(p.toMove);
      const mates = g.moves().filter((san) => {
        const x = new Chess(fen);
        x.move(san);
        return x.isCheckmate();
      });
      expect(mates, p.id).toEqual([p.answer]);
    }
  });

  it("free piece: the answer takes a knight or bigger that is undefended or attacked by something cheaper", () => {
    for (const p of FREE_PIECE) {
      const { fen, answerTo } = puzzlePosition(p);
      const g = new Chess(fen);
      expect(g.turn()).toBe(p.toMove);
      expect(g.inCheck()).toBe(false);
      const mv = new Chess(fen).move(p.answer);
      expect(mv.captured, p.id).toBeTruthy();
      expect(PIECE_VALUE[mv.captured!]).toBeGreaterThanOrEqual(3);
      expect(answerTo).toBe(p.target);
      const them = p.toMove === "w" ? "b" : "w";
      const defended = g.attackers(mv.to, them).length > 0;
      expect(!defended || PIECE_VALUE[mv.piece] < PIECE_VALUE[mv.captured!], p.id).toBe(true);
    }
  });

  it("solves() accepts the answer only (any mate for mate in one)", () => {
    const fp = FREE_PIECE[0];
    const pos = puzzlePosition(fp);
    expect(solves(fp, pos.fen, pos.answerUci)).toBe(true);
    const other = new Chess(pos.fen).moves({ verbose: true }).find((m) => m.lan !== pos.answerUci)!;
    expect(solves(fp, pos.fen, other.lan)).toBe(false);
    const mp = MATE_IN_ONE[0];
    const mpos = puzzlePosition(mp);
    expect(solves(mp, mpos.fen, mpos.answerUci)).toBe(true);
    expect(solves(mp, mpos.fen, "a1a1")).toBe(false);
  });

  it("puzzleAt wraps around", () => {
    expect(puzzleAt("free-piece", FREE_PIECE.length)).toBe(FREE_PIECE[0]);
    expect(puzzleAt("mate-in-one", -1)).toBe(MATE_IN_ONE.at(-1));
  });
});
