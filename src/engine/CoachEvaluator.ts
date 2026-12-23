// Grades every player move at full strength (SPEC §5, reworked in §12 round 2). The
// engine decides what is good chess; the node's predicates and the opening
// principles add the teaching layer on top.
//
// One MultiPV search on the position before the move gives the best score and,
// usually, the played move's score too. Only if the played move isn't among the
// top lines do we search it alone (`searchmoves`) at the same depth. The search of
// the position before the move is cached, so the controller can start it as soon
// as the bot has moved (for the pre-move hunts) and grading reuses it.
import { Chess, type Move, type PieceSymbol, type Square } from "chess.js";
import type { DrawableShape, HabitTrapMatch, OpeningNode, VoiceLine } from "../plugins/types.ts";
import { CORE, type PieceName } from "../lines/core.ts";
import { materialBalance, settledBalance } from "./material.ts";
import { principleNudge } from "./principles.ts";
import { isMateScore } from "./score.ts";
import { translateThreat } from "./ThreatTranslator.ts";
import type { Analysis, EngineLike, PvLine } from "./uci.ts";

export type Stage = "guided" | "recall" | "boss" | "free";

export type Verdict =
  /** Took material the opponent just gave away. */
  | "gift"
  /** Sound (and on plan in practice stages). */
  | "great"
  /** Sound but not our plan (practice stages only): gentle undo. */
  | "off-plan"
  /** A plan-breaking habit the engine also dislikes: undo in practice. */
  | "habit"
  /** Broke an opening principle (early queen, rim knight, same piece twice). */
  | "principle"
  /** Playable, nothing to say. */
  | "okay"
  /** Noticeably weaker than best, but nothing a player can see is lost: no undo. */
  | "slip"
  /** Loses material a player can see, or allows mate. */
  | "blunder"
  /** The opponent just took a piece, and the player didn't take back. */
  | "missed-recapture"
  /** The opponent left something hanging and the player didn't take it. */
  | "missed-gift"
  /** Mate in one was there. */
  | "missed-mate";

/** Verdicts that lose material: a take-back is offered in boss games. */
export const SERIOUS: Verdict[] = ["blunder", "missed-recapture"];

export const THRESHOLDS = {
  /** cp lost that still counts as a good move. */
  sound: 45,
  /** cp lost that counts as a slip (a calmer "there was a stronger move"). */
  slip: 95,
  /** cp lost that, with ≥ 2 pawns of material gone, makes a blunder. */
  blunder: 150,
  /** cp lost that is a blunder whatever the material says. */
  blunderAny: 300,
  /** Pawns of material that must be lost for a material blunder. */
  material: 2,
  /** If the player is still this far ahead after the move, it's never a blunder. */
  stillWinning: 400,
  /** cp lost allowed when grabbing a gift. */
  gift: 25,
  /** How much the opponent's last move must have dropped to count as a gift. */
  giftDrop: 120,
  /** cp lost that makes ignoring a recapture a miss. */
  recapture: 80,
  /** A node's calm choice (OpeningNode.isCalmChoice) counts as a good move only if it leaves the player no worse than this. */
  calmFloor: -60,
} as const;

/** Mate scores are clamped so "missed mate in 3 but still crushing" isn't 9000 cp lost. */
const CLAMP = 1500;
const clamp = (cp: number) => Math.max(-CLAMP, Math.min(CLAMP, cp));

export interface ClassifyInput {
  cpLoss: number;
  bestCp: number;
  playedCp: number;
  /** Pawns of material the played line ends up behind the best line (player's view). */
  materialDrop: number;
  isCapture: boolean;
  /** How much the opponent's previous move gave away, from the player's view (0 if unknown). */
  opponentDropCp: number;
  /** The best move wins ≥ 2 pawns of material the opponent just left hanging. */
  giftAvailable: boolean;
  mateInOne: boolean;
  playedMates: boolean;
  /** The opponent just captured, a sound recapture existed, and the player didn't recapture. */
  missedRecapture: boolean;
  habit: HabitTrapMatch | null;
  principle: VoiceLine | null;
  isTheme: boolean;
  /**
   * The node calls this plan move a calm choice (it passes up a line the opening does not teach):
   * it counts as sound unless it is a blunder-sized loss or leaves the player below the floor.
   */
  calm?: boolean;
  /** The app itself pointed at this move here (its arrow, a clue, the lesson's own line): never corrected. */
  advised?: boolean;
  /** cp the move is below the app's own advice here, when that is known. The coach never asks for more than its advice. */
  adviceLoss?: number;
  stage: Stage;
}

