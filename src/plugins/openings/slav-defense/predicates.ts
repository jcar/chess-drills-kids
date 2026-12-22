// Slav Defense predicates: pure chess.js geometry, no engine, no mutation of the
// positions passed in. The player plays Black.
//
// The opening is one short list of plan steps, each tied by its `when` to the kind of
// position the engine checked it in (the findings are in index.ts). Where steps fit, any
// of them is "our plan"; where none fits, every sound move counts and the engine grades.

import { Chess, type Move, type Square } from "chess.js";
import type { DrawableShape, MilestoneCheckResult, OpeningNode, VoiceLine } from "../../types.ts";
import { START_FEN, replay } from "../../../chess/position.ts";
import { piecesInDanger } from "../../../engine/threats.ts";
import { PIECE_VALUE } from "../../../engine/score.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `slav-defense.${voiceId}`, voiceText });

/** Lines said from predicates (praise for plan steps). Nodes list them through `planLines`. */
export const LINES = {
  centerPawn: v("praise.center-pawn", "Center pawn up two, right in front of theirs."),
  helperPawn: v("praise.helper-pawn", "Helper pawn up! Now your center pawn has a guard."),
  helperTakes: v("praise.helper-takes", "They took, you took back. You still have a center pawn!"),
  doorPawnTakes: v("praise.door-pawn-takes", "Door pawn takes back. Now your bishop can see out!"),
  helperStays: v("praise.helper-stays", "Door pawn takes back. Your helper pawn stays home on guard."),
  bishopOut: v("praise.bishop-out", "No knight hitting your pawn? Bishop out, before your door closes!"),
  closeDoor: v("praise.close-door", "Now close the door. Your pawn wall is built!"),
  bishopFree: v("praise.bishop-free", "The door is open again. Out comes the bishop!"),
  doorFirst: v("praise.door-first", "Their knight hits your pawn. Close the door, and the bishop waits."),
  guardSidePawn: v("praise.guard-side-pawn", "Their queen eyes your side pawn. Your queen steps over to guard it!"),
  fairTrade: v("praise.fair-trade", "Bishops swap. That's a fair trade!"),
  bishopBack: v("praise.bishop-back", "Chased? Your bishop steps back and stays outside."),
  towardMiddle: v("praise.toward-middle", "Take back toward the middle!"),
  breakPin: v("praise.break-pin", "Pinned! Your bishop steps between, and the knight is free again."),
  askBishop: v("praise.ask-bishop", "Ask their bishop: trade, or run away?"),
  bishopTakesBack: v("praise.bishop-takes-back", "They traded bishop for knight. Take back with your bishop!"),
  sideDoor: v("praise.side-door", "Open the side door for your waiting bishop."),
  outSideDoor: v("praise.out-side-door", "The bishop comes out the side door. Everyone is out!"),
  takeMiddle: v("praise.take-middle", "They pushed into the middle. Take it!"),
  strike: v("praise.strike", "They walked past, so the middle is yours. Strike!"),
  winItBack: v("praise.win-it-back", "Bishop takes, and you win your pawn right back!"),
  checkFirst: v("praise.check-first", "Check first! Now their knight's sneaky fork comes too late."),
  poke: v("praise.poke", "Poke the pawn that pushed past!"),
  takePusher: v("praise.take-pusher", "They left it there, so take the pawn that pushed past!"),
  littleHouse: v("praise.little-house", "A little house, so your bishop can't be chased away."),
  pokeAgain: v("praise.poke-again", "Poke again! Their pawn chain is wobbling."),
  chainFalls: v("praise.chain-falls", "Take! Their pawn chain falls apart."),
  takeFirst: v("praise.take-first", "They didn't take? Then you take, right in the middle!"),
} satisfies Record<string, VoiceLine>;

// --- small helpers -------------------------------------------------------------

