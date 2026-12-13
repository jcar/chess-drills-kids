// Grades every kid move at full strength (SPEC §5). The engine decides what is
// good chess; the node's predicates only add the teaching layer on top.
//
// One MultiPV search on the position before the move gives the best score and,
// usually, the played move's score too. Only if the played move isn't among the
// top lines do we search it alone (`searchmoves`) at the same depth.

import { Chess } from "chess.js";
import type { DrawableShape, HabitTrapMatch, OpeningNode, VoiceLine } from "../plugins/types.ts";
import { CORE } from "../lines/core.ts";
import { isMateScore } from "./score.ts";
import { translateThreat } from "./ThreatTranslator.ts";
import type { EngineLike, PvLine } from "./uci.ts";

export type Stage = "guided" | "recall" | "boss" | "free";

export type Verdict =
  /** Took material the opponent just gave away. */
  | "gift"
  /** Loses material or allows mate: arrow + line + undo. */
  | "blunder"
  /** A plan-breaking habit the engine also dislikes: undo. */
  | "habit"
  /** Sound and on plan. */
  | "great"
  /** Sound but not our plan (practice stages only): gentle undo. */
  | "off-plan"
  /** Playable but not great: no fuss. */
  | "okay";

export const THRESHOLDS = {
  /** cp lost that counts as a blunder. */
  blunder: 95,
  /** cp lost that still counts as a good move. */
  sound: 45,
  /** cp lost allowed when grabbing a gift. */
  gift: 25,
  /** How much the opponent's last move must have dropped to count as a gift. */
  giftDrop: 120,
} as const;

export interface ClassifyInput {
  cpLoss: number;
  bestCp: number;
  playedCp: number;
  isCapture: boolean;
  /** How much the opponent's previous move gave away, from the kid's view (0 if unknown). */
  opponentDropCp: number;
  habit: HabitTrapMatch | null;
  isTheme: boolean;
  stage: Stage;
}

/** The decision table, pure so it can be tested without an engine. Order matters. */
export function classify(f: ClassifyInput): { verdict: Verdict; undo: boolean } {
  const practice = f.stage === "guided" || f.stage === "recall";
  if (f.isCapture && f.opponentDropCp >= THRESHOLDS.giftDrop && f.cpLoss <= THRESHOLDS.gift) return { verdict: "gift", undo: false };
  const allowsMate = isMateScore(f.playedCp) && f.playedCp < 0 && !(isMateScore(f.bestCp) && f.bestCp < 0);
  if (f.cpLoss >= THRESHOLDS.blunder || allowsMate) return { verdict: "blunder", undo: true };
  if (f.habit?.severity === "undo" && f.stage !== "boss" && f.stage !== "free") return { verdict: "habit", undo: true };
  if (f.cpLoss <= THRESHOLDS.sound) {
    if (practice && (f.habit?.severity === "nudge" || !f.isTheme)) return { verdict: "off-plan", undo: true };
    return { verdict: "great", undo: false };
  }
  return { verdict: "okay", undo: false };
}

export interface GradeContext {
  node?: OpeningNode;
  stage: Stage;
  /** How much the opponent's last move gave away (kid's view). Overrides `prevPlayedCp`. */
  opponentDropCp?: number;
  /** The kid's score after their previous move. With this position's best score it tells how much the opponent's reply gave away. */
  prevPlayedCp?: number;
}

export interface Grade {
  verdict: Verdict;
  undo: boolean;
  cpLoss: number;
  /** Kid's view, before the move. */
  bestCp: number;
  /** Kid's view, after the move (as the engine expects play to go). */
  playedCp: number;
  bestUci: string | null;
  /** The opponent's best reply to the kid's move. */
  refutationUci: string | null;
  san: string;
  line: VoiceLine | null;
  shapes: DrawableShape[];
  habit: HabitTrapMatch | null;
  isTheme: boolean;
  aborted: boolean;
}

export interface GradeOptions {
  depth?: number;
  movetime?: number;
  multiPV?: number;
  signal?: AbortSignal;
}

let greatIndex = 0;

export async function gradeMove(engine: EngineLike, fenBefore: string, uci: string, ctx: GradeContext, opts: GradeOptions = {}): Promise<Grade> {
  const depth = opts.depth ?? 10;
  const movetime = opts.movetime ?? 1500;
  const game = new Chess(fenBefore);
  const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? "q" });
  const fenAfter = game.fen();

  const a = await engine.analyze(fenBefore, { depth, movetime, multiPV: opts.multiPV ?? 6, signal: opts.signal });
  let played: PvLine | undefined = a.lines.find((l) => l.uci === move.lan);
  let aborted = a.aborted;
  if (!played && !aborted) {
    const b = await engine.analyze(fenBefore, { depth, movetime, multiPV: 1, searchMoves: [move.lan], signal: opts.signal });
    played = b.lines[0];
    aborted = b.aborted;
  }
  const best = a.lines[0];
  const node = ctx.node;
  const habit = node?.detectHabitTrap?.(new Chess(fenBefore), new Chess(fenAfter), move.san) ?? null;
  const isTheme = node?.isThemeMove ? node.isThemeMove(new Chess(fenBefore), new Chess(fenAfter), move.san) : true;

  if (!best || !played || aborted) {
    return { verdict: "okay", undo: false, cpLoss: 0, bestCp: 0, playedCp: 0, bestUci: null, refutationUci: null, san: move.san, line: null, shapes: [], habit, isTheme, aborted: true };
  }

  const cpLoss = Math.max(0, best.cp - played.cp);
  const opponentDropCp = ctx.opponentDropCp ?? (ctx.prevPlayedCp !== undefined ? best.cp - ctx.prevPlayedCp : 0);
  const { verdict, undo } = classify({
    cpLoss,
    bestCp: best.cp,
    playedCp: played.cp,
    isCapture: !!move.captured,
    opponentDropCp,
    habit,
    isTheme,
    stage: ctx.stage,
  });
  const refutationUci = played.pv[1] ?? null;

  let line: VoiceLine | null = null;
  let shapes: DrawableShape[] = [];
  switch (verdict) {
    case "gift":
      line = CORE.gift;
      shapes = [{ orig: move.to, brush: "emerald" }];
      break;
    case "blunder": {
      if (refutationUci) {
        const t = translateThreat(fenAfter, refutationUci, -played.cp);
        line = t.line;
        shapes = t.shapes;
      } else line = CORE.retry;
      break;
    }
    case "habit":
      line = habit;
      shapes = habit?.shapes ?? [];
      break;
    case "great":
      line = CORE.great[greatIndex++ % CORE.great.length];
      shapes = [{ orig: move.to, brush: "emerald" }];
      break;
    case "off-plan":
      if (habit) {
        line = habit;
        shapes = habit.shapes;
      } else {
        line = CORE.offPlan;
        shapes = node?.guidedHintShapes?.(new Chess(fenBefore)) ?? [];
      }
      break;
    case "okay":
      break;
  }
  if (habit && line !== habit && verdict !== "blunder") {
    // Keep the habit visible in boss games without stopping play.
    shapes = [...shapes, ...habit.shapes];
  }
  return { verdict, undo, cpLoss, bestCp: best.cp, playedCp: played.cp, bestUci: best.uci, refutationUci, san: move.san, line, shapes, habit, isTheme, aborted: false };
}
