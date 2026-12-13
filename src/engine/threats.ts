// "What did their move attack?" Pure chess.js, no engine. Drives the Threat
// Check pause (SPEC §6.3) and lets bot personas aim at loose pieces.

import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import { PIECE_VALUE } from "./score.ts";

export interface Danger {
  square: Square;
  piece: PieceSymbol;
  /** Enemy pieces attacking it. */
  attackers: Square[];
}

const other = (c: Color): Color => (c === "w" ? "b" : "w");

/**
 * Pieces of `color` that are in danger: attacked and either undefended or
 * attacked by something cheaper. Kings are left out (check is its own lesson).
 */
export function piecesInDanger(fen: string, color: Color): Danger[] {
  const game = new Chess(fen);
  const out: Danger[] = [];
  for (const row of game.board()) {
    for (const p of row) {
      if (!p || p.color !== color || p.type === "k") continue;
      const attackers = game.attackers(p.square, other(color));
      if (!attackers.length) continue;
      const defended = game.attackers(p.square, color).length > 0;
      const cheapest = Math.min(...attackers.map((sq) => PIECE_VALUE[game.get(sq)!.type] || 100));
      if (!defended || cheapest < PIECE_VALUE[p.type]) out.push({ square: p.square, piece: p.type, attackers });
    }
  }
  return out;
}

/** Dangers to `color` that the last move created (in `fenAfter` but not `fenBefore`). */
export function newDangers(fenBefore: string, fenAfter: string, color: Color): Danger[] {
  const was = new Set(piecesInDanger(fenBefore, color).map((d) => d.square));
  return piecesInDanger(fenAfter, color).filter((d) => !was.has(d.square));
}