const has = (chess: Chess, sq: Square, color: "w" | "b", type: string) => {
  const p = chess.get(sq);
  return !!p && p.color === color && p.type === type;
};
const empty = (chess: Chess, sq: Square) => !chess.get(sq);
const price = (type: string | undefined) => (type ? (PIECE_VALUE[type as keyof typeof PIECE_VALUE] ?? 0) : 0);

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

/**
 * The move leaves the moved piece safe and nothing else newly in danger. A fair trade
 * (taking something worth at least the taker) and an `offered` pawn may be taken back.
 */
function safe(chess: Chess, m: Move, offered = false): boolean {
  const was = new Set(dangers(chess, "b").map((d) => d.square));
  const mayBeTaken = offered || fairTrade(m);
  return !dangers(afterMove(chess, m), "b").some((d) => (d.square === m.to ? !mayBeTaken : !was.has(d.square)));
}
const fairTrade = (m: Move) => !!m.captured && price(m.captured) >= price(m.piece);
/** What is still hanging after `m` (a piece that made a fair trade doesn't count: it may be taken back). */
const leftHanging = (chess: Chess, m: Move) =>
  dangers(afterMove(chess, m), "b")
    .filter((d) => !(d.square === m.to && fairTrade(m)))
    .reduce((s, d) => s + price(d.piece), 0);

// --- the plan --------------------------------------------------------------------

/** A plan step: a move by its squares, offered only `when` it fits, and the line that praises it (null: a chime). */
interface Step {
  from: Square;
  to: Square;
  when: (chess: Chess) => boolean;
  line: VoiceLine | null;
  /** A pawn offered to open the middle: it may be taken, and the step stands when we are behind in material. */
  offer?: true;
}

const whiteOn = (c: Chess, sq: Square) => c.get(sq)?.color === "w";
/** Our own queen's bishop is still at home. */
const bishopHome = (c: Chess) => has(c, "c8", "b", "b");
/** The side lane is open: the helper pawn has been swapped off. */
const laneOpen = (c: Chess) => !has(c, "c7", "b", "p") && !has(c, "c6", "b", "p");
const knightOut = (c: Chess) => has(c, "f6", "b", "n");
/** The door pawn has taken back on the center square: no pawn on the king's file blocks the bishop. */
const doorGone = (c: Chess) => !has(c, "e7", "b", "p") && !has(c, "e6", "b", "p") && has(c, "d5", "b", "p");
const castled = (c: Chess) => (has(c, "g8", "b", "k") && has(c, "f8", "b", "r")) || (has(c, "c8", "b", "k") && has(c, "d8", "b", "r"));
/** Their queen is hitting our side pawn and nothing guards it. */
const sidePawnHit = (c: Chess) => has(c, "b7", "b", "p") && c.attackers("b7", "w").some((sq) => c.get(sq)?.type === "q") && c.attackers("b7", "b").length === 0;
const bishopChased = (c: Chess) => c.attackers("f5", "w").some((sq) => ["n", "p"].includes(c.get(sq)?.type ?? ""));
/** Their knight is one jump from forking king and rook, and the square is hit more often than we guard it. */
const forkThreat = (c: Chess) =>
  has(c, "e8", "b", "k") && has(c, "a8", "b", "r") && has(c, "b5", "w", "n") && !whiteOn(c, "c7") && c.attackers("c7", "w").length > c.attackers("c7", "b").length;
/** Their bishop pins the king's knight to the queen. */
const pinned = (c: Chess) => has(c, "g5", "w", "b") && knightOut(c) && has(c, "d8", "b", "q") && empty(c, "e7");

/**
 * The Slav plan, in the order the hint arrow shows it. Steps that take something come
 * first (the right way to take back); the rest are the building moves.
 */