/** The decision table, pure so it can be tested without an engine. Order matters. */
export function classify(f: ClassifyInput): { verdict: Verdict; undo: boolean } {
  const practice = f.stage === "guided" || f.stage === "recall";
  const calm = !!f.calm && f.isTheme && f.cpLoss < THRESHOLDS.blunder && f.playedCp >= THRESHOLDS.calmFloor;
  const loss = calm ? Math.min(f.cpLoss, THRESHOLDS.sound) : f.cpLoss;
  if (f.playedMates) return { verdict: "great", undo: false };
  if (f.isCapture && f.opponentDropCp >= THRESHOLDS.giftDrop && loss <= THRESHOLDS.gift) return { verdict: "gift", undo: false };
  if (f.advised) return { verdict: "great", undo: false };
  const allowsMate = isMateScore(f.playedCp) && f.playedCp < 0 && !(isMateScore(f.bestCp) && f.bestCp < 0);
  if (allowsMate) return { verdict: "blunder", undo: practice };
  if (f.mateInOne) return { verdict: "missed-mate", undo: practice };
  if (f.missedRecapture && loss >= THRESHOLDS.recapture) return { verdict: "missed-recapture", undo: practice };
  if (f.giftAvailable && loss >= THRESHOLDS.giftDrop) return { verdict: "missed-gift", undo: practice };
  const stillWinning = clamp(f.playedCp) >= THRESHOLDS.stillWinning;
  const materialBlunder = f.materialDrop >= THRESHOLDS.material && loss >= THRESHOLDS.blunder;
  if (!stillWinning && (materialBlunder || loss >= THRESHOLDS.blunderAny)) return { verdict: "blunder", undo: practice };
  if (f.habit?.severity === "undo" && practice) return { verdict: "habit", undo: true };
  if (f.principle && !f.isTheme) return { verdict: "principle", undo: practice };
  if (practice && (!f.isTheme || f.habit?.severity === "nudge")) return { verdict: "off-plan", undo: true };
  // A plan move in practice is measured against the coach's own advice when that scores below the engine's best.
  const short = practice && f.adviceLoss !== undefined ? Math.min(loss, f.adviceLoss) : loss;
  if (short <= THRESHOLDS.sound) return { verdict: "great", undo: false };
  if (short >= THRESHOLDS.slip) return { verdict: "slip", undo: false };
  return { verdict: "okay", undo: false };
}

// --- cached analysis -------------------------------------------------------

export interface CoachSearch {
  depth?: number;
  movetime?: number;
  multiPV?: number;
}

const cache = new Map<string, Promise<Analysis>>();

/** The coach's MultiPV search of a position, shared by the pre-move hunts and grading. */
export function coachAnalysis(engine: EngineLike, fen: string, opts: CoachSearch = {}): Promise<Analysis> {
  const depth = opts.depth ?? 10;
  const movetime = opts.movetime ?? 1500;
  const multiPV = opts.multiPV ?? 6;
  const key = `${fen}|${depth}|${movetime}|${multiPV}`;
  let p = cache.get(key);
  if (!p) {
    p = engine.analyze(fen, { depth, movetime, multiPV });
    cache.set(key, p);
    void p.then((a) => a.aborted && cache.get(key) === p && cache.delete(key));
    while (cache.size > 8) cache.delete(cache.keys().next().value!);
  }
  return p;
}

const singles = new Map<string, Promise<Analysis>>();

