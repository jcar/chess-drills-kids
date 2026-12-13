// Material counting along an engine line, in pawns (knight/bishop 3, rook 5,
// queen 9). The coach uses it so "blunder" means a 5-year-old can SEE what was
// lost, not just an engine number (SPEC §12, round 2).
import { Chess, type Color } from "chess.js";
import { PIECE_VALUE } from "./score.ts";

export function materialBalance(game: Chess, color: Color): number {
  let n = 0;
  for (const row of game.board()) for (const p of row) if (p) n += (p.color === color ? 1 : -1) * PIECE_VALUE[p.type];
  return n;
}

function play(g: Chess, uci: string) {
  try {
    return g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
}

function isCapture(g: Chess, uci: string): boolean {
  const t = new Chess(g.fen());
  return !!play(t, uci)?.captured;
}

/**
 * `color`'s material balance once the captures in `pv` (played from `fen`) have
 * settled: we stop at the first quiet moment after the opponent's reply, looking at
 * most `maxPlies` ahead.
 */
export function settledBalance(fen: string, pv: string[], color: Color, maxPlies = 8): number {
  const g = new Chess(fen);
  let bal = materialBalance(g, color);
  for (let i = 0; i < Math.min(pv.length, maxPlies); i++) {
    if (!play(g, pv[i])) break;
    bal = materialBalance(g, color);
    const next = pv[i + 1];
    if (i >= 1 && (!next || !isCapture(g, next))) return bal;
  }
  return bal;
}