export const STEPS: Step[] = [
  // --- the right way to take back ---
  // With the door closed, the door pawn takes back: it lets a bishop at home see out again,
  // and either way the helper pawn stays where it guards (the engine prefers it by 10–30).
  { from: "e6", to: "d5", line: LINES.doorPawnTakes, when: (c) => has(c, "d5", "w", "p") && bishopHome(c) },
  { from: "e6", to: "d5", line: LINES.helperStays, when: (c) => has(c, "d5", "w", "p") && !bishopHome(c) },
  { from: "c6", to: "d5", line: LINES.helperTakes, when: (c) => whiteOn(c, "d5") },
  { from: "f5", to: "d3", line: LINES.fairTrade, when: (c) => has(c, "d3", "w", "b") },
  { from: "b4", to: "d2", line: LINES.fairTrade, when: (c) => has(c, "d2", "w", "b") },
  // The checking bishop kicked by a pawn: it takes the knight that blocked (stepping back loses 54).
  { from: "b4", to: "d2", line: null, when: (c) => has(c, "d2", "w", "n") && c.attackers("b4", "w").some((sq) => c.get(sq)?.type === "p") },
  { from: "h7", to: "g6", line: LINES.towardMiddle, when: (c) => whiteOn(c, "g6") },
  { from: "a7", to: "b6", line: LINES.towardMiddle, when: (c) => whiteOn(c, "b6") },
  { from: "e7", to: "f6", line: LINES.bishopTakesBack, when: (c) => has(c, "f6", "w", "b") },
  { from: "f8", to: "c5", line: LINES.winItBack, when: (c) => has(c, "c5", "w", "p") && has(c, "e5", "w", "p") },
  // The poked pawn stays put with only their center pawn to take back: take it. (Guarded by a
  // piece as well, taking loses up to 101: keep building.)
  { from: "b6", to: "c5", line: LINES.takePusher, when: (c) => has(c, "c5", "w", "p") && c.attackers("c5", "w").every((sq) => sq === "d4" && c.get(sq)?.type === "p") },
  // The poked chain: once its back pawn is poked too, take it, and the front pawn is left alone.
  // (Not when their queen guards it: she takes back and stands well, and the engine prefers to build.)
  {
    from: "a5",
    to: "b4",
    line: LINES.chainFalls,
    when: (c) => has(c, "b4", "w", "p") && has(c, "c5", "w", "p") && has(c, "b6", "b", "p") && !c.attackers("b4", "w").some((sq) => c.get(sq)?.type === "q"),
  },
  // After the strike they neither take nor guard the pusher with a pawn: we take, and the pusher falls next.
  { from: "e5", to: "d4", line: LINES.takeFirst, when: (c) => has(c, "d4", "w", "p") && has(c, "c5", "w", "p") && !has(c, "b4", "w", "p") && has(c, "d5", "b", "p") },
  // We took the pusher and they didn't take back: the pawn takes on into the middle.
  { from: "c5", to: "d4", line: null, when: (c) => has(c, "d4", "w", "p") && has(c, "c6", "b", "p") },
  // Their king pawn pushes at our center pawn: take it (once it is guarded they win nothing).
  { from: "d5", to: "e4", line: LINES.takeMiddle, when: (c) => has(c, "e4", "w", "p") && has(c, "e6", "b", "p") },
  { from: "f6", to: "e4", line: null, when: (c) => has(c, "e4", "w", "n") && !has(c, "d5", "b", "p") },

  // --- the building moves ---
  // Their knight and bishop both aim at the square beside our queen (a fork with check):
  // a check of our own comes first, and then we castle out of it.
  { from: "f8", to: "b4", line: LINES.checkFirst, when: (c) => forkThreat(c) && c.attackers("b4", "w").length === 0 },
  { from: "d7", to: "d5", line: LINES.centerPawn, when: (c) => has(c, "d4", "w", "p") },
  { from: "c7", to: "c6", line: LINES.helperPawn, when: (c) => has(c, "d5", "b", "p") && has(c, "c4", "w", "p") },
  // They push past at once: the middle is ours (the pawn comes back with the bishop).
  {
    from: "e7",
    to: "e5",
    line: LINES.strike,
    offer: true,
    when: (c) => has(c, "c5", "w", "p") && has(c, "c6", "b", "p") && has(c, "d5", "b", "p") && has(c, "g8", "b", "n") && has(c, "g1", "w", "n") && has(c, "b1", "w", "n") && has(c, "c1", "w", "b"),
  },
  { from: "b7", to: "b6", line: LINES.poke, when: (c) => has(c, "c5", "w", "p") && has(c, "c6", "b", "p") && knightOut(c) },
  { from: "a7", to: "a5", line: LINES.pokeAgain, when: (c) => has(c, "c5", "w", "p") && has(c, "b4", "w", "p") && has(c, "b6", "b", "p") },
  // One square for every setup: next door on the back row (on the open lane a queen further out gets chased).
  { from: "d8", to: "c8", line: LINES.guardSidePawn, when: (c) => sidePawnHit(c) && !bishopHome(c) },
  // Chased: into the little house if it is built, else one step back.
  { from: "f5", to: "h7", line: LINES.bishopBack, when: (c) => bishopChased(c) && has(c, "h6", "b", "p") },
  { from: "f5", to: "g6", line: LINES.bishopBack, when: (c) => bishopChased(c) && !has(c, "h6", "b", "p") },
  { from: "g8", to: "f6", line: null, when: (c) => has(c, "d5", "b", "p") && !has(c, "e5", "w", "p") },
  { from: "f8", to: "e7", line: LINES.breakPin, when: (c) => pinned(c) },
  // Their knight hits our center pawn (or the side lane is open): the door closes and the bishop waits.
  {
    from: "e7",
    to: "e6",
    line: LINES.doorFirst,
    when: (c) => bishopHome(c) && knightOut(c) && has(c, "d5", "b", "p") && (has(c, "c3", "w", "n") || laneOpen(c)),
  },
  // No knight on c3, their own bishop still at home: ours comes out first.
  {
    from: "c8",
    to: "f5",
    line: LINES.bishopOut,
    when: (c) =>
      has(c, "e7", "b", "p") && knightOut(c) && has(c, "c6", "b", "p") && has(c, "d5", "b", "p") && !has(c, "c3", "w", "n") && has(c, "c1", "w", "b") && !has(c, "c5", "w", "p"),
  },
  // The door pawn took back, so the door is open again.
  { from: "c8", to: "f5", line: LINES.bishopFree, when: (c) => doorGone(c) && knightOut(c) && !pinned(c) },
  { from: "e7", to: "e6", line: LINES.closeDoor, when: (c) => !bishopHome(c) && has(c, "d5", "b", "p") && knightOut(c) },
  // Their knight could jump out and chase the bishop: give it a square to step back to.
  { from: "h7", to: "h6", line: LINES.littleHouse, when: (c) => has(c, "f5", "b", "b") && has(c, "e6", "b", "p") && has(c, "c6", "b", "p") && has(c, "f3", "w", "n") && empty(c, "h4") && empty(c, "h6") },
  { from: "e8", to: "g8", line: null, when: () => true },
  { from: "b8", to: "d7", line: null, when: (c) => has(c, "c6", "b", "p") && !has(c, "e7", "b", "p") },
  { from: "b8", to: "c6", line: null, when: (c) => laneOpen(c) && has(c, "d5", "b", "p") && knightOut(c) },
  // Against their side-door pawn the bishop is better one square further out (Be7 loses 47+ there).
  { from: "f8", to: "d6", line: null, when: (c) => has(c, "e6", "b", "p") && knightOut(c) && has(c, "b3", "w", "p") && has(c, "c1", "w", "b") && !castled(c) && !pinned(c) },
  { from: "f8", to: "e7", line: null, when: (c) => !has(c, "e7", "b", "p") && knightOut(c) },
  // Their bishop came out early and ours can't: the door closes anyway (the engine would
  // rather take their side pawn there; see index.ts).
  { from: "e7", to: "e6", line: null, when: (c) => bishopHome(c) && knightOut(c) && has(c, "d5", "b", "p") && !has(c, "c1", "w", "b") },
  { from: "h7", to: "h6", line: LINES.askBishop, when: (c) => has(c, "g5", "w", "b") && castled(c) && has(c, "e7", "b", "b") && !has(c, "b8", "b", "n") },
  {
    from: "b7",
    to: "b6",
    line: LINES.sideDoor,
    // Only against the usual setup (their knight out, king castled): against a king still in
    // the middle or a knight on the other square the engine wants a pawn break instead (b6 lost 46–89).
    when: (c) =>
      bishopHome(c) && castled(c) && has(c, "g1", "w", "k") && has(c, "f3", "w", "n") && has(c, "e6", "b", "p") && has(c, "c6", "b", "p") && has(c, "d7", "b", "n") && has(c, "e7", "b", "b") && !has(c, "g5", "w", "b"),
  },
  { from: "c8", to: "b7", line: LINES.outSideDoor, when: (c) => has(c, "b6", "b", "p") && has(c, "e6", "b", "p") && castled(c) },
  // The other good square for the king's bishop: never the hint, but it counts as the plan.
  { from: "f8", to: "d6", line: null, when: (c) => !has(c, "e7", "b", "p") && knightOut(c) && !pinned(c) },
];