/** The search of one move alone (a move outside the top lines), kept so advice and grading share it. */
function moveAnalysis(engine: EngineLike, fen: string, uci: string, depth: number, movetime: number, signal?: AbortSignal): Promise<Analysis> {
  const key = `${fen}|${uci}|${depth}|${movetime}`;
  let p = singles.get(key);
  if (!p) {
    p = engine.analyze(fen, { depth, movetime, multiPV: 1, searchMoves: [uci], signal });
    singles.set(key, p);
    void p.then((a) => a.aborted && singles.get(key) === p && singles.delete(key));
    while (singles.size > 8) singles.delete(singles.keys().next().value!);
  }
  return p;
}

// --- context ---------------------------------------------------------------

/** The opponent's last move, as far as recaptures care. */
export interface LastMove {
  to: Square;
  captured?: PieceSymbol;
}

const NAME: Record<PieceSymbol, PieceName | null> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: null };

/** Lines that take back on the square where the opponent just captured, and are sound. */
function soundRecaptures(fen: string, last: LastMove | undefined, lines: PvLine[]): PvLine[] {
  if (!last?.captured || !lines.length) return [];
  const best = lines[0].cp;
  return lines.filter((l) => l.uci.slice(2, 4) === last.to && best - l.cp <= THRESHOLDS.sound && !!new Chess(fen).move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: "q" }).captured);
}

/** Does the best line win ≥ 2 pawns of material that the opponent just left hanging? */
function giftIn(fen: string, best: PvLine | undefined, opponentDropCp: number): boolean {
  if (!best || opponentDropCp < THRESHOLDS.giftDrop) return false;
  const g = new Chess(fen);
  const player = g.turn();
  const first = g.move({ from: best.uci.slice(0, 2), to: best.uci.slice(2, 4), promotion: best.uci[4] ?? "q" });
  if (!first.captured) return false;
  return settledBalance(fen, best.pv, player) - materialBalance(new Chess(fen), player) >= THRESHOLDS.material;
}

const isMateInOne = (l: PvLine | undefined) => !!l && l.mate === 1;

// --- pre-move hunts -------------------------------------------------------

export type HuntKind = "mate" | "recapture" | "free";

export interface Hunt {
  kind: HuntKind;
  line: VoiceLine;
  /** Hint shapes (only the recapture hunt shows the answer, for Guided). */
  shapes: DrawableShape[];
  /** The move(s) that answer it. */
  answers: string[];
}

/**
 * Something the player should find before moving: a mate in one, a free piece, or (when
 * `withRecapture`) a piece to take back. Uses the cached analysis of `fen`.
 */
export function huntFor(fen: string, a: Analysis, opts: { prevPlayedCp?: number; last?: LastMove; withRecapture: boolean }): Hunt | null {
  const best = a.lines[0];
  if (!best || a.aborted) return null;
  if (isMateInOne(best)) return { kind: "mate", line: CORE.mateAsk, shapes: [], answers: a.lines.filter(isMateInOne).map((l) => l.uci) };
  if (opts.withRecapture) {
    const re = soundRecaptures(fen, opts.last, a.lines);
    const name = opts.last?.captured ? NAME[opts.last.captured] : null;
    if (re.length && name) {
      return { kind: "recapture", line: CORE.recapture[name], shapes: [{ orig: re[0].uci.slice(0, 2) as Square, dest: opts.last!.to, brush: "sapphire" }], answers: re.map((l) => l.uci) };
    }
  }
  const drop = opts.prevPlayedCp !== undefined ? best.cp - opts.prevPlayedCp : 0;
  if (giftIn(fen, best, drop)) return { kind: "free", line: CORE.freeAsk, shapes: [], answers: [best.uci] };
  return null;
}

// --- grading -------------------------------------------------------------

export interface GradeContext {
  node?: OpeningNode;
  stage: Stage;
  /** How much the opponent's last move gave away (player's view). Overrides `prevPlayedCp`. */
  opponentDropCp?: number;
  /** The player's score after their previous move. With this position's best score it tells how much the opponent's reply gave away. */
  prevPlayedCp?: number;
  /** The opponent's last move, for recaptures. */
  lastOpponentMove?: LastMove;
  /**
   * What the app points at in this position (game/advice.ts). A move from `moves` is graded
   * as a good move, and in practice stages a plan move only has to match `cp`.
   */
  advice?: { move: string | null; moves: readonly string[]; cp: number | null; shapes: DrawableShape[] };
}

