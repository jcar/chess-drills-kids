// "Why this move?" from the board alone, for moves no lesson has words for (SPEC §12,
// round 11). Every rule checks the thing its line says, so the coach never gives a reason
// that isn't true in this position; a move no rule fits gets no reason. It explains a move
// the advice already chose and never judges one.

import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import { moveFromUci } from "../chess/position.ts";
import type { LastMove } from "../engine/CoachEvaluator.ts";
import { PIECE_VALUE } from "../engine/score.ts";
import { piecesInDanger } from "../engine/threats.ts";
import { WHY } from "../lines/why.ts";
import type { VoiceLine } from "../plugins/types.ts";

const CENTER: Square[] = ["d4", "e4", "d5", "e5"];
const HOME_MINORS: Record<Color, Square[]> = { w: ["b1", "c1", "f1", "g1"], b: ["b8", "c8", "f8", "g8"] };

const worth = (p: PieceSymbol) => (p === "k" ? 100 : PIECE_VALUE[p]);

/** What the side to move wins on `sq` if both sides keep taking there, cheapest piece first (0 = better not to start). */
export function winsOn(fen: string, sq: Square): number {
  const takes = new Chess(fen).moves({ verbose: true }).filter((m) => m.to === sq && m.captured);
  if (!takes.length) return 0;
  const m = takes.reduce((a, b) => (worth(b.piece) < worth(a.piece) ? b : a));
  return Math.max(0, worth(m.captured!) - winsOn(m.after, sq));
}

/** What the piece on `from` could legally take if its side could move again (none while the other king is in check). */
function targets(after: Chess, from: Square, color: Color): Set<Square> {
  if (after.inCheck()) return new Set();
  const f = after.fen().split(" ");
  f[1] = color;
  f[3] = "-";
  return new Set(new Chess(f.join(" ")).moves({ square: from, verbose: true }).filter((m) => m.captured).map((m) => m.to));
}

function captureReason(mv: Move, last?: LastMove): VoiceLine | null {
  const net = worth(mv.captured!) - winsOn(mv.after, mv.to);
  if (last?.captured && last.to === mv.to) return WHY.takeBack;
  const replies = new Chess(mv.after).moves({ verbose: true });
  if (!replies.some((r) => r.captured && r.to === mv.to)) return mv.captured === "p" ? WHY.freePawn : WHY.freePiece;
  if (net <= 0) return worth(mv.piece) === worth(mv.captured!) ? WHY.evenSwap : null;
  return worth(mv.piece) < worth(mv.captured!) ? WHY.biggerPiece : WHY.moreAttackers;
}

/** The rooks see each other along the back rank. */
function rooksMeet(game: Chess, color: Color): boolean {
  const rank = color === "w" ? "1" : "8";
  const row = [..."abcdefgh"].map((f) => game.get((f + rank) as Square));
  const rooks = row.flatMap((p, i) => (p?.type === "r" && p.color === color ? [i] : []));
  return rooks.length === 2 && row.slice(rooks[0] + 1, rooks[1]).every((p) => !p);
}

export function boardReason(fen: string, uci: string, last?: LastMove): VoiceLine | null {
  const mv = moveFromUci(fen, uci);
  if (!mv) return null;
  const before = new Chess(fen);
  const after = new Chess(mv.after);
  const me = mv.color;
  const them: Color = me === "w" ? "b" : "w";

  if (after.isCheckmate()) return WHY.mate;
  if (mv.promotion === "q") return WHY.promote;
  // A piece given up with check: the check is the point of it.
  if (mv.captured) return captureReason(mv, last) ?? (after.inCheck() ? WHY.check : null);
  if (before.inCheck()) return mv.piece === "k" ? WHY.kingRuns : WHY.block;
  if (mv.isKingsideCastle() || mv.isQueensideCastle()) return WHY.castle;

  // Saving something of ours.
  const was = piecesInDanger(fen, me);
  const now = new Set(piecesInDanger(mv.after, me).map((d) => d.square));
  const safe = !now.has(mv.to);
  if (safe && mv.piece !== "p" && was.some((d) => d.square === mv.from)) return WHY.escape;
  const guarded = was.filter((d) => !now.has(d.square) && after.attackers(d.square, me).includes(mv.to)).sort((a, b) => worth(b.piece) - worth(a.piece))[0];
  if (guarded) return guarded.piece === "p" ? WHY.guardPawn : WHY.guardPiece;

  // Going after something of theirs, with a piece that can't just be taken.
  if (safe) {
    const old = new Set(piecesInDanger(fen, them).map((d) => d.square));
    const canTake = targets(after, mv.to, me);
    const hits = piecesInDanger(mv.after, them).filter(
      (d) => !old.has(d.square) && canTake.has(d.square) && (!after.attackers(d.square, them).length || worth(d.piece) > worth(mv.piece)),
    );
    const pieces = hits.filter((d) => d.piece !== "p");
    if (pieces.length >= 2) return WHY.fork;
    if (pieces.length) return mv.piece === "p" ? WHY.pawnKicks : WHY.attackPiece;
    if (after.inCheck()) return WHY.check;
    if (hits.length) return WHY.attackPawn;
  }

  // Getting the army ready.
  if (HOME_MINORS[me].includes(mv.from)) {
    if (mv.piece === "n") return WHY.knightOut;
    if (mv.piece === "b") return WHY.bishopOut;
  }
  if (mv.piece === "p") {
    if (CENTER.includes(mv.to)) return WHY.centerPawn;
    if (CENTER.some((sq) => after.get(sq)?.type === "p" && after.get(sq)?.color === me && after.attackers(sq, me).includes(mv.to))) return WHY.backCenter;
    const [home, second] = me === "w" ? ["1", "2"] : ["8", "7"];
    for (const [file, doors] of [["c", ["b", "d"]], ["f", ["e", "g"]]] as const) {
      const b = before.get((file + home) as Square);
      if (b?.type !== "b" || b.color !== me) continue;
      const shut = (g: Chess) => doors.every((d) => g.get((d + second) as Square)?.color === me);
      if (shut(before) && !shut(after)) return WHY.bishopDoor;
    }
  }
  if (mv.piece === "r" && mv.from[0] !== mv.to[0]) {
    const mine = after.board().flat().some((p) => p?.type === "p" && p.color === me && p.square[0] === mv.to[0]);
    if (!mine) return WHY.rookRoad;
  }
  if (!rooksMeet(before, me) && rooksMeet(after, me)) return WHY.rooksMeet;
  return null;
}
