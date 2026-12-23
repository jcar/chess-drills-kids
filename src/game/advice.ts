// One answer to "what should the player do here?" (SPEC §12, round 9).
//
// The Guided arrow, the clue ladder, "try this one" after an undo and the grader all
// read this, so they cannot disagree: a move the app points at is always graded as a
// good move, and the coach never asks for more than its own advice.
//
// The lesson's own hint is the advice when it holds up: on the lesson's engine-checked
// lines it always does (those were checked deeper than the app can search), and
// anywhere else the app's engine must agree it is no mistake. When the hint does not
// hold up (the opponent left the book and the usual move now loses something), the
// advice falls back to the best sound plan move, then the best sound move.

import { Chess, type Move, type Square } from "chess.js";
import { epd, moveFromUci, sanList } from "../chess/position.ts";
import { coachAnalysis, gradeMove, huntFor, SERIOUS, THRESHOLDS, type CoachSearch, type Hunt, type LastMove, type Stage, type Verdict } from "../engine/CoachEvaluator.ts";
import { principleNudge } from "../engine/principles.ts";
import type { Analysis, EngineLike } from "../engine/uci.ts";
import type { DrawableShape, OpeningNode, VoiceLine } from "../plugins/types.ts";
import { boardReason } from "./reasons.ts";

export interface Advice {
  fen: string;
  /** The move the app points at here: clues, and "try this one" after an undo. */
  move: string | null;
  /** Every move here the coach stands behind. Playing one is never corrected. */
  moves: string[];
  /** The engine's score for `move` (player's view), when known. */
  cp: number | null;
  /** Drawn in Guided: the lesson's own hint when that is the advice, else an arrow for `move` (none while the player hunts). */
  shapes: DrawableShape[];
  /** Something to find first: a checkmate, a free piece, a piece to take back. */
  hunt: Hunt | null;
  /** Why `move` (the "Why?" button): a lesson's own words, else what the board shows. */
  why: VoiceLine | null;
  /** The engine was interrupted: ask again rather than keep this. */
  aborted: boolean;
}

export interface AdviceContext {
  stage: Stage;
  /** The player's score after their previous move (tells how much the opponent's reply gave away). */
  prevPlayedCp?: number;
  /** The opponent's last move, for recaptures. */
  last?: LastMove;
  /** The opening's other lessons: "Why?" may borrow what they say about the same move. */
  siblings?: readonly OpeningNode[];
}

/** Verdicts that mean the move really is a mistake, whoever suggested it. */
const MISTAKES: Verdict[] = [...SERIOUS, "missed-gift", "missed-mate"];

const NONE: DrawableShape[] = [];

// --- the lesson's book ------------------------------------------------------

const books = new WeakMap<OpeningNode, Map<string, Set<string>>>();

/** Position → the player's moves there in the node's engine-checked lines. */
function bookOf(node: OpeningNode): Map<string, Set<string>> {
  let book = books.get(node);
  if (book) return book;
  book = new Map();
  for (const line of node.engineCheckedLines) {
    const game = new Chess(node.startingFen);
    for (const san of sanList(line)) {
      const key = epd(game.fen());
      let mv: Move;
      try {
        mv = game.move(san);
      } catch {
        break;
      }
      const set = book.get(key) ?? new Set<string>();
      set.add(mv.lan);
      book.set(key, set);
    }
  }
  books.set(node, book);
  return book;
}

const taught = new WeakMap<OpeningNode, Map<string, { uci: string; voice?: VoiceLine }>>();

/** Position → the move the lesson's Watch stage plays there, and what the coach says with it. */
function watchOf(node: OpeningNode): Map<string, { uci: string; voice?: VoiceLine }> {
  let watch = taught.get(node);
  if (watch) return watch;
  watch = new Map();
  const game = new Chess(node.startingFen);
  for (const step of node.blueprintSteps) {
    const key = epd(game.fen());
    watch.set(key, { uci: game.move(step.moveSan).lan, voice: step.voice });
  }
  taught.set(node, watch);
  return watch;
}

