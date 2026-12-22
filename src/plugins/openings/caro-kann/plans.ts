// Caro-Kann 2.8–2.9: what now? Plans for after the shield is built (the player is Black).
// A plan is a short list of steps, each tied by its `when` to the kind of position the
// engine checked it in (depth 14–16; the findings are next to each node in index.ts).
// Where no step fits, any sound move is fine: these positions have several good moves,
// and the engine grades. Pure chess.js geometry: no engine, no mutation of what is passed in.

import { Chess, type Move, type Square } from "chess.js";
import type { DrawableShape, MilestoneCheckResult, OpeningNode, VoiceLine } from "../../types.ts";
import { replay } from "../../../chess/position.ts";
import { piecesInDanger } from "../../../engine/threats.ts";
import { PIECE_VALUE } from "../../../engine/score.ts";
import { LINES } from "./predicates.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `caro-kann.${voiceId}`, voiceText });

/** Lines the plan steps say (praise; the blueprints reuse them). */
export const PLAN_LINES = {
  // 2.8 Poke the Chain
  knightPushes: v("praise.knight-pushes", "Knight out! It pushes on the bottom pawn of their chain."),
  swapBottom: v("praise.swap-bottom", "Swap pawns! That opens a road for your rook."),
  bishopTakesBack: v("praise.bishop-takes-back", "Take back with your bishop. It comes out too!"),
  knightAround: v("praise.knight-around", "This knight goes the long way around."),
  secondKnight: v("praise.second-knight", "Two knights hit one pawn! They have to keep guarding it."),
  knightSwap: v("praise.knight-swap", "Chased? Your knight hops over and offers a swap."),
  rookRoad: v("praise.rook-road", "Rook to the open road!"),
  // 2.9 The Open Road
  walkAround: v("praise.walk-around", "Your bishop walks around to meet their best bishop."),
  offerSwap: v("praise.offer-swap", "Offer a swap! Their best bishop was aiming at your king."),
  bestBishopGone: v("praise.best-bishop-gone", "Their best bishop is gone. Your king can relax!"),
  towardMiddle: v("praise.toward-middle", "Take back with the side pawn, toward the middle."),
  makeRoom: v("praise.make-room", "Step up one. The second rook is coming!"),
  twoRooks: v("praise.two-rooks", "Two rooks on one road. Double power!"),
} satisfies Record<string, VoiceLine>;

// --- small helpers -------------------------------------------------------------

const has = (chess: Chess, sq: Square, color: "w" | "b", type: string) => {
  const p = chess.get(sq);
  return !!p && p.color === color && p.type === type;
};
const price = (type: string | undefined) => (type ? (PIECE_VALUE[type] ?? 0) : 0);

/** A small memo for pure functions of a FEN: hints, praise and "our plan" ask the same questions. */
function memo<T>(fn: (key: string) => T): (key: string) => T {
  const cache = new Map<string, T>();
  return (key) => {
    if (cache.has(key)) return cache.get(key)!;
    if (cache.size > 2000) cache.clear();
    const value = fn(key);
    cache.set(key, value);
    return value;
  };
}

const movesAt = memo((fen) => new Chess(fen).moves({ verbose: true }));
const dangersAt = memo((key) => piecesInDanger(key.slice(2), key[0] as "w" | "b"));
/** piecesInDanger, memoized (the result is shared: don't mutate it). */
const dangers = (chess: Chess, color: "w" | "b") => dangersAt(`${color}|${chess.fen()}`);
const dangerValue = (chess: Chess) => dangers(chess, "b").reduce((s, d) => s + price(d.piece), 0);

/** Black's material minus White's, in pawns. Below zero mid-trade: a take-back is due. */
function material(chess: Chess): number {
  let sum = 0;
  for (const row of chess.board()) for (const p of row) if (p) sum += (p.color === "b" ? 1 : -1) * price(p.type);
  return sum;
}

