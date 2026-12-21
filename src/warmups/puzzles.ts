// Free-Piece Hunt and Mate in One positions, generated at build time by
// scripts/gen-puzzles.ts (engine-verified). Each is a move list from the start;
// the app replays it to get the position and the opponent's last move.

import { Chess, type Color, type Square } from "chess.js";
import data from "../generated/puzzles.json";
import { replay, sanList, START_FEN, uciOf } from "../chess/position.ts";

export type PuzzleKind = "free-piece" | "mate-in-one";

export interface Puzzle {
  id: string;
  kind: PuzzleKind;
  moves: string;
  /** SAN of the one clearly-best move. */
  answer: string;
  toMove: Color;
  /** Free-Piece Hunt: the square of the free piece. */
  target?: Square;
}

interface RawPuzzle {
  id: string;
  moves: string;
  answer: string;
  toMove: string;
  target?: string;
}

const load = (list: RawPuzzle[], kind: PuzzleKind): Puzzle[] =>
  list.map((p) => ({ id: p.id, kind, moves: p.moves, answer: p.answer, toMove: p.toMove === "b" ? "b" : "w", target: p.target as Square | undefined }));

export const FREE_PIECE: Puzzle[] = load(data.freePiece, "free-piece");
export const MATE_IN_ONE: Puzzle[] = load(data.mateInOne, "mate-in-one");

export const puzzlesOf = (kind: PuzzleKind) => (kind === "free-piece" ? FREE_PIECE : MATE_IN_ONE);

export interface PuzzlePosition {
  fen: string;
  /** The opponent's move that set up the puzzle. */
  lastMove: [Square, Square] | undefined;
  answerUci: string;
  /** Where the answer's piece stands (hint glow). */
  answerFrom: Square;
  answerTo: Square;
}

export function puzzlePosition(p: Puzzle): PuzzlePosition {
  const played = replay(START_FEN, sanList(p.moves));
  const last = played.at(-1);
  const fen = last ? last.after : START_FEN;
  const answer = new Chess(fen).move(p.answer);
  return { fen, lastMove: last ? [last.from, last.to] : undefined, answerUci: uciOf(answer), answerFrom: answer.from, answerTo: answer.to };
}

/** Did the player's move (UCI) solve it? Mate in One takes any mating move. */
export function solves(p: Puzzle, fen: string, uci: string): boolean {
  const g = new Chess(fen);
  let mv;
  try {
    mv = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? "q" });
  } catch {
    return false;
  }
  if (p.kind === "mate-in-one") return g.isCheckmate();
  return mv.san === p.answer;
}

/** The puzzle at a player's running index (wraps around). */
export function puzzleAt(kind: PuzzleKind, index: number): Puzzle {
  const list = puzzlesOf(kind);
  return list[((index % list.length) + list.length) % list.length];
}
