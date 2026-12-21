// The Pawn Game warm-up: pawns only, no kings. Our own simple rules (written for
// this app, not taken from a book), implemented here rather than with chess.js,
// which needs kings on the board:
//   • Pawns step one square straight ahead (two from their starting row) onto an
//     empty square, and capture one square diagonally forward. No en passant.
//   • The first pawn to reach the far side wins.
//   • Capture every enemy pawn and you win.
//   • If the side to move has no move, the side with more pawns wins (equal: a tie).

import type { Square } from "chess.js";

export type Side = "w" | "b";

export interface PawnState {
  w: Square[];
  b: Square[];
  turn: Side;
}

export interface PawnMove {
  from: Square;
  to: Square;
  capture: boolean;
}

export type PawnResult = { winner: Side | null; reason: "promoted" | "wiped-out" | "stuck" };

const FILES = "abcdefgh";
const other = (s: Side): Side => (s === "w" ? "b" : "w");
const fileOf = (sq: Square) => FILES.indexOf(sq[0]);
const rankOf = (sq: Square) => Number(sq[1]);
const sq = (file: number, rank: number): Square | null => (file >= 0 && file < 8 && rank >= 1 && rank <= 8 ? (`${FILES[file]}${rank}` as Square) : null);
const dir = (s: Side) => (s === "w" ? 1 : -1);
const startRank = (s: Side) => (s === "w" ? 2 : 7);
const lastRank = (s: Side) => (s === "w" ? 8 : 1);

/** A new game with a pawn on each of `files` for both sides. White moves first. */
export function newPawnGame(files = "abcdefgh", turn: Side = "w"): PawnState {
  return { w: [...files].map((f) => `${f}2` as Square), b: [...files].map((f) => `${f}7` as Square), turn };
}

function occupant(state: PawnState, s: Square): Side | null {
  if (state.w.includes(s)) return "w";
  if (state.b.includes(s)) return "b";
  return null;
}

/** Every legal move for `side` (default: the side to move). */
export function pawnMoves(state: PawnState, side: Side = state.turn): PawnMove[] {
  const out: PawnMove[] = [];
  for (const from of state[side]) {
    const f = fileOf(from);
    const r = rankOf(from);
    const one = sq(f, r + dir(side));
    if (one && !occupant(state, one)) {
      out.push({ from, to: one, capture: false });
      const two = sq(f, r + 2 * dir(side));
      if (r === startRank(side) && two && !occupant(state, two)) out.push({ from, to: two, capture: false });
    }
    for (const df of [-1, 1]) {
      const to = sq(f + df, r + dir(side));
      if (to && occupant(state, to) === other(side)) out.push({ from, to, capture: true });
    }
  }
  return out;
}

/** Play a legal move for the side to move. Throws on an illegal one. */
export function playPawnMove(state: PawnState, from: Square, to: Square): PawnState {
  const side = state.turn;
  const mv = pawnMoves(state, side).find((m) => m.from === from && m.to === to);
  if (!mv) throw new Error(`Illegal pawn move ${from}-${to}`);
  const mine = state[side].map((s) => (s === from ? to : s));
  const theirs = state[other(side)].filter((s) => s !== to);
  return side === "w" ? { w: mine, b: theirs, turn: "b" } : { w: theirs, b: mine, turn: "w" };
}

/** Is the game over? Call after a move (it looks at the side to move for "stuck"). */
export function pawnResult(state: PawnState): PawnResult | null {
  for (const s of ["w", "b"] as Side[]) if (state[s].some((p) => rankOf(p) === lastRank(s))) return { winner: s, reason: "promoted" };
  if (!state.w.length) return { winner: "b", reason: "wiped-out" };
  if (!state.b.length) return { winner: "w", reason: "wiped-out" };
  if (!pawnMoves(state).length) {
    const diff = state.w.length - state.b.length;
    return { winner: diff > 0 ? "w" : diff < 0 ? "b" : null, reason: "stuck" };
  }
  return null;
}

/** A FEN chessground can draw (no kings, which is fine for drawing). */
export function pawnFen(state: PawnState): string {
  const rows: string[] = [];
  for (let r = 8; r >= 1; r--) {
    let row = "";
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const who = occupant(state, sq(f, r)!);
      if (!who) {
        empty++;
        continue;
      }
      if (empty) row += empty;
      empty = 0;
      row += who === "w" ? "P" : "p";
    }
    rows.push(row + (empty ? empty : ""));
  }
  return `${rows.join("/")} ${state.turn} - - 0 1`;
}

export function pawnDests(state: PawnState, side: Side = state.turn): Map<Square, Square[]> {
  const dests = new Map<Square, Square[]>();
  for (const m of pawnMoves(state, side)) dests.set(m.from, [...(dests.get(m.from) ?? []), m.to]);
  return dests;
}

function attackedBy(state: PawnState, target: Square, side: Side): boolean {
  // A pawn of `side` attacks the two squares diagonally in front of it.
  const f = fileOf(target);
  const r = rankOf(target) - dir(side);
  return [-1, 1].some((df) => {
    const from = sq(f + df, r);
    return !!from && state[side].includes(from);
  });
}

function isPassed(state: PawnState, pawn: Square, side: Side): boolean {
  const f = fileOf(pawn);
  const r = rankOf(pawn);
  return !state[other(side)].some((p) => Math.abs(fileOf(p) - f) <= 1 && (side === "w" ? rankOf(p) > r : rankOf(p) < r));
}

/**
 * A simple bot for the side to move: wins at once when it can, stops an enemy pawn
 * that's about to get through, likes safe captures and safe passed pawns. `wildness`
 * is the chance of a random move instead (easier for Starter players).
 */
export function botPawnMove(state: PawnState, rng: () => number = Math.random, wildness = 0): PawnMove | null {
  const me = state.turn;
  const them = other(me);
  const moves = pawnMoves(state, me);
  if (!moves.length) return null;
  const winning = moves.find((m) => rankOf(m.to) === lastRank(me));
  if (winning) return winning;
  if (rng() < wildness) return moves[Math.floor(rng() * moves.length)];
  let best = moves[0];
  let bestScore = -Infinity;
  for (const m of moves) {
    const next = playPawnMove(state, m.from, m.to);
    let s = rng() * 20;
    if (next[them].length === 0) s += 5000;
    if (pawnMoves(next, them).some((r) => rankOf(r.to) === lastRank(them))) s -= 5000;
    if (m.capture) s += 100;
    if (attackedBy(next, m.to, them)) s -= attackedBy(next, m.to, me) ? 30 : 120;
    const progress = Math.abs(rankOf(m.to) - startRank(me));
    s += progress * 8;
    if (isPassed(next, m.to, me) && !attackedBy(next, m.to, them)) s += 40 + progress * 15;
    if (s > bestScore) {
      bestScore = s;
      best = m;
    }
  }
  return best;
}
