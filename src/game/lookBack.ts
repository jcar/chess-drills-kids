// The look-back after a boss game (SPEC §12, round 10): which moves to show again.
// Pure, so it is unit-tested. The controller logs every boss move that stood, with the
// grade it got during the game; nothing is graded twice, so the look-back can never
// disagree with the game (or call a move the coach pointed at a mistake).

import type { Grade, LastMove, Verdict } from "../engine/CoachEvaluator.ts";
import { translateThreat } from "../engine/ThreatTranslator.ts";
import { Chess, type Square } from "chess.js";
import { CORE } from "../lines/core.ts";
import { PROGRESS } from "../lines/progress.ts";
import type { DrawableShape, VoiceLine } from "../plugins/types.ts";

/** One of the player's moves in the boss game. */
export interface PlayedMove {
  /** The position before it. */
  fen: string;
  san: string;
  verdict: Verdict;
  /** The strongest move there, if known. */
  bestSan: string | null;
  bestCp: number;
  playedCp: number;
  mates: boolean;
  /** What the coach said (or would have said) about it. */
  line: VoiceLine | null;
  praise: VoiceLine | null;
  /** The opponent's best answer to it. */
  replyUci: string | null;
  /** For grading another try at this position the same way. */
  prevPlayedCp?: number;
  last?: LastMove;
}

export interface Moment {
  kind: "mistake" | "best";
  fen: string;
  san: string;
  verdict: Verdict;
  bestSan: string | null;
  move: [Square, Square];
  /** Said while the move is shown. */
  line: VoiceLine;
  /** Drawn while the move is shown: what it allowed. */
  shapes: DrawableShape[];
  prevPlayedCp?: number;
  last?: LastMove;
}

export const MAX_MOMENTS = 3;
/** Share of the game (0..1) a move must have cost to be worth another look: about a slip in an even game. */
const MIN_COST = 0.08;
/** A missed checkmate is always worth showing, even when the game was won anyway. */
const MISSED_MATE_COST = 0.5;
const GOOD: Verdict[] = ["great", "gift", "okay"];

/** Chance-of-winning curve (the advantage meter's), so a pawn matters in an even game and hardly at all in a won one. */
const share = (cp: number) => 1 / (1 + Math.exp(-cp / 250));

export function costOf(m: PlayedMove): number {
  if (GOOD.includes(m.verdict)) return 0;
  if (m.verdict === "missed-mate") return MISSED_MATE_COST;
  return Math.max(0, share(m.bestCp) - share(m.playedCp));
}

export function played(fen: string, g: Grade, ctx: { prevPlayedCp?: number; last?: LastMove }): PlayedMove {
  return { fen, san: g.san, verdict: g.verdict, bestSan: g.bestSan, bestCp: g.bestCp, playedCp: g.playedCp, mates: g.mates, line: g.line, praise: g.praise, replyUci: g.refutationUci, ...ctx };
}

function moment(m: PlayedMove, kind: Moment["kind"]): Moment {
  const game = new Chess(m.fen);
  const mv = game.move(m.san);
  const base = { kind, fen: m.fen, san: m.san, verdict: m.verdict, bestSan: m.bestSan, move: [mv.from, mv.to] as [Square, Square], prevPlayedCp: m.prevPlayedCp, last: m.last };
  if (kind === "best") return { ...base, line: PROGRESS.lookBack.best, shapes: [] };
  // Only a move that really lost something gets a red arrow; the others were just not the strongest.
  const threat = m.verdict === "blunder" && m.replyUci ? translateThreat(game.fen(), m.replyUci, -m.playedCp) : null;
  return { ...base, line: threat?.line ?? m.line ?? PROGRESS.lookBack.slip, shapes: threat?.shapes ?? [] };
}

/** How good a story a good move is: a checkmate, a free piece, a take-back, then a move that built the plan. */
function shine(m: PlayedMove): number {
  if (m.mates) return 4;
  if (m.verdict === "gift") return 3;
  if (m.verdict !== "great" || !m.praise) return 0;
  return m.praise === CORE.tookBack ? 1 : 2;
}

/**
 * The moves that cost the most, in the order they were played (at most MAX_MOMENTS).
 * With no costly move: the player's best one. Empty if there is nothing to say.
 */
export function pickMoments(moves: readonly PlayedMove[]): Moment[] {
  const costly = moves
    .map((m, i) => ({ m, i, cost: costOf(m) }))
    .filter((x) => x.cost >= MIN_COST)
    .sort((a, b) => b.cost - a.cost)
    .slice(0, MAX_MOMENTS)
    .sort((a, b) => a.i - b.i);
  if (costly.length) return costly.map((x) => moment(x.m, "mistake"));
  // The latest of the best: closer to what the player still remembers.
  let best: PlayedMove | null = null;
  for (const m of moves) if (shine(m) > 0 && (!best || shine(m) >= shine(best))) best = m;
  return best ? [moment(best, "best")] : [];
}
