// Turns the engine's punishment of a player's move (the opponent's best reply,
// refutationPv[0]) into one short, pre-recorded line plus a crimson arrow.
// The line set is finite on purpose (attacker × target, plus mate/fork/check),
// so every line has a recorded clip. No square names: the arrow shows where.

import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import type { DrawableShape, VoiceLine } from "../plugins/types.ts";
import { moveFromUci } from "../chess/position.ts";
import { PIECE_VALUE } from "./score.ts";

const NAME: Record<PieceSymbol, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const ATTACKERS: PieceSymbol[] = ["p", "n", "b", "r", "q", "k"];
const TARGETS: PieceSymbol[] = ["p", "n", "b", "r", "q"];

const take = (a: PieceSymbol, t: PieceSymbol): VoiceLine => ({
  voiceId: `threat.take.${NAME[a]}-${NAME[t]}`,
  voiceText: `Careful! Their ${NAME[a]} can take your ${NAME[t]}.`,
});
const fork = (a: PieceSymbol): VoiceLine => ({
  voiceId: `threat.fork.${NAME[a]}`,
  voiceText: `Careful! Their ${NAME[a]} can attack two pieces at once!`,
});

export const THREAT = {
  mate: { voiceId: "threat.mate", voiceText: "Careful! That lets them checkmate you. Try again!" },
  check: { voiceId: "threat.check", voiceText: "Careful! That lets them check your king and win something." },
  generic: { voiceId: "threat.generic", voiceText: "Careful! Look at the red arrow. Find a safer move." },
} satisfies Record<string, VoiceLine>;

export const ALL_THREAT_LINES: VoiceLine[] = [
  ...ATTACKERS.flatMap((a) => TARGETS.map((t) => take(a, t))),
  ...ATTACKERS.map(fork),
  THREAT.mate,
  THREAT.check,
  THREAT.generic,
];

export interface Threat {
  line: VoiceLine;
  shapes: DrawableShape[];
}

/**
 * Explain the opponent's best reply after the player's move.
 * @param fenAfterPlayerMove position with the opponent to move
 * @param replyUci the engine's best reply (refutation pv[0])
 * @param replyCpForOpponent the engine score after the player's move, from the opponent's view
 */
export function translateThreat(fenAfterPlayerMove: string, replyUci: string, replyCpForOpponent: number): Threat {
  const reply = moveFromUci(fenAfterPlayerMove, replyUci);
  if (!reply) return { line: THREAT.generic, shapes: [] };
  const arrow: DrawableShape = { orig: reply.from, dest: reply.to, brush: "crimson" };
  if (replyCpForOpponent >= 9000) return { line: THREAT.mate, shapes: [arrow] };

  if (reply.captured && reply.captured !== "k") {
    return { line: take(reply.piece, reply.captured), shapes: [arrow, { orig: reply.to, brush: "crimson" }] };
  }

  const player: Color = reply.color === "w" ? "b" : "w";
  const after = new Chess(fenAfterPlayerMove);
  after.move({ from: reply.from, to: reply.to, promotion: reply.promotion });
  const hit = attackedBy(after, reply.to, player);
  const valuable = hit.filter((h) => h.type === "k" || PIECE_VALUE[h.type] >= 3);
  if (valuable.length >= 2) {
    return { line: fork(reply.piece), shapes: [arrow, ...valuable.map((h) => ({ orig: h.square, brush: "crimson" as const }))] };
  }
  if (after.inCheck()) return { line: THREAT.check, shapes: [arrow] };
  // A quiet move that attacks something worth more than the attacker.
  const best = hit.filter((h) => h.type !== "k").sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type])[0];
  if (best && PIECE_VALUE[best.type] > PIECE_VALUE[reply.piece]) {
    return { line: take(reply.piece, best.type), shapes: [arrow, { orig: best.square, brush: "crimson" }] };
  }
  return { line: THREAT.generic, shapes: [arrow] };
}

/** Pieces of `color` that the piece on `from` attacks. */
export function attackedBy(game: Chess, from: Square, color: Color): { square: Square; type: PieceSymbol }[] {
  const out: { square: Square; type: PieceSymbol }[] = [];
  for (const row of game.board()) {
    for (const p of row) {
      if (!p || p.color !== color) continue;
      if (game.attackers(p.square, p.color === "w" ? "b" : "w").includes(from)) out.push({ square: p.square, type: p.type });
    }
  }
  return out;
}
