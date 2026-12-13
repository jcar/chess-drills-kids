// Opening principles every young player learns, for any opening: don't rush the
// queen out, knights belong near the center, bring a new piece out instead of
// moving the same one again. A node's theme moves always win over these (the
// London's Bf4–g3 retreat, a Caro-Kann …Qb6, and so on).
import type { Chess, Color, Move } from "chess.js";
import type { VoiceLine } from "../plugins/types.ts";
import { CORE } from "../lines/core.ts";
import { piecesInDanger } from "./threats.ts";

const HOME: Record<Color, string> = { w: "1", b: "8" };

/** Knights and bishops still on their starting squares. */
function undevelopedMinors(game: Chess, color: Color): number {
  const squares = color === "w" ? ["b1", "g1", "c1", "f1"] : ["b8", "g8", "c8", "f8"];
  return squares.filter((sq) => {
    const p = game.get(sq as never);
    return !!p && p.color === color && (p.type === "n" || p.type === "b");
  }).length;
}

/** A gentle principle reminder for this move, or null. `before` is the position before `move`. */
export function principleNudge(before: Chess, move: Move): VoiceLine | null {
  const n = before.moveNumber();
  if (n > 8 || move.captured || before.inCheck() || move.san.includes("+")) return null;
  // Moving an attacked piece away, or answering a threat anywhere, is always fine.
  const them = move.color === "w" ? "b" : "w";
  if (before.attackers(move.from, them).length || piecesInDanger(before.fen(), move.color).length) return null;
  if (move.piece === "q" && n <= 6) return CORE.earlyQueen;
  if (move.piece === "n" && (move.to[0] === "a" || move.to[0] === "h")) return CORE.rimKnight;
  const minor = move.piece === "n" || move.piece === "b";
  if (minor && move.from[1] !== HOME[move.color] && n <= 6 && undevelopedMinors(before, move.color) >= 2) return CORE.samePiece;
  return null;
}