interface Fit {
  move: Move;
  step: Step;
}

/**
 * After the strike in the middle (they pushed past and our king pawn went up two) the
 * game is open and ours to play: the engine likes many moves there and no short rule
 * covers them (the tree walk found none within half a pawn), so only the take-backs stay
 * as plan steps: no hint arrow, and every sound move counts.
 */
const struck = (c: Chess) => !has(c, "e7", "b", "p") && !has(c, "e6", "b", "p") && (has(c, "c5", "w", "p") || has(c, "c5", "b", "b") || has(c, "e5", "w", "p") || has(c, "e5", "b", "p"));

/** What a capture wins once both sides have traded on its square, cheapest taker first. */
function tradeGain(chess: Chess, m: Move, depth = 0): number {
  const next = afterMove(chess, m);
  const back = depth > 6 ? [] : movesAt(next.fen()).filter((r) => r.to === m.to && r.captured);
  if (!back.length) return price(m.captured);
  const cheapest = [...back].sort((a, b) => price(a.piece) - price(b.piece))[0];
  return price(m.captured) - Math.max(0, tradeGain(next, cheapest, depth + 1));
}

/** Something of theirs is simply free (not the center pawn taking their side pawn: the center pawn stays). */
function freeCaptures(chess: Chess): Move[] {
  const loose = new Map(dangers(chess, "w").map((d) => [d.square, price(d.piece)]));
  const gain = (m: Move) => tradeGain(chess, m);
  // Worth it only if it wins at least what it leaves hanging elsewhere (a piece of ours may be under attack already).
  const elsewhere = (m: Move) =>
    dangers(afterMove(chess, m), "b")
      .filter((d) => d.square !== m.to)
      .reduce((s, d) => s + price(d.piece), 0);
  const net = (m: Move) => gain(m) - elsewhere(m);
  return movesAt(chess.fen())
    .filter((m) => m.captured && (loose.has(m.to) || m.piece === "p") && gain(m) > 0 && net(m) >= 0 && !(m.from === "d5" && m.to === "c4" && m.captured === "p"))
    .sort((a, b) => net(b) - net(a) || price(a.piece) - price(b.piece));
}