const legalFrom = (chess: Chess, from: Square, to: Square): Move | undefined => movesAt(chess.fen()).find((m) => m.from === from && m.to === to && (!m.promotion || m.promotion === "q"));

const played = memo((key) => {
  const [san, fen] = [key.slice(0, key.indexOf("|")), key.slice(key.indexOf("|") + 1)];
  const g = new Chess(fen);
  g.move(san);
  return g;
});
/** The position after `m` (shared: don't mutate it). */
const afterMove = (chess: Chess, m: Move) => played(`${m.san}|${chess.fen()}`);

const fairTrade = (m: Move) => !!m.captured && price(m.captured) >= price(m.piece);
/** The move leaves the moved piece safe and nothing else newly in danger. A fair trade may be taken back. */
function safe(chess: Chess, m: Move): boolean {
  const was = new Set(dangers(chess, "b").map((d) => d.square));
  return !dangers(afterMove(chess, m), "b").some((d) => (d.square === m.to ? !fairTrade(m) : !was.has(d.square)));
}
/** What is still hanging after `m` (a piece that made a fair trade doesn't count: it may be taken back). */
const leftHanging = (chess: Chess, m: Move) =>
  dangers(afterMove(chess, m), "b")
    .filter((d) => !(d.square === m.to && fairTrade(m)))
    .reduce((s, d) => s + price(d.piece), 0);

/** The biggest piece still hanging after `m` (as leftHanging counts them). */
const biggestLeft = (chess: Chess, m: Move) =>
  Math.max(
    0,
    ...dangers(afterMove(chess, m), "b")
      .filter((d) => !(d.square === m.to && fairTrade(m)))
      .map((d) => price(d.piece)),
  );

// --- the plan engine -----------------------------------------------------------

/** A plan step: a move by its squares, offered only `when` it fits, and the line that praises it (null: a chime). */
export interface PlanStep {
  /** The piece that makes the move (another piece standing on `from` is not this step). */
  piece: "p" | "n" | "b" | "r" | "q" | "k";
  from: Square;
  to: Square;
  when: (chess: Chess) => boolean;
  line: VoiceLine | null;
  /** A pawn swap the plan asks for: a plan move like the building moves, not the one right way to take back. */
  swap?: true;
}

interface Fit {
  move: Move;
  step: PlanStep;
}

/** What a capture wins once both sides have traded on its square, cheapest taker first. */
function tradeGain(chess: Chess, m: Move, depth = 0): number {
  const next = afterMove(chess, m);
  const back = depth > 6 ? [] : movesAt(next.fen()).filter((r) => r.to === m.to && r.captured);
  if (!back.length) return price(m.captured);
  const cheapest = [...back].sort((a, b) => price(a.piece) - price(b.piece))[0];
  return price(m.captured) - Math.max(0, tradeGain(next, cheapest, depth + 1));
}

/**
 * What they win right after taking back on the square of `m`: all of ours in danger
 * then, less the one piece we can save (a pawn that takes back and forks two pieces).
 */
function forkedAfter(chess: Chess, m: Move): number {
  const next = afterMove(chess, m);
  const back = movesAt(next.fen())
    .filter((r) => r.to === m.to && r.captured)
    .sort((a, b) => price(a.piece) - price(b.piece))[0];
  if (!back) return 0;
  const hit = dangers(afterMove(next, back), "b").map((d) => price(d.piece));
  return hit.reduce((s, x) => s + x, 0) - Math.max(0, ...hit);
}

