// Score helpers. Engine scores are from the side to move; the coach wants them
// from the player's side. A mate is mapped to a large centipawn value so scores
// compare with plain arithmetic: mating sooner is better.

import type { Color } from "chess.js";

export const MATE_CP = 10_000;

/** `mate N` (N moves to mate, negative = getting mated) → ±(10000 − 50·|N|). `mate 0` = already mated. */
export function mateToCp(n: number): number {
  if (n === 0) return -MATE_CP;
  return Math.sign(n) * (MATE_CP - 50 * Math.abs(n));
}

/** True for a score that means forced mate either way. */
export function isMateScore(cp: number): boolean {
  return Math.abs(cp) >= MATE_CP - 50 * 100;
}

/** A side-to-move score seen from `color`. */
export function forColor(cp: number, sideToMove: Color, color: Color): number {
  return sideToMove === color ? cp : -cp;
}

/** Pawn prices, as the book teaches them. King = 0 here (it is never traded). */
export const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
