// Clues when stuck (SPEC §12, round 3): a two-step ladder everywhere the player has
// to find a move. Step 1 makes one piece glow; step 2 draws the whole move. The
// ladder climbs when the player waits (idle timer), after wrong tries at the same
// position, or one step per tap of the lightbulb. Pure choosing logic lives here;
// the lesson controller and the review/puzzle boards run the timers.

import { Chess, type Square } from "chess.js";
import { THRESHOLDS } from "../engine/CoachEvaluator.ts";
import type { Danger } from "../engine/threats.ts";
import type { Analysis } from "../engine/uci.ts";
import { PROGRESS } from "../lines/progress.ts";
import type { DrawableShape, OpeningNode, VoiceLine } from "../plugins/types.ts";

export type ClueStep = 0 | 1 | 2;

export interface Clue {
  /** Step 1 glows this square. */
  piece: Square;
  /** Step 2 adds these shapes (the move arrow, or the attackers' arrows). */
  more: DrawableShape[];
  /** The move the clue points at, if it is a move. */
  uci?: string;
}

export const NO_SHAPES: DrawableShape[] = [];

/**
 * The move a clue points at: the best-ranked sound theme move (within
 * THRESHOLDS.sound of the engine's best) when the node has a plan, else the
 * engine's best. A mate is always the engine's best.
 */
export function clueMove(fen: string, a: Analysis, isTheme?: OpeningNode["isThemeMove"]): string | null {
  if (a.aborted && !a.lines.length) return null;
  const best = a.lines[0];
  if (!best) return null;
  if (!isTheme || (best.mate !== null && best.mate > 0)) return best.uci;
  const ranked = [...a.lines].sort((x, y) => y.cp - x.cp);
  for (const l of ranked) {
    if (best.cp - l.cp > THRESHOLDS.sound) break;
    const after = new Chess(fen);
    let san: string;
    try {
      san = after.move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: l.uci[4] ?? "q" }).san;
    } catch {
      continue;
    }
    if (isTheme(new Chess(fen), after, san)) return l.uci;
  }
  return best.uci;
}

/** A clue for a move: the piece to move glows, then the arrow. */
export function moveClue(uci: string): Clue {
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  return { piece: from, more: [{ orig: from, dest: to, brush: "emerald" }], uci };
}

/** Threat Check: the piece in danger glows, then its attackers' arrows. */
export function threatClue(dangers: Danger[]): Clue | null {
  const first = dangers[0];
  if (!first) return null;
  return { piece: first.square, more: first.attackers.map((a) => ({ orig: a, dest: first.square, brush: "crimson" as const })) };
}

/** What the board shows at each step. */
export function clueShapes(c: Clue | null, step: ClueStep): DrawableShape[] {
  if (!c || step === 0) return NO_SHAPES;
  const glow: DrawableShape = { orig: c.piece, brush: "gold" };
  return step === 1 ? [glow] : [glow, ...c.more];
}

/** The step wrong tries at one position earn: `after` tries → step 1, one more → step 2. */
export function wrongStep(wrong: number, after: number): ClueStep {
  if (wrong >= after + 1) return 2;
  if (wrong >= after) return 1;
  return 0;
}

let said = 0;
/** The coach's line for a step (rotates through PROGRESS.clue1 / clue2). */
export function clueLine(step: 1 | 2): VoiceLine {
  const list = step === 1 ? PROGRESS.clue1 : PROGRESS.clue2;
  return list[said++ % list.length];
}

/** Test-only: `?clueMs=1500` shortens both clue timers. */
export function clueMsFromUrl(): number | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("clueMs");
  return v !== null && /^\d+$/.test(v) ? Number(v) : null;
}