export interface Grade {
  verdict: Verdict;
  /** Practice stages: take the move back automatically. */
  undo: boolean;
  /** Boss/free: loses material, so offer a take-back. */
  serious: boolean;
  cpLoss: number;
  /** Player's view, before the move. */
  bestCp: number;
  /** Player's view, after the move (as the engine expects play to go). */
  playedCp: number;
  bestUci: string | null;
  bestSan: string | null;
  /** The opponent's best reply to the player's move (shown, then rewound, after a blunder). */
  refutationUci: string | null;
  san: string;
  /** The coach's line for a mistake or a special moment (null for routine moves). */
  line: VoiceLine | null;
  /** Specific praise (gift, take-back, castling, the node's own praise). */
  praise: VoiceLine | null;
  /** Shown with the line. */
  shapes: DrawableShape[];
  /** Shown after an undo, until the player's next move. */
  afterShapes: DrawableShape[];
  habit: HabitTrapMatch | null;
  isTheme: boolean;
  /** The move gives checkmate. */
  mates: boolean;
  aborted: boolean;
}

export interface GradeOptions extends CoachSearch {
  signal?: AbortSignal;
}

function praiseFor(move: Move, before: Chess, afterGame: Chess, verdict: Verdict, ctx: GradeContext): VoiceLine | null {
  if (verdict === "gift") return CORE.gift;
  if (verdict !== "great") return null;
  if (ctx.lastOpponentMove?.captured && move.captured && move.to === ctx.lastOpponentMove.to) return CORE.tookBack;
  if (move.san.startsWith("O-O")) return CORE.castled;
  return ctx.node?.praise?.(new Chess(before.fen()), new Chess(afterGame.fen()), move.san) ?? null;
}