/**
 * Why this move, from the lines the lesson already has: what the coach said when the
 * Watch stage played it in this very position, else the lesson's praise for it (which
 * looks at the position too, so it is true here). Then the same from the opening's other
 * lessons. Null if none of them has anything to say about it.
 */
export function reasonFor(node: OpeningNode | undefined, fen: string, uci: string, siblings: readonly OpeningNode[] = []): VoiceLine | null {
  if (!node) return null;
  for (const n of [node, ...siblings.filter((s) => s !== node)]) {
    const line = reasonIn(n, fen, uci);
    if (line) return line;
  }
  return null;
}

function reasonIn(node: OpeningNode, fen: string, uci: string): VoiceLine | null {
  const here = watchOf(node).get(epd(fen));
  if (here?.uci === uci && here.voice) return here.voice;
  const mv = moveFromUci(fen, uci);
  const praise = mv && node.praise?.(new Chess(fen), new Chess(mv.after), mv.san);
  return praise || null;
}

/** Is this move one the lesson's checked lines play in this position? */
export function isBookMove(node: OpeningNode | undefined, fen: string, uci: string): boolean {
  return !!node && !!bookOf(node).get(epd(fen))?.has(uci);
}

/** The node's hint here: its shapes and the legal moves its arrows point at. */
function hintAt(node: OpeningNode | undefined, fen: string): { shapes: DrawableShape[]; moves: string[] } {
  const shapes = node?.guidedHintShapes?.(new Chess(fen)) ?? NONE;
  if (!shapes.length) return { shapes: NONE, moves: [] };
  const legal = new Map(new Chess(fen).moves({ verbose: true }).map((m) => [m.from + m.to, m.lan]));
  const moves = shapes.flatMap((s) => (s.dest && legal.has(s.orig + s.dest) ? [legal.get(s.orig + s.dest)!] : []));
  return { shapes, moves: [...new Set(moves)] };
}

/**
 * The hint to draw before the engine has looked: only when it is a move from the
 * lesson's own checked lines, which needs no second opinion. Null anywhere else.
 */
export function bookHint(node: OpeningNode, fen: string): DrawableShape[] | null {
  const hint = hintAt(node, fen);
  return hint.moves.length && hint.moves.every((uci) => isBookMove(node, fen, uci)) ? hint.shapes : null;
}

// --- the fallback -----------------------------------------------------------

/**
 * The best move to point at from the engine's list: the best-ranked sound plan move
 * (within THRESHOLDS.sound of the best), then the best sound move that breaks no habit
 * or opening principle, then the engine's best. A mate is always the engine's best.
 */
export function pickMove(fen: string, a: Analysis, node?: OpeningNode): string | null {
  const best = a.lines[0];
  if (!best) return null;
  if (best.mate !== null && best.mate > 0) return best.uci;
  const sound = [...a.lines]
    .sort((x, y) => y.cp - x.cp)
    .filter((l) => best.cp - l.cp <= THRESHOLDS.sound)
    .flatMap((l) => {
      const mv = moveFromUci(fen, l.uci);
      if (!mv) return [];
      const before = new Chess(fen);
      const after = new Chess(mv.after);
      const theme = node?.isThemeMove ? node.isThemeMove(new Chess(fen), after, mv.san) : true;
      const habit = !!node?.detectHabitTrap?.(new Chess(fen), new Chess(mv.after), mv.san);
      return [{ uci: l.uci, theme, clean: !habit && !principleNudge(before, mv) }];
    });
  return (sound.find((m) => m.theme && m.clean) ?? sound.find((m) => m.clean) ?? sound.find((m) => m.theme))?.uci ?? best.uci;
}

const arrowFor = (uci: string, brush: DrawableShape["brush"]): DrawableShape[] => [{ orig: uci.slice(0, 2) as Square, dest: uci.slice(2, 4) as Square, brush }];