/** Something of theirs is simply free: taking it wins material, and more than it leaves hanging of ours. */
function freeCaptures(chess: Chess): Move[] {
  const loose = new Map(dangers(chess, "w").map((d) => [d.square, price(d.piece)]));
  const gain = (m: Move) => tradeGain(chess, m);
  const elsewhere = (m: Move) =>
    dangers(afterMove(chess, m), "b")
      .filter((d) => d.square !== m.to)
      .reduce((s, d) => s + price(d.piece), 0);
  const net = (m: Move) => gain(m) - elsewhere(m);
  return movesAt(chess.fen())
    .filter((m) => m.captured && (loose.has(m.to) || m.piece === "p") && gain(m) > 0 && (elsewhere(m) === 0 || net(m) > 0) && gain(m) > forkedAfter(chess, m))
    .sort((a, b) => net(b) - net(a) || price(a.piece) - price(b.piece));
}

/**
 * The plan moves in this position: `want` is the one the hint arrow shows, `all` the ones
 * that count as the plan (the order of two building moves is the player's choice).
 *   • A step that takes something stands alone (it is the right way to take, or take back),
 *     unless something bigger is simply free.
 *   • When something of theirs is free, or of ours is in danger and the step doesn't
 *     help, or we are behind in material (take back first), there is no plan move:
 *     the urgent move and the engine take over.
 */
function planMoves(chess: Chess, steps: PlanStep[]): { want: Fit | null; all: Fit[] } {
  const none = { want: null, all: [] };
  if (chess.turn() !== "b" || chess.inCheck()) return none;
  // The biggest thing of ours in danger: a step has to deal with it (guarding a pawn while the queen hangs is no help).
  const biggest = Math.max(0, ...dangers(chess, "b").map((d) => price(d.piece)));
  const fits = steps.flatMap((step) => {
    if (!step.when(chess)) return [];
    const move = legalFrom(chess, step.from, step.to);
    if (!move || move.piece !== step.piece || !safe(chess, move)) return [];
    if (biggest > 0 && biggestLeft(chess, move) >= biggest) return [];
    return [{ move, step }];
  });
  const taking = fits.filter((f) => f.move.captured && !f.step.swap);
  const free = freeCaptures(chess);
  if (taking.length && !(free.length && tradeGain(chess, free[0]) > price(taking[0].move.captured))) return { want: taking[0], all: [taking[0]] };
  if (free.length || material(chess) < 0) return none;
  return { want: fits[0] ?? null, all: fits };
}

const same = (f: Fit, m: Move) => f.move.from === m.from && f.move.to === m.to;

/** Blocks of a check, best first: the queen's knight beside the queen, then the cheapest piece. */
function blockRank(m: Move): number {
  const i = ["b8d7", "b8c6", "c6d7", "f8e7"].indexOf(m.from + m.to);
  return i >= 0 ? i : 4 + price(m.piece);
}

/** What to do when no plan step fits: out of check, take what is free, take back, save what is hanging. */
function urgentMove(chess: Chess): Move | null {
  const legal = movesAt(chess.fen());
  const left = (m: Move) => leftHanging(chess, m);
  if (chess.inCheck()) {
    // Whatever leaves the least hanging; a block before a king step (the king still wants to castle).
    const king = (m: Move) => Number(m.piece === "k");
    return [...legal].sort((a, b) => left(a) - left(b) || king(a) - king(b) || Number(!!b.captured) - Number(!!a.captured) || blockRank(a) - blockRank(b))[0] ?? null;
  }
  const free = freeCaptures(chess);
  if (free.length) return free[0];
  if (material(chess) < 0) {
    // Mid-trade: take back, cheapest taker first, toward the middle.
    const gain = (m: Move) => price(m.captured) - (chess.attackers(m.to, "w").length ? price(m.piece) : 0);
    const middle = (m: Move) => Math.abs(m.to.charCodeAt(0) - 100.5);
    const taker = (m: Move) => (m.piece === "k" ? 100 : price(m.piece)); // the king takes back last
    const back = legal.filter((m) => m.captured && gain(m) >= 0).sort((a, b) => gain(b) - gain(a) || taker(a) - taker(b) || middle(a) - middle(b));
    if (back.length) return back[0];
  }
  const hanging = dangerValue(chess);
  if (hanging > 0) {
    const inDanger = dangers(chess, "b");
    // A piece in danger that can make a fair trade takes.
    const trade = legal.filter((m) => fairTrade(m) && inDanger.some((d) => d.square === m.from) && left(m) < hanging).sort((a, b) => price(b.captured) - price(a.captured))[0];
    if (trade) return trade;
    // A new piece that guards comes first (it builds too); else the piece steps back out of
    // danger itself (toward home, but a knight or bishop not all the way onto the back row).
    const steps = (m: Move) => (inDanger.some((d) => d.square === m.from && d.piece !== "p") ? 0 : 1);
    const back = (m: Move) => (steps(m) ? 0 : m.to[1] === "8" && m.piece !== "q" ? 9 : 8 - Number(m.to[1]));
    const home = (m: Move) => ((m.piece === "n" || m.piece === "b") && m.from[1] === "8" ? 0 : 1);
    const best = [...legal].sort((a, b) => left(a) - left(b) || home(a) - home(b) || steps(a) - steps(b) || back(a) - back(b) || price(a.piece) - price(b.piece))[0];
    if (best && left(best) < hanging) return best;
  }
  return null;
}