/**
 * The plan moves in this position: `want` is the one the hint arrow shows, `all` the ones
 * that count as the plan (the order of two building moves is the player's choice).
 *   • A step that takes something stands alone (it is the right way to take back).
 *   • When something of theirs is free, or of ours is in danger and the step doesn't
 *     help, or we are behind in material (take back first), there is no plan move:
 *     the usual hints and the engine take over.
 */
function planMoves(chess: Chess): { want: Fit | null; all: Fit[] } {
  const none = { want: null, all: [] };
  if (chess.turn() !== "b" || chess.inCheck()) return none;
  const danger = dangerValue(chess);
  const open = struck(chess);
  const fits = STEPS.flatMap((step) => {
    if (!step.when(chess)) return [];
    if (open && !chess.get(step.to)) return [];
    const move = legalFrom(chess, step.from, step.to);
    if (!move || !safe(chess, move, step.offer)) return [];
    if (danger > 0 && leftHanging(chess, move) >= danger) return [];
    return [{ move, step }];
  });
  const taking = fits.filter((f) => f.move.captured);
  const free = freeCaptures(chess);
  // The right way to take back stands alone, unless something bigger is simply free.
  if (taking.length && !(free.length && tradeGain(chess, free[0]) > price(taking[0].move.captured))) return { want: taking[0], all: [taking[0]] };
  if (free.length) return none;
  const all = material(chess) < 0 ? fits.filter((f) => f.step.offer) : fits;
  return { want: all[0] ?? null, all };
}