export async function gradeMove(engine: EngineLike, fenBefore: string, uci: string, ctx: GradeContext, opts: GradeOptions = {}): Promise<Grade> {
  const before = new Chess(fenBefore);
  const game = new Chess(fenBefore);
  const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? "q" });
  const fenAfter = game.fen();
  const node = ctx.node;
  const habit = node?.detectHabitTrap?.(new Chess(fenBefore), new Chess(fenAfter), move.san) ?? null;
  const isTheme = node?.isThemeMove ? node.isThemeMove(new Chess(fenBefore), new Chess(fenAfter), move.san) : true;
  const mates = game.isCheckmate();
  const base = { bestUci: null, bestSan: null, refutationUci: null, san: move.san, line: null, praise: null, shapes: [], afterShapes: [], habit, isTheme, mates };

  if (mates) return { ...base, verdict: "great", undo: false, serious: false, cpLoss: 0, bestCp: 0, playedCp: 0, aborted: false };

  const depth = opts.depth ?? 10;
  const movetime = opts.movetime ?? 1500;
  const a = await coachAnalysis(engine, fenBefore, { depth, movetime, multiPV: opts.multiPV ?? 6 });
  let played: PvLine | undefined = a.lines.find((l) => l.uci === move.lan);
  let aborted = a.aborted;
  if (!played && !aborted) {
    const b = await moveAnalysis(engine, fenBefore, move.lan, depth, movetime, opts.signal);
    played = b.lines[0];
    aborted = b.aborted;
  }
  const best = a.lines[0];
  if (!best || !played || aborted) return { ...base, verdict: "okay", undo: false, serious: false, cpLoss: 0, bestCp: 0, playedCp: 0, aborted: true };

  const player = before.turn();
  const cpLoss = Math.max(0, clamp(best.cp) - clamp(played.cp));
  const opponentDropCp = ctx.opponentDropCp ?? (ctx.prevPlayedCp !== undefined ? best.cp - ctx.prevPlayedCp : 0);
  const materialDrop = settledBalance(fenBefore, best.pv, player) - settledBalance(fenBefore, played.pv, player);
  const recaptures = soundRecaptures(fenBefore, ctx.lastOpponentMove, a.lines);
  const recaptured = !!move.captured && move.to === ctx.lastOpponentMove?.to;
  const giftAvailable = giftIn(fenBefore, best, opponentDropCp);
  const principle = principleNudge(before, move);
  const advice = ctx.advice;
  const advised = !!advice?.moves.includes(move.lan);

  const { verdict, undo } = classify({
    cpLoss,
    bestCp: best.cp,
    playedCp: played.cp,
    materialDrop,
    isCapture: !!move.captured,
    opponentDropCp,
    giftAvailable: giftAvailable && !(move.captured && move.lan === best.uci),
    mateInOne: isMateInOne(best),
    playedMates: false,
    missedRecapture: recaptures.length > 0 && !recaptured,
    habit,
    principle,
    isTheme,
    calm: isTheme && !!node?.isCalmChoice?.(new Chess(fenBefore), move.san),
    advised,
    adviceLoss: advice && advice.cp !== null ? Math.max(0, clamp(advice.cp) - clamp(played.cp)) : undefined,
    stage: ctx.stage,
  });

  const refutationUci = played.pv[1] ?? null;
  const bestMove = new Chess(fenBefore).move({ from: best.uci.slice(0, 2), to: best.uci.slice(2, 4), promotion: best.uci[4] ?? "q" });
  let line: VoiceLine | null = null;
  let shapes: DrawableShape[] = [];
  let afterShapes: DrawableShape[] = [];
  switch (verdict) {
    case "gift":
    case "great":
      shapes = [{ orig: move.to, brush: "emerald" }];
      break;
    case "blunder": {
      if (refutationUci) {
        const t = translateThreat(fenAfter, refutationUci, -played.cp);
        line = t.line;
        shapes = t.shapes;
        // After the rewind: where the trouble came from, and the square that was unsafe.
        afterShapes = t.shapes.filter((sh) => sh.dest || sh.orig === move.to);
      } else line = CORE.retry;
      break;
    }
    case "missed-recapture": {
      const name = ctx.lastOpponentMove?.captured ? NAME[ctx.lastOpponentMove.captured] : null;
      line = name ? CORE.recapture[name] : CORE.retry;
      afterShapes = recaptures.slice(0, 1).map((l) => ({ orig: l.uci.slice(0, 2) as Square, dest: l.uci.slice(2, 4) as Square, brush: "gold" as const }));
      break;
    }
    case "missed-gift":
      line = CORE.freeMissed;
      afterShapes = [{ orig: bestMove.to, brush: "gold" }];
      break;
    case "missed-mate":
      line = CORE.mateMissed;
      afterShapes = [{ orig: bestMove.from, brush: "gold" }];
      break;
    case "habit":
      line = habit;
      shapes = habit?.shapes ?? [];
      afterShapes = shapes.filter((sh) => sh.brush !== "crimson");
      break;
    case "principle":
      line = principle;
      break;
    case "off-plan":
      if (habit) {
        line = habit;
        shapes = habit.shapes;
        afterShapes = shapes.filter((sh) => sh.brush !== "crimson");
      } else {
        line = cpLoss <= THRESHOLDS.sound ? CORE.offPlan : CORE.offPlanWeak;
        // "Try this one": always the move the app stands behind here.
        if (!advice) afterShapes = node?.guidedHintShapes?.(new Chess(fenBefore)) ?? [];
        else if (advice.shapes.length) afterShapes = advice.shapes;
        else if (advice.move) afterShapes = [{ orig: advice.move.slice(0, 2) as Square, dest: advice.move.slice(2, 4) as Square, brush: "sapphire" }];
      }
      break;
    case "slip":
      line = ctx.stage === "guided" || ctx.stage === "recall" ? CORE.slip : null;
      break;
    case "okay":
      break;
  }
  if (habit && line !== habit && verdict !== "blunder") {
    // Keep the habit visible in boss games without stopping play.
    shapes = [...shapes, ...habit.shapes];
  }
  return {
    verdict,
    undo,
    serious: SERIOUS.includes(verdict),
    cpLoss,
    bestCp: best.cp,
    playedCp: played.cp,
    bestUci: best.uci,
    bestSan: bestMove.san,
    refutationUci,
    san: move.san,
    line,
    praise: praiseFor(move, before, game, verdict, ctx),
    shapes,
    afterShapes,
    habit,
    isTheme,
    mates: false,
    aborted: false,
  };
}