const arrow = (m: Move): DrawableShape[] => [{ orig: m.from, dest: m.to, brush: "sapphire" }];

/** Hint arrows for a plan node: the plan step, else the urgent move. Pure. */
export const planHints =
  (steps: PlanStep[]) =>
  (chess: Chess): DrawableShape[] => {
    if (chess.turn() !== "b" || chess.isGameOver()) return [];
    const m = planMoves(chess, steps).want?.move ?? urgentMove(chess);
    return m ? arrow(m) : [];
  };

/**
 * "Our plan" for a plan node: where steps fit, one of them (or, unless the step is the
 * right way to take, a move that gets out of real danger); anywhere else every sound
 * move counts.
 */
export const isPlanMove =
  (steps: PlanStep[]): NonNullable<OpeningNode["isThemeMove"]> =>
  (before, after, moveSan) => {
    const m = movesAt(before.fen()).find((x) => x.san === moveSan);
    if (!m) return false;
    const { want, all } = planMoves(before, steps);
    if (!want || all.some((f) => same(f, m))) return true;
    return !want.move.captured && dangerValue(before) > 0 && dangerValue(after) < dangerValue(before);
  };

/** Praise for a plan node: the step's own line; a check blocked with a new piece; null for a routine move. */
export const planPraise =
  (steps: PlanStep[]): NonNullable<OpeningNode["praise"]> =>
  (before, _after, moveSan) => {
    const m = movesAt(before.fen()).find((x) => x.san === moveSan);
    if (!m) return null;
    const fit = planMoves(before, steps).all.find((f) => same(f, m));
    if (fit) return fit.step.line;
    return before.inCheck() && (m.piece === "n" || m.piece === "b") && m.from[1] === "8" ? LINES.blockCheck : null;
  };

/** Every line a plan node's praise can say, for its extraLines. */
export const planLines = (steps: PlanStep[]): VoiceLine[] => [...new Set([...steps.flatMap((s) => (s.line ? [s.line] : [])), LINES.blockCheck])];

/** The move a hint's first arrow shows, as SAN (for tests and the hint walker). */
export function hintSan(chess: Chess, shapes: DrawableShape[]): string | null {
  const s = shapes.find((x) => x.dest);
  if (!s) return null;
  return movesAt(chess.fen()).find((m) => m.from === s.orig && m.to === s.dest && (!m.promotion || m.promotion === "q"))?.san ?? null;
}

// --- 2.8 Poke the Chain -----------------------------------------------------------

