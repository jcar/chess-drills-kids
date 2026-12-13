// Small chess.js helpers shared by the engine layer, plugins and scripts.
// Content positions are written as move lists (`after("d4 d5 Bf4")`), never
// hand-typed FENs: an illegal move throws, so tests catch typos.

import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** The FEN after playing `moves` (space-separated SAN, move numbers allowed) from `from`. */
export function after(moves: string, from: string = START_FEN): string {
  const game = new Chess(from);
  for (const san of sanList(moves)) game.move(san);
  return game.fen();
}

/** "1. d4 d5 2. Bf4" → ["d4", "d5", "Bf4"]. */
export function sanList(moves: string): string[] {
  return moves
    .split(/\s+/)
    .map((t) => t.replace(/^\d+\.+/, ""))
    .filter(Boolean);
}

/** FEN minus the move clocks: the key for "same position". */
export function epd(fen: string): string {
  return new Chess(fen).fen().split(" ").slice(0, 4).join(" ");
}

export function uciOf(m: Pick<Move, "from" | "to" | "promotion">): string {
  return m.from + m.to + (m.promotion ?? "");
}

/** Play a UCI move on a copy of `fen`; null if illegal. */
export function moveFromUci(fen: string, uci: string): Move | null {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: (uci[4] as PieceSymbol | undefined) ?? "q" });
  } catch {
    return null;
  }
}

export function sanToUci(fen: string, san: string): string | null {
  try {
    return uciOf(new Chess(fen).move(san));
  } catch {
    return null;
  }
}

export function uciToSan(fen: string, uci: string): string | null {
  return moveFromUci(fen, uci)?.san ?? null;
}

export function sideToMove(fen: string): Color {
  return fen.split(" ")[1] === "b" ? "b" : "w";
}

/** Legal destinations per origin square, in the shape chessground wants. */
export function legalDests(game: Chess): Map<Square, Square[]> {
  const dests = new Map<Square, Square[]>();
  for (const m of game.moves({ verbose: true })) {
    const list = dests.get(m.from) ?? [];
    list.push(m.to);
    dests.set(m.from, list);
  }
  return dests;
}

/** Every move played from `startFen` through `sans`, verbose. Throws on an illegal move. */
export function replay(startFen: string, sans: readonly string[]): Move[] {
  const game = new Chess(startFen);
  return sans.map((s) => game.move(s));
}