// --- the advice -------------------------------------------------------------

export async function advise(engine: EngineLike, fen: string, node: OpeningNode | undefined, ctx: AdviceContext, opts: CoachSearch = {}): Promise<Advice> {
  const a = await coachAnalysis(engine, fen, opts);
  const practice = ctx.stage === "guided" || ctx.stage === "recall";
  // Boss games and free play have no arrows: the hint matters only where the lesson is being practiced.
  const hint = practice ? hintAt(node, fen) : { shapes: NONE, moves: [] };
  if (a.aborted || !a.lines.length) {
    const book = hint.moves.filter((uci) => isBookMove(node, fen, uci));
    return { fen, move: book[0] ?? null, moves: book, cp: null, shapes: book.length ? hint.shapes : NONE, hunt: null, why: null, aborted: true };
  }

  // Which of the lesson's hinted moves hold up here?
  const kept: { uci: string; cp: number | null }[] = [];
  let aborted = false;
  for (const uci of hint.moves) {
    const line = a.lines.find((l) => l.uci === uci);
    if (isBookMove(node, fen, uci)) {
      kept.push({ uci, cp: line?.cp ?? null });
      continue;
    }
    const g = await gradeMove(engine, fen, uci, { node, stage: ctx.stage, prevPlayedCp: ctx.prevPlayedCp, lastOpponentMove: ctx.last }, opts);
    if (g.aborted) aborted = true;
    // "great" also covers a node's calm choice, which is allowed to score below a slip.
    else if (!MISTAKES.includes(g.verdict) && (g.cpLoss < THRESHOLDS.slip || g.verdict === "great")) kept.push({ uci, cp: g.playedCp });
  }

  // The prompt the player hears ("take it back" only where the lesson shows moves)…
  let hunt = huntFor(fen, a, { prevPlayedCp: ctx.prevPlayedCp, last: ctx.last, withRecapture: ctx.stage === "guided" });
  // …and what a clue points at, which always knows about a piece to take back.
  const answers = (hunt ?? huntFor(fen, a, { prevPlayedCp: ctx.prevPlayedCp, last: ctx.last, withRecapture: true }))?.answers ?? [];

  const cpOf = (uci: string) => kept.find((k) => k.uci === uci)?.cp ?? a.lines.find((l) => l.uci === uci)?.cp ?? null;
  const keptAnswer = kept.find((k) => answers.includes(k.uci));
  let move: string | null;
  let shapes: DrawableShape[] = NONE;
  if (answers.length) {
    // The lesson's own way of answering it, when it has one; else the player finds it.
    move = keptAnswer?.uci ?? answers[0];
    if (keptAnswer) shapes = hint.shapes;
    if (hunt?.kind === "recapture" && keptAnswer) hunt = { ...hunt, shapes: arrowFor(keptAnswer.uci, "sapphire") };
  } else if (kept.length) {
    move = kept[0].uci;
    shapes = kept.length === hint.moves.length ? hint.shapes : arrowFor(move, hint.shapes.find((s) => s.dest)?.brush ?? "sapphire");
  } else {
    move = pickMove(fen, a, node);
    // The lesson would have drawn an arrow here: draw the one that works instead.
    if (move && hint.moves.length) shapes = arrowFor(move, hint.shapes.find((s) => s.dest)?.brush ?? "sapphire");
  }
  // What Watch just showed is always right to play, too.
  const watched = practice && node ? watchOf(node).get(epd(fen))?.uci : undefined;
  const moves = [...new Set([...(move ? [move] : []), ...kept.map((k) => k.uci), ...answers, ...(watched ? [watched] : [])])];
  return { fen, move, moves, cp: move ? cpOf(move) : null, shapes, hunt, why: move ? (reasonFor(node, fen, move, ctx.siblings) ?? boardReason(fen, move, ctx.last)) : null, aborted };
}