const castled = (c: Chess) => has(c, "g8", "b", "k") && has(c, "f8", "b", "r");
/** No Black pawn left on the bishop's file: the rook's open road. */
const roadOpen = (c: Chess) => (["c7", "c6", "c5", "c4"] as Square[]).every((sq) => !has(c, sq, "b", "p"));
/** Their chain: the pawn that pushed past, and the pawn at the bottom that holds it up. */
const chain = (c: Chess) => has(c, "d4", "w", "p") && has(c, "e5", "w", "p");
/** Their queen eyes our side pawn and nothing guards it. */
const sidePawnHit = (c: Chess) => has(c, "b7", "b", "p") && c.attackers("b7", "w").some((sq) => c.get(sq)?.type === "q") && c.attackers("b7", "b").length === 0;

/**
 * 2.8: the helper pawn pokes the bottom of their chain, the knight comes out behind it,
 * the pawns are swapped (an open road for the rook), and the second knight walks around
 * to hit the same pawn. Then the last bishop, castle, and the rook takes the road.
 */
export const POKE_STEPS: PlanStep[] = [
  // --- the right way to take ---
  { piece: "b", from: "f8", to: "c5", line: PLAN_LINES.bishopTakesBack, when: (c) => has(c, "c5", "w", "p") },
  { piece: "p", from: "c5", to: "d4", line: PLAN_LINES.swapBottom, swap: true, when: (c) => has(c, "d4", "w", "p") },
  // --- the building moves ---
  { piece: "p", from: "c6", to: "c5", line: LINES.pokeChain, when: chain },
  { piece: "q", from: "d8", to: "d7", line: LINES.guardPawn, when: sidePawnHit },
  // Chased by a pawn: the knight offers a swap on the edge (stepping back to the corner loses 60–110).
  // Only onto an empty square: taking a pawn there loses the queen that takes back.
  {
    piece: "n",
    from: "f5",
    to: "h4",
    line: PLAN_LINES.knightSwap,
    when: (c) => c.attackers("f5", "w").some((sq) => c.get(sq)?.type === "p") && has(c, "f3", "w", "n") && !has(c, "e3", "w", "b") && !c.get("h4"),
  },
  { piece: "n", from: "b8", to: "c6", line: PLAN_LINES.knightPushes, when: (c) => !has(c, "c6", "b", "p") },
  { piece: "n", from: "g8", to: "e7", line: PLAN_LINES.knightAround, when: (c) => has(c, "e5", "w", "p") && roadOpen(c) },
  { piece: "n", from: "e7", to: "f5", line: PLAN_LINES.secondKnight, when: (c) => chain(c) && roadOpen(c) && has(c, "c6", "b", "n") },
  { piece: "b", from: "f8", to: "e7", line: null, when: (c) => roadOpen(c) && !has(c, "g8", "b", "n") },
  { piece: "k", from: "e8", to: "g8", line: null, when: (c) => !has(c, "f8", "b", "b") },
  { piece: "r", from: "a8", to: "c8", line: PLAN_LINES.rookRoad, when: (c) => roadOpen(c) && castled(c) },
];

// --- 2.9 The Open Road -------------------------------------------------------------

/** Their best bishop: the one on the long road toward our king's corner. */
const theirBest = (c: Chess) => (["d3", "c2", "b1"] as Square[]).some((sq) => has(c, sq, "w", "b"));
/** A pawn pokes the bishop on g4. */
const poked = (c: Chess) => c.attackers("g4", "w").some((sq) => c.get(sq)?.type === "p");

/**
 * 2.9: the bishop walks around (g4, h5, g6) to swap off the bishop that aims at our
 * king; then a rook takes the open road, steps up one, and the other rook follows.
 */