const same = (f: Fit, m: Move) => f.move.from === m.from && f.move.to === m.to;

/** Blocks of a check, best first: a new piece that fits the pawns, then the cheapest. */
function blockRank(chess: Chess, m: Move): number {
  const byBishop = chess.attackers(blackKing(chess), "w").some((sq) => chess.get(sq)?.type === "b");
  // Against a bishop's check the knight blocks beside the queen: on c6 once she guards it from c8, else on d7.
  const order = byBishop && !has(chess, "c8", "b", "q") ? ["b8d7", "c8d7", "b8c6"] : ["b8c6", "c8d7", "b8d7"];
  const i = order.indexOf(m.from + m.to);
  return i >= 0 ? i : order.length + price(m.piece);
}
function blackKing(chess: Chess): Square {
  for (const row of chess.board()) for (const p of row) if (p && p.color === "b" && p.type === "k") return p.square;
  return "e8";
}

/** What to do when no plan step fits: out of check, take what is free, take back, save what is hanging. */
function urgentMove(chess: Chess): Move | null {
  const legal = movesAt(chess.fen());
  const left = (m: Move) => leftHanging(chess, m);
  if (chess.inCheck()) {
    const blocks = legal.filter((m) => m.piece !== "k");
    const pool = blocks.length ? blocks : legal;
    return [...pool].sort((a, b) => left(a) - left(b) || Number(!!b.captured) - Number(!!a.captured) || blockRank(chess, a) - blockRank(chess, b))[0] ?? null;
  }
  const free = freeCaptures(chess);
  if (free.length) return free[0];
  if (material(chess) < 0) {
    // Mid-trade: take back, cheapest taker first, toward the middle.
    const gain = (m: Move) => price(m.captured) - (chess.attackers(m.to, "w").length ? price(m.piece) : 0);
    const middle = (m: Move) => Math.abs(m.to.charCodeAt(0) - 100.5);
    const back = legal.filter((m) => m.captured && gain(m) >= 0).sort((a, b) => gain(b) - gain(a) || price(a.piece) - price(b.piece) || middle(a) - middle(b));
    if (back.length) return back[0];
  }
  const hanging = dangerValue(chess);
  if (hanging > 0) {
    const inDanger = dangers(chess, "b");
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

/** Hint arrows for the Guided stage: the plan step, else the urgent move. Pure. */
export function slavHints(chess: Chess): DrawableShape[] {
  if (chess.turn() !== "b" || chess.isGameOver()) return [];
  const { want } = planMoves(chess);
  const m = want?.move ?? urgentMove(chess);
  return m ? arrow(m) : [];
}

/**
 * "Our plan": where steps fit, one of them (or, unless the step is the right way to take
 * back, a move that gets out of real danger); anywhere else every sound move counts.
 */
export const isSlavMove: NonNullable<OpeningNode["isThemeMove"]> = (before, after, moveSan) => {
  const m = movesAt(before.fen()).find((x) => x.san === moveSan);
  if (!m) return false;
  const { want, all } = planMoves(before);
  if (!want || all.some((f) => same(f, m))) return true;
  return !want.move.captured && dangerValue(before) > 0 && dangerValue(after) < dangerValue(before);
};

/** Praise: the plan step's own line (null for a routine building move). */
export const slavPraise: NonNullable<OpeningNode["praise"]> = (before, _after, moveSan) => {
  const m = movesAt(before.fen()).find((x) => x.san === moveSan);
  if (!m) return null;
  return planMoves(before).all.find((f) => same(f, m))?.step.line ?? null;
};

/** Every line praise can say, for a node's extraLines. */
export const planLines: VoiceLine[] = [...new Set(STEPS.flatMap((s) => (s.line ? [s.line] : [])))];

// --- goals -----------------------------------------------------------------------

const minorsOut = (chess: Chess) => [!has(chess, "b8", "b", "n"), !has(chess, "g8", "b", "n"), !has(chess, "c8", "b", "b"), !has(chess, "f8", "b", "b")].filter(Boolean).length;
const hasCenter = (chess: Chess) => has(chess, "d5", "b", "p") || has(chess, "e5", "b", "p") || (has(chess, "c6", "b", "p") && has(chess, "e6", "b", "p"));

/** A node's own goal, read from the moves played (SAN from the start position). */
export type SlavGoal = "helper" | "bishop-out" | "door-first" | "took-back" | "answered-push" | "side-pawn";

function blackMoves(history: string[]): Move[] {
  try {
    return replay(START_FEN, history).filter((m) => m.color === "b");
  } catch {
    return [];
  }
}

function goalMet(goal: SlavGoal, chess: Chess, history: string[]): boolean {
  const black = blackMoves(history);
  const index = (f: (m: Move) => boolean) => black.findIndex(f);
  const door = index((m) => m.piece === "p" && m.from === "e7" && m.to === "e6");
  const bishop = index((m) => m.piece === "b" && m.from === "c8");
  switch (goal) {
    case "helper":
      return index((m) => m.piece === "p" && m.from === "c7" && m.to === "c6") >= 0;
    case "bishop-out":
      return bishop >= 0 && (door === -1 || bishop < door);
    case "door-first":
      return door >= 0 && (bishop === -1 || door < bishop);
    case "took-back":
      return index((m) => m.piece === "p" && m.to === "d5" && !!m.captured) >= 0;
    case "side-pawn":
      // The pawn their queen was eyeing is still ours (wherever it has walked to).
      return (["b7", "b6", "b5", "c5", "a6"] as Square[]).some((sq) => has(chess, sq, "b", "p")) && material(chess) >= 0;
    case "answered-push":
      return index((m) => m.piece === "p" && ((m.from === "e7" && m.to === "e5") || (m.from === "b7" && m.to === "b6"))) >= 0 && material(chess) >= 0;
  }
}

/** The three goals (center, ≥ 3 little pieces out, castled) plus the node's own. */
export const slavStructure =
  (...goals: SlavGoal[]) =>
  (chess: Chess, history: string[]): MilestoneCheckResult => {
    const checks = [hasCenter(chess), minorsOut(chess) >= 3, castled(chess), ...goals.map((g) => goalMet(g, chess, history))];
    const done = checks.filter(Boolean).length;
    const shapes: DrawableShape[] = (["c6", "d5", "e6"] as Square[]).filter((sq) => has(chess, sq, "b", "p")).map((sq) => ({ orig: sq, brush: "gold" as const }));
    const king = (["g8", "c8"] as Square[]).find((sq) => has(chess, sq, "b", "k"));
    if (king) shapes.push({ orig: king, brush: "emerald" });
    return { achieved: done === checks.length, progressRatio: done / checks.length, celebrationShapes: shapes };
  };

/** The move a hint's first arrow shows, as SAN (for tests and the hint walker). */
export function hintSan(chess: Chess, shapes: DrawableShape[]): string | null {
  const s = shapes.find((x) => x.dest);
  if (!s) return null;
  return movesAt(chess.fen()).find((m) => m.from === s.orig && m.to === s.dest && (!m.promotion || m.promotion === "q"))?.san ?? null;
}
