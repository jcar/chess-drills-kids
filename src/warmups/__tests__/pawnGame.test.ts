import { describe, expect, it } from "vitest";
import { botPawnMove, newPawnGame, pawnDests, pawnFen, pawnMoves, pawnResult, playPawnMove, type PawnState } from "../pawnGame.ts";
import { seededRng } from "../../game/rng.ts";

const S = (w: string, b: string, turn: "w" | "b" = "w"): PawnState => ({ w: w.split(" ").filter(Boolean), b: b.split(" ").filter(Boolean), turn }) as PawnState;

describe("pawn game rules", () => {
  it("starts with a full row each and White to move", () => {
    const g = newPawnGame();
    expect(g.w).toHaveLength(8);
    expect(g.b).toHaveLength(8);
    expect(pawnFen(g)).toBe("8/pppppppp/8/8/8/8/PPPPPPPP/8 w - - 0 1");
    expect(newPawnGame("cdef").w).toEqual(["c2", "d2", "e2", "f2"]);
  });

  it("steps one or two from the start, one after that", () => {
    const g = newPawnGame("e");
    expect(pawnMoves(g).map((m) => m.to).sort()).toEqual(["e3", "e4"]);
    const later = S("e3", "a7");
    expect(pawnMoves(later).map((m) => m.to)).toEqual(["e4"]);
  });

  it("a blocked pawn can't move straight, even two squares past a blocker", () => {
    expect(pawnMoves(S("e2", "e3", "w"))).toEqual([]);
    expect(pawnMoves(S("e2", "e4", "w")).map((m) => m.to)).toEqual(["e3"]);
  });

  it("captures diagonally forward only", () => {
    const g = S("d4", "c5 e5 d5 c3");
    const moves = pawnMoves(g);
    expect(moves.filter((m) => m.capture).map((m) => m.to).sort()).toEqual(["c5", "e5"]);
    expect(moves.some((m) => m.to === "c3")).toBe(false);
  });

  it("black moves down the board", () => {
    expect(pawnMoves(newPawnGame("a", "b"), "b").map((m) => m.to).sort()).toEqual(["a5", "a6"]);
  });

  it("playing a capture removes the enemy pawn and passes the turn", () => {
    const next = playPawnMove(S("d4", "e5 h7"), "d4", "e5");
    expect(next).toEqual({ w: ["e5"], b: ["h7"], turn: "b" });
  });

  it("refuses illegal moves", () => {
    expect(() => playPawnMove(newPawnGame(), "e2", "e5")).toThrow();
    expect(() => playPawnMove(newPawnGame(), "e7", "e6")).toThrow();
  });

  it("first pawn across wins", () => {
    const next = playPawnMove(S("a7", "h7"), "a7", "a8");
    expect(pawnResult(next)).toEqual({ winner: "w", reason: "promoted" });
    expect(pawnResult(playPawnMove(S("h5", "b2", "b"), "b2", "b1"))).toEqual({ winner: "b", reason: "promoted" });
  });

  it("capturing every pawn wins", () => {
    expect(pawnResult(playPawnMove(S("d4", "e5"), "d4", "e5"))).toEqual({ winner: "w", reason: "wiped-out" });
  });

  it("stuck: more pawns wins, equal is a tie", () => {
    expect(pawnResult(S("e4 a2", "e5", "b"))).toEqual({ winner: "w", reason: "stuck" });
    expect(pawnResult(S("e4", "e5", "b"))).toEqual({ winner: null, reason: "stuck" });
    expect(pawnResult(newPawnGame())).toBeNull();
  });

  it("dests group moves by pawn for the board", () => {
    expect(pawnDests(newPawnGame("e")).get("e2")?.sort()).toEqual(["e3", "e4"]);
  });
});

describe("pawn game bot", () => {
  it("wins at once when it can", () => {
    expect(botPawnMove(S("a2", "b2 h7", "b"), seededRng(1))).toMatchObject({ from: "b2", to: "b1" });
  });

  it("stops a pawn that is about to get across", () => {
    // White's c7 pawn crosses next move unless Black's b8 pawn takes it.
    for (let seed = 1; seed < 20; seed++) expect(botPawnMove(S("c7 h2", "b8 g7", "b"), seededRng(seed))).toMatchObject({ from: "b8", to: "c7", capture: true });
  });

  it("takes a free pawn", () => {
    const mv = botPawnMove(S("d5 a2", "e6 h7", "b"), seededRng(5));
    expect(mv).toMatchObject({ to: "d5", capture: true });
  });

  it("always returns a legal move, and a game against itself ends", () => {
    const rng = seededRng(9);
    let g = newPawnGame();
    for (let i = 0; i < 200 && !pawnResult(g); i++) {
      const mv = botPawnMove(g, rng, 0.2)!;
      expect(pawnMoves(g).some((m) => m.from === mv.from && m.to === mv.to)).toBe(true);
      g = playPawnMove(g, mv.from, mv.to);
    }
    expect(pawnResult(g)).not.toBeNull();
  });
});