export const ROAD_STEPS: PlanStep[] = [
  // --- the right way to take ---
  { piece: "p", from: "h7", to: "g6", line: PLAN_LINES.towardMiddle, when: (c) => c.get("g6")?.color === "w" },
  { piece: "b", from: "g6", to: "d3", line: PLAN_LINES.bestBishopGone, when: (c) => has(c, "d3", "w", "b") },
  { piece: "b", from: "g6", to: "c2", line: PLAN_LINES.bestBishopGone, when: (c) => has(c, "c2", "w", "b") },
  { piece: "b", from: "g6", to: "b1", line: PLAN_LINES.bestBishopGone, when: (c) => has(c, "b1", "w", "b") },
  // --- the building moves ---
  // Their queen eyes the side pawn: a rook guards it (from the road if it is there already).
  { piece: "r", from: "c8", to: "c7", line: LINES.guardPawn, when: (c) => sidePawnHit(c) && roadOpen(c) },
  { piece: "r", from: "a8", to: "b8", line: LINES.guardPawn, when: sidePawnHit },
  { piece: "b", from: "g4", to: "h5", line: LINES.bishopEscape, when: (c) => theirBest(c) && poked(c) },
  { piece: "b", from: "g4", to: "h5", line: PLAN_LINES.walkAround, when: (c) => theirBest(c) && !poked(c) },
  { piece: "b", from: "h5", to: "g6", line: PLAN_LINES.offerSwap, when: theirBest },
  // Either rook may take the road first (the arrow shows the queen's rook); then it steps up and the other follows.
  { piece: "r", from: "a8", to: "c8", line: PLAN_LINES.rookRoad, when: (c) => roadOpen(c) && castled(c) && !has(c, "c7", "b", "r") },
  { piece: "r", from: "f8", to: "c8", line: PLAN_LINES.rookRoad, when: (c) => roadOpen(c) && has(c, "a8", "b", "r") && !has(c, "c7", "b", "r") },
  { piece: "r", from: "c8", to: "c7", line: PLAN_LINES.makeRoom, when: (c) => roadOpen(c) && (has(c, "f8", "b", "r") || has(c, "a8", "b", "r")) },
  { piece: "r", from: "f8", to: "c8", line: PLAN_LINES.twoRooks, when: (c) => roadOpen(c) && has(c, "c7", "b", "r") },
  { piece: "r", from: "a8", to: "c8", line: PLAN_LINES.twoRooks, when: (c) => roadOpen(c) && has(c, "c7", "b", "r") },
];

// --- goals -----------------------------------------------------------------------

/** A plan node's own goal. */
export type PlanGoal = "poke" | "road";

/**
 * Star 2 for a plan node: the plan's key moves were played at some point, and no
 * material was lost doing it. `history` is SAN from the node's start position.
 */
export const planStructure =
  (startFen: string, goal: PlanGoal) =>
  (chess: Chess, history: string[]): MilestoneCheckResult => {
    let black: Move[] = [];
    try {
      black = replay(startFen, history).filter((m) => m.color === "b");
    } catch {
      black = [];
    }
    const did = (f: (m: Move) => boolean) => black.some(f);
    const checks =
      goal === "poke"
        ? [did((m) => m.piece === "p" && m.from === "c6" && m.to === "c5"), did((m) => m.piece === "n" && m.to === "c6"), castled(chess)]
        : [did((m) => m.piece === "r" && m.to === "c8"), did((m) => m.piece === "b" && (m.to === "g6" || m.to === "d3" || m.to === "f5")) || !chess.board().some((row) => row.some((p) => p?.color === "w" && p.type === "b"))];
    checks.push(material(chess) >= 0);
    const done = checks.filter(Boolean).length;
    // Light up what the plan built: the knights that hit their pawn, or the rooks on the road.
    const built = goal === "poke" ? (["c6", "f5", "e7"] as Square[]).filter((sq) => has(chess, sq, "b", "n")) : (["c8", "c7"] as Square[]).filter((sq) => has(chess, sq, "b", "r"));
    const shapes: DrawableShape[] = built.map((sq) => ({ orig: sq, brush: "gold" as const }));
    if (has(chess, "g8", "b", "k")) shapes.push({ orig: "g8", brush: "emerald" });
    return { achieved: done === checks.length, progressRatio: done / checks.length, celebrationShapes: shapes };
  };
