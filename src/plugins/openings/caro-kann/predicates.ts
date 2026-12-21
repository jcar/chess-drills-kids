// Caro-Kann predicates: pure chess.js geometry, no engine, no mutation of the
// positions passed in. Every node builds its isThemeMove / detectHabitTrap /
// praise / evaluateStructure / hints from the pieces below. The player plays Black.

import { Chess, type Move, type Square } from "chess.js";
import type { DrawableShape, HabitTrapMatch, MilestoneCheckResult, OpeningNode, VoiceLine } from "../../types.ts";
import { START_FEN, replay } from "../../../chess/position.ts";
import { piecesInDanger } from "../../../engine/threats.ts";
import { PIECE_VALUE } from "../../../engine/score.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `caro-kann.${voiceId}`, voiceText });

/** Lines said from predicates (habit traps and praise). Nodes list the ones they use in `extraLines`. */
export const LINES = {
  // Habit traps
  e6LocksBishop: v("habit.e6-locks-bishop", "Oops! That pawn locks your bishop in. Bishop out first!"),
  queenTakesBack: v("habit.queen-takes-back", "Take back with the helper pawn, and keep your queen safe at home."),
  // Praise that names the idea
  helperPawn: v("praise.helper-pawn", "The helper pawn steps up. It will guard your center pawn."),
  centerPawn: v("praise.center-pawn", "Center pawn up, with the helper pawn right behind it!"),
  takeBackHelper: v("praise.take-back-helper", "They took, you took back! You still have a center pawn."),
  bishopFirst: v("praise.bishop-first", "Bishop out first, before the door closes!"),
  closeDoor: v("praise.close-door", "Now close the door. Your pawn pyramid is built!"),
  doorAfterBishop: v("praise.door-after-bishop", "Now the door can close. Your bishop is already out!"),
  bishopEscape: v("praise.bishop-escape", "Chased? Your bishop hops to safety and stays outside!"),
  kickQueen: v("praise.kick-queen", "Kick the queen! Chase her away while your army grows."),
  guardKingPawn: v("praise.guard-king-pawn", "Great guard! Their queen can't sneak in next to your king."),
  pokeChain: v("praise.poke-chain", "Poke their pawn chain! The helper pawn joins the fight."),
  blockCheck: v("praise.block-check", "Block the check with a new piece. Two jobs in one!"),
  guardPawn: v("praise.guard-pawn", "Smart! You guarded the pawn their queen was looking at."),
  littleHouse: v("praise.little-house", "A little house for your bishop! Now it can't get trapped."),
} satisfies Record<string, VoiceLine>;

type MoveFn<T> = (before: Chess, after: Chess, moveSan: string) => T;

const at = (chess: Chess, sq: Square) => chess.get(sq);
const has = (chess: Chess, sq: Square, color: "w" | "b", type: string) => {
  const p = chess.get(sq);
  return !!p && p.color === color && p.type === type;
};
const bare = (san: string) => san.replace(/[+#]$/, "");

/** A small memo for pure functions of a FEN: praise rules ask the same questions many times. */
function memo<T>(fn: (key: string) => T): (key: string) => T {
  const cache = new Map<string, T>();
  return (key) => {
    if (cache.has(key)) return cache.get(key)!;
    if (cache.size > 2000) cache.clear();
    const v = fn(key);
    cache.set(key, v);
    return v;
  };
}

const movesAt = memo((fen) => new Chess(fen).moves({ verbose: true }));
const dangersAt = memo((key) => piecesInDanger(key.slice(2), key[0] as "w" | "b"));
/** piecesInDanger, memoized (the result is shared: don't mutate it). */
const dangers = (fen: string, color: "w" | "b") => dangersAt(`${color}|${fen}`);

/** The verbose move for `san` in `before` (`before` is untouched). */
function moveOf(before: Chess, san: string): Move | undefined {
  return movesAt(before.fen()).find((m) => m.san === san);
}

/** White's material minus Black's, in pawns. Non-zero mid-trade (a take-back is due). */
function material(chess: Chess): number {
  let sum = 0;
  for (const row of chess.board()) for (const p of row) if (p) sum += (p.color === "w" ? 1 : -1) * (PIECE_VALUE[p.type] ?? 0);
  return sum;
}

/** Total pawn-price of Black pieces that are attacked and undefended (or attacked by something cheaper). */
function dangerValue(chess: Chess): number {
  return dangers(chess.fen(), "b").reduce((s, d) => s + (PIECE_VALUE[d.piece] ?? 0), 0);
}

/** The position after Black plays `from`→`to` (null if illegal). Works whoever is to move in `chess`. */
function tryBlack(chess: Chess, from: Square, to: Square): Chess | null {
  const fen = chess.fen().split(" ");
  fen[1] = "b";
  fen[3] = "-";
  try {
    const g = new Chess(fen.join(" "));
    g.move({ from, to, promotion: "q" });
    return g;
  } catch {
    return null;
  }
}

/** Black can play `from`→`to` without leaving that piece (or anything else new) in danger. */
function safeBlackMove(chess: Chess, from: Square, to: Square): boolean {
  const g = tryBlack(chess, from, to);
  if (!g) return false;
  const was = new Set(dangers(chess.fen(), "b").map((d) => d.square));
  return !dangers(g.fen(), "b").some((d) => d.square === to || !was.has(d.square));
}

// --- Bishop Out First -------------------------------------------------------

/**
 * A safe outside square for the light bishop still on c8, or null. Never with a
 * White pawn on c4: then the bishop guards the b-pawn against a queen jump
 * (Phase 0: in Slav positions ...Bf5 drops material to Qb3).
 */
export function bishopExit(chess: Chess): Square | null {
  if (!has(chess, "c8", "b", "b") || has(chess, "c4", "w", "p")) return null;
  for (const sq of ["f5", "g4"] as Square[]) if (safeBlackMove(chess, "c8", sq)) return sq;
  return null;
}

/**
 * Where …e6 first is a real mistake (engine: 45–95 cp), not just off-plan: a closed
 * center (White pawn on e5), a White knight on e4 the bishop could hit, or a knight
 * on c3 backing an e-pawn push that would lock the bishop in for good.
 */
const e6IsCostly = (chess: Chess) =>
  has(chess, "e5", "w", "p") ||
  has(chess, "e4", "w", "n") ||
  (has(chess, "c3", "w", "n") && has(chess, "e2", "w", "p") && has(chess, "d5", "b", "p")) ||
  // Exchange structure (Black's c-pawn gone) with White's bishop on d3: the bishop belongs on g4 first.
  (has(chess, "d3", "w", "b") && has(chess, "d5", "b", "p") && !has(chess, "c6", "b", "p") && !has(chess, "c7", "b", "p"));

/** `…e6` while the light bishop could still get out: the door closes on it. */
export function e6LocksBishop(before: Chess, _after: Chess, moveSan: string): HabitTrapMatch | null {
  const m = moveOf(before, moveSan);
  if (!m || m.piece !== "p" || m.from !== "e7" || m.to !== "e6") return null;
  // Something to take back, grab or save comes first; that is not this habit.
  if (material(before) !== 0 || dangers(before.fen(), "w").length || dangers(before.fen(), "b").length) return null;
  const exit = bishopExit(before);
  if (!exit) return null;
  return {
    trapId: "caro.e6-before-bishop",
    severity: e6IsCostly(before) ? "undo" : "nudge",
    ...LINES.e6LocksBishop,
    shapes: [
      { orig: "c8", brush: "crimson" },
      { orig: "c8", dest: exit, brush: "gold" },
    ],
  };
}

/** Taking back on d5 with the queen when the helper pawn could. The engine agrees it costs time (≈ 55–75 cp). */
export function queenTakesBack(before: Chess, _after: Chess, moveSan: string): HabitTrapMatch | null {
  const m = moveOf(before, moveSan);
  if (!m || m.piece !== "q" || m.to !== "d5" || !m.captured) return null;
  if (!moveOf(before, "cxd5")) return null;
  return {
    trapId: "caro.queen-takes-back",
    severity: "undo",
    ...LINES.queenTakesBack,
    shapes: [
      { orig: "d5", brush: "crimson" },
      { orig: "c6", dest: "d5", brush: "gold" },
    ],
  };
}

/** First trap that matches. */
export const traps =
  (...fns: MoveFn<HabitTrapMatch | null>[]): MoveFn<HabitTrapMatch | null> =>
  (before, after, san) => {
    for (const f of fns) {
      const t = f(before, after, san);
      if (t) return t;
    }
    return null;
  };

// --- Ideas a move can carry -------------------------------------------------

/** The move saves material: fewer Black pieces in danger afterwards (move away, guard, block, or take the attacker). */
export const savesMaterial: MoveFn<boolean> = (before, after) => {
  const was = dangerValue(before);
  return was > 0 && dangerValue(after) < was;
};

function whiteQueen(chess: Chess): Square | null {
  for (const row of chess.board()) for (const p of row) if (p && p.color === "w" && p.type === "q") return p.square;
  return null;
}

/** A non-capturing, non-queen move that attacks the White queen from a square where the piece is safe. */
export const kicksQueen: MoveFn<boolean> = (before, after, san) => {
  const m = moveOf(before, san);
  if (!m || m.captured || m.piece === "q" || m.piece === "k") return false;
  const q = whiteQueen(after);
  if (!q || !after.attackers(q, "b").includes(m.to)) return false;
  return !dangers(after.fen(), "b").some((d) => d.square === m.to);
};

/** Pressure on the pawn next to the Black king: White attackers minus Black defenders, if the queen is one of them. */
function kingPawnPressure(chess: Chess): number {
  if (!has(chess, "f7", "b", "p")) return 0;
  const attackers = chess.attackers("f7", "w");
  if (!attackers.some((sq) => chess.get(sq)?.type === "q")) return 0;
  return attackers.length - chess.attackers("f7", "b").length + 1;
}

/** Cuts the queen's (or queen + bishop's) pressure on the pawn next to the king. */
export const guardsKingPawn: MoveFn<boolean> = (before, after) => {
  const was = kingPawnPressure(before);
  return was > 0 && kingPawnPressure(after) < was;
};

/** The helper pawn hits the head of an Advance pawn chain (…c5 vs d4 + e5). */
export const pokesChain: MoveFn<boolean> = (before, _after, san) => {
  const m = moveOf(before, san);
  return !!m && m.piece === "p" && m.to === "c5" && has(before, "d4", "w", "p") && has(before, "e5", "w", "p");
};

/** Answers a check by putting a knight or bishop in the way. */
export const blocksCheckWithPiece: MoveFn<boolean> = (before, _after, san) => {
  if (!before.inCheck()) return false;
  const m = moveOf(before, san);
  return !!m && !m.captured && (m.piece === "n" || m.piece === "b");
};

/** Guards an attacked pawn (e.g. the b-pawn against an early queen) without moving it. */
export const guardsPawn: MoveFn<boolean> = (before, after, san) => {
  const m = moveOf(before, san);
  if (!m || m.piece === "p" || m.captured) return false;
  const pawnsBefore = dangers(before.fen(), "b").filter((d) => d.piece === "p" && d.attackers.some((a) => before.get(a)?.type === "q"));
  const stillAfter = new Set(dangers(after.fen(), "b").map((d) => d.square));
  return pawnsBefore.some((d) => !stillAfter.has(d.square) && after.get(d.square)?.type === "p");
};

/** A bishop that was in danger steps to a safe square (…Bg6 when chased). */
export const bishopEscapes: MoveFn<boolean> = (before, after, san) => {
  const m = moveOf(before, san);
  if (!m || m.piece !== "b" || m.captured) return false;
  if (!dangers(before.fen(), "b").some((d) => d.square === m.from)) return false;
  return !dangers(after.fen(), "b").some((d) => d.square === m.to);
};

// --- isThemeMove --------------------------------------------------------------

/**
 * A move is on plan if it is in the node's plan list, castles, captures (every
 * recapture counts), answers a check, saves material, or carries one of `ideas`.
 */
export function themeMoves(plan: string[], ideas: MoveFn<boolean>[] = []): MoveFn<boolean> {
  const set = new Set(plan);
  return (before, after, san) => {
    const s = bare(san);
    if (set.has(s) || s.startsWith("O-O") || s.includes("x") || before.inCheck()) return true;
    if (savesMaterial(before, after, san)) return true;
    return ideas.some((f) => f(before, after, san));
  };
}

// --- Praise -------------------------------------------------------------------

export type PraiseRule = MoveFn<VoiceLine | null>;

export const praiseRules = {
  helperPawn: ((before, _a, san) => (bare(san) === "c6" && has(before, "c7", "b", "p") && has(before, "d7", "b", "p") ? LINES.helperPawn : null)) as PraiseRule,
  centerPawn: ((before, _a, san) => {
    const m = moveOf(before, san);
    return m && m.piece === "p" && m.from === "d7" && m.to === "d5" && has(before, "c6", "b", "p") ? LINES.centerPawn : null;
  }) as PraiseRule,
  takeBackHelper: ((before, _a, san) => {
    const m = moveOf(before, san);
    return m && m.piece === "p" && m.from === "c6" && m.to === "d5" && m.captured ? LINES.takeBackHelper : null;
  }) as PraiseRule,
  bishopFirst: ((before, _a, san) => {
    const m = moveOf(before, san);
    return m && m.piece === "b" && m.from === "c8" && (m.to === "f5" || m.to === "g4") && has(before, "e7", "b", "p") ? LINES.bishopFirst : null;
  }) as PraiseRule,
  closeDoor: ((before, after, san) => {
    const m = moveOf(before, san);
    if (!m || m.piece !== "p" || m.from !== "e7" || m.to !== "e6" || has(before, "c8", "b", "b")) return null;
    return has(after, "c6", "b", "p") && has(after, "d5", "b", "p") ? LINES.closeDoor : LINES.doorAfterBishop;
  }) as PraiseRule,
  bishopEscape: ((b, a, san) => (bishopEscapes(b, a, san) ? LINES.bishopEscape : null)) as PraiseRule,
  kickQueen: ((b, a, san) => (kicksQueen(b, a, san) ? LINES.kickQueen : null)) as PraiseRule,
  guardKingPawn: ((b, a, san) => (guardsKingPawn(b, a, san) ? LINES.guardKingPawn : null)) as PraiseRule,
  pokeChain: ((b, a, san) => (pokesChain(b, a, san) ? LINES.pokeChain : null)) as PraiseRule,
  blockCheck: ((b, a, san) => (blocksCheckWithPiece(b, a, san) ? LINES.blockCheck : null)) as PraiseRule,
  guardPawn: ((b, a, san) => (guardsPawn(b, a, san) ? LINES.guardPawn : null)) as PraiseRule,
  littleHouse: ((before, _a, san) => (bare(san) === "h6" && needsLittleHouse(before) ? LINES.littleHouse : null)) as PraiseRule,
};

/** The first rule that names the idea; null for routine moves (they just get a chime). */
export function praiseFrom(...rules: PraiseRule[]): NonNullable<OpeningNode["praise"]> {
  return (before, after, san) => {
    for (const r of rules) {
      const line = r(before, after, san);
      if (line) return line;
    }
    return null;
  };
}

// --- Structure (Star 2) -------------------------------------------------------

export interface ShieldGoals {
  /** The light bishop left home before …e6 (or …e6 never came). */
  bishopFirst?: boolean;
  /** c6 (or c5) + d5 + e6 pawns. */
  pyramid?: boolean;
  /** The pawn next to the king is still home. */
  kingPawn?: boolean;
}

const castled = (chess: Chess) => (has(chess, "g8", "b", "k") && has(chess, "f8", "b", "r")) || (has(chess, "c8", "b", "k") && has(chess, "d8", "b", "r"));
const minorsOut = (chess: Chess) => [!has(chess, "b8", "b", "n"), !has(chess, "g8", "b", "n"), !has(chess, "c8", "b", "b"), !has(chess, "f8", "b", "b")].filter(Boolean).length;
const hasCenter = (chess: Chess) => has(chess, "d5", "b", "p") || has(chess, "e5", "b", "p") || (has(chess, "c6", "b", "p") && has(chess, "e6", "b", "p"));

function bishopWentFirst(history: string[]): boolean {
  let black: Move[];
  try {
    black = replay(START_FEN, history).filter((m) => m.color === "b");
  } catch {
    return false;
  }
  const out = black.findIndex((m) => m.piece === "b" && m.from === "c8");
  const e6 = black.findIndex((m) => m.piece === "p" && m.from === "e7" && m.to === "e6");
  return out >= 0 && (e6 === -1 || out < e6);
}

/** The three goals (center, ≥ 3 minor pieces out, castled) plus this node's own goals. `history` is SAN from the start. */
export const shieldStructure =
  (goals: ShieldGoals = {}) =>
  (chess: Chess, history: string[]): MilestoneCheckResult => {
    const checks = [hasCenter(chess), minorsOut(chess) >= 3, castled(chess)];
    if (goals.bishopFirst) checks.push(bishopWentFirst(history));
    if (goals.pyramid) checks.push(has(chess, "d5", "b", "p") && has(chess, "e6", "b", "p") && (has(chess, "c6", "b", "p") || has(chess, "c5", "b", "p")));
    if (goals.kingPawn) checks.push(has(chess, "f7", "b", "p"));
    const done = checks.filter(Boolean).length;
    const shapes: DrawableShape[] = (["c6", "d5", "e6"] as Square[]).filter((sq) => has(chess, sq, "b", "p")).map((sq) => ({ orig: sq, brush: "gold" as const }));
    const king = (["g8", "c8"] as Square[]).find((sq) => has(chess, sq, "b", "k"));
    if (king) shapes.push({ orig: king, brush: "emerald" });
    return { achieved: done === checks.length, progressRatio: done / checks.length, celebrationShapes: shapes };
  };

// --- Guided hints ---------------------------------------------------------------

const arrow = (orig: Square, dest: Square): DrawableShape[] => [{ orig, dest, brush: "sapphire" }];

/** Pressure on the pawn next to the king: block with …e6 or kick with …g6. */
export function kingPawnHint(chess: Chess): DrawableShape[] {
  if (kingPawnPressure(chess) <= 0) return [];
  for (const [from, to] of [
    ["e7", "e6"],
    ["g7", "g6"],
  ] as [Square, Square][]) {
    const g = tryBlack(chess, from, to);
    if (g && kingPawnPressure(g) < kingPawnPressure(chess)) return arrow(from, to);
  }
  return [];
}

/** A safe kick of the White queen by a pawn or by a piece still on its home square (no second moves). */
export function kickHint(chess: Chess): DrawableShape[] {
  if (chess.fen().split(" ")[1] !== "b") return [];
  const before = new Chess(chess.fen());
  for (const m of before.moves({ verbose: true })) {
    const developing = (m.piece === "n" || m.piece === "b") && m.from[1] === "8";
    if (!developing && m.piece !== "p") continue;
    const after = new Chess(chess.fen());
    after.move(m.san);
    if (kicksQueen(before, after, m.san)) return arrow(m.from, m.to);
  }
  return [];
}

/** Black moves in `chess` (Black to move), verbose. */
const blackMoves = (chess: Chess) => (chess.fen().split(" ")[1] === "b" ? new Chess(chess.fen()).moves({ verbose: true }) : []);

/** Take something free (undefended, or worth more than the taker), the biggest first. */
function freeCaptureHint(chess: Chess): DrawableShape[] {
  const loose = new Map(dangers(chess.fen(), "w").map((d) => [d.square, PIECE_VALUE[d.piece] ?? 0]));
  const takes = blackMoves(chess)
    // Not …dxc4 against the side pawn: the center pawn stays (the helper pawn comes instead).
    .filter((m) => m.captured && loose.has(m.to) && !(m.from === "d5" && m.to === "c4" && m.captured === "p"))
    .sort((a, b) => (loose.get(b.to) ?? 0) - (loose.get(a.to) ?? 0) || (PIECE_VALUE[a.piece] ?? 0) - (PIECE_VALUE[b.piece] ?? 0));
  return takes.length ? arrow(takes[0].from, takes[0].to) : [];
}

/** A piece in danger: take its attacker if that's a fair trade, else a bishop hops to a safe square. */
function chasedHint(chess: Chess): DrawableShape[] {
  for (const d of dangers(chess.fen(), "b")) {
    const mine = PIECE_VALUE[d.piece] ?? 0;
    const trade = blackMoves(chess).find((m) => m.from === d.square && d.attackers.includes(m.to) && (PIECE_VALUE[m.captured ?? "p"] ?? 0) >= mine);
    if (trade) return arrow(trade.from, trade.to);
    if (d.piece === "b") for (const to of ["g6", "e4", "h7", "d7", "e6"] as Square[]) if (safeBlackMove(chess, d.square, to)) return arrow(d.square, to);
  }
  return [];
}

/** A pawn their queen is hitting: guard it with the queen (only from a safe square). */
function guardPawnHint(chess: Chess, order = ["c8", "d7", "c7", "b6", "e7"]): DrawableShape[] {
  const before = new Chess(chess.fen());
  const rank = (sq: string) => (order.includes(sq) ? order.indexOf(sq) : order.length);
  const guards = blackMoves(chess)
    .filter((m) => m.piece === "q" && safeBlackMove(chess, m.from, m.to))
    .filter((m) => {
      const after = new Chess(chess.fen());
      after.move(m.san);
      return guardsPawn(before, after, m.san);
    })
    .sort((a, b) => rank(a.to) - rank(b.to));
  return guards.length ? arrow(guards[0].from, guards[0].to) : [];
}

/** Bishop on g6 and their h-pawn marching: make a little house with …h6 before it gets trapped. */
const needsLittleHouse = (chess: Chess) => has(chess, "g6", "b", "b") && has(chess, "h7", "b", "p") && has(chess, "h4", "w", "p") && !chess.get("h5");

/** The next step of the Caro-Kann plan as one arrow. Only safe, legal moves are shown. */
export function shieldHints(chess: Chess): DrawableShape[] {
  if (chess.fen().split(" ")[1] !== "b" || chess.inCheck()) return [];
  const ok = (from: Square, to: Square) => safeBlackMove(chess, from, to);
  // Take back with the helper pawn.
  if (has(chess, "c6", "b", "p") && at(chess, "d5")?.color === "w" && tryBlack(chess, "c6", "d5")) return arrow("c6", "d5");
  // Free stuff, pieces in danger, pawns under fire.
  for (const f of [freeCaptureHint, chasedHint, guardPawnHint]) {
    const s = f(chess);
    if (s.length) return s;
  }
  if (needsLittleHouse(chess) && ok("h7", "h6")) return arrow("h7", "h6");
  // Helper pawn, then center pawn (vs 1.e4 or an early side pawn); vs other starts, center pawn first.
  const helperFirst = has(chess, "e4", "w", "p") || has(chess, "c4", "w", "p");
  if (helperFirst && has(chess, "c7", "b", "p") && (has(chess, "d7", "b", "p") || has(chess, "c4", "w", "p")) && ok("c7", "c6")) return arrow("c7", "c6");
  if (has(chess, "d7", "b", "p") && ok("d7", "d5")) return arrow("d7", "d5");
  // Classical: swap the center pawn when their knight guards theirs.
  if (has(chess, "d5", "b", "p") && has(chess, "e4", "w", "p") && (has(chess, "c3", "w", "n") || has(chess, "d2", "w", "n")) && tryBlack(chess, "d5", "e4")) return arrow("d5", "e4");
  // Bishop out first, then close the door.
  const exit = bishopExit(chess);
  if (exit) return arrow("c8", exit);
  if (has(chess, "e7", "b", "p") && !has(chess, "c8", "b", "b") && ok("e7", "e6")) return arrow("e7", "e6");
  // Knights, the last bishop, castle.
  if (has(chess, "g8", "b", "n")) for (const to of ["f6", "e7"] as Square[]) if (ok("g8", to)) return arrow("g8", to);
  if (has(chess, "b8", "b", "n")) for (const to of ["c6", "d7"] as Square[]) if (ok("b8", to)) return arrow("b8", to);
  if (has(chess, "f8", "b", "b")) for (const to of ["d6", "e7"] as Square[]) if (ok("f8", to)) return arrow("f8", to);
  if (new Chess(chess.fen()).moves().includes("O-O")) return arrow("e8", "g8");
  return [];
}

/** Hint functions tried in order; the first non-empty answer wins. */
export const hintsFrom =
  (...fns: ((chess: Chess) => DrawableShape[])[]) =>
  (chess: Chess): DrawableShape[] => {
    for (const f of fns) {
      const s = f(chess);
      if (s.length) return s;
    }
    return [];
  };

// --- 2.7: the shield against any other first move -----------------------------------

/** Black's pieces (not pawns) in danger. */
const bigDangers = (fen: string) => dangers(fen, "b").filter((d) => d.piece !== "p");

/**
 * The hinted move keeps Black's pieces safe: it saves one that was in danger (or none
 * was), and no White check then attacks a piece that was safe (a loose bishop on g4
 * falls to Qa4+ once c3 has opened the queen's diagonal).
 */
function keepsPiecesSafe(chess: Chess, s: DrawableShape): boolean {
  if (!s.dest) return true;
  const was = bigDangers(chess.fen());
  const g = tryBlack(chess, s.orig, s.dest);
  if (!g) return false;
  const now = bigDangers(g.fen());
  if (was.length && now.length >= was.length) return false;
  const safe = new Set(now.map((d) => d.square));
  for (const m of movesAt(g.fen())) {
    if (!m.san.includes("+")) continue;
    const c = new Chess(g.fen());
    c.move(m.san);
    if (bigDangers(c.fen()).some((d) => !safe.has(d.square) && d.square !== m.to)) return false;
  }
  return true;
}

/** Knights, the last bishop, castle: the tail of the shield plan. */
function developHint(chess: Chess): DrawableShape[] {
  const ok = (from: Square, to: Square) => safeBlackMove(chess, from, to);
  if (has(chess, "g8", "b", "n")) for (const to of ["f6", "e7"] as Square[]) if (ok("g8", to)) return arrow("g8", to);
  if (has(chess, "b8", "b", "n")) for (const to of ["d7", "c6"] as Square[]) if (ok("b8", to)) return arrow("b8", to);
  if (has(chess, "f8", "b", "b")) for (const to of ["d6", "e7"] as Square[]) if (ok("f8", to)) return arrow("f8", to);
  if (new Chess(chess.fen()).moves().includes("O-O")) return arrow("e8", "g8");
  return [];
}

/**
 * The shield against any other first move (2.7): shieldHints with the changes the engine
 * asked for (the 2.7 notes in index.ts). Other nodes keep shieldHints.
 *  - Their pawn on c4 at once: close the door, then the center pawn (…c6 first cost 34 cp),
 *    then the king's knight guards it (…c6 there cost up to 60).
 *  - The bishop on g4 chased (h3, Ne5): swap it for the f3 knight, else hop to f5 or h5.
 *  - The queen chased: back home (or the nearest safe square).
 *  - Their queen hits a pawn: guard it, …Qb6 first (…Qc8 cost 30–70 cp here).
 *  - The king's knight before the bishop, unless their knight is on f3 with the e-pawn at home:
 *    an early …Bf5 cost 20–70 cp against slow flank starts (g3, h3, b3, c3, Ne2), …Nf6 0–25.
 *  - Their knight on f3 with a pawn on g3 or d3 (the e4 push is coming): the bishop goes to g4.
 *  - Their c4 and d4 pawns against our center pawn, bishop already out: close the door.
 *  - Once the door is closed, the helper pawn comes before the knights.
 *  - A pawn on c4 keeps the bishop home (Qb3 would hit b7): the door closes once the king's knight is out.
 *  - No swap of the center pawn against a lone e4 push (no d4 pawn behind it): …dxe4 cost
 *    37 cp in the blueprint, so keep developing.
 *  - Never an arrow that leaves a piece in danger: no arrow is better.
 */
export function anythingHints(chess: Chess): DrawableShape[] {
  if (chess.fen().split(" ")[1] !== "b" || chess.inCheck()) return [];
  const ok = (from: Square, to: Square) => safeBlackMove(chess, from, to);
  const pawn = (sq: Square, color: "w" | "b" = "b") => has(chess, sq, color, "p");
  if (pawn("c6") && at(chess, "d5")?.color === "w" && tryBlack(chess, "c6", "d5")) return arrow("c6", "d5");
  const free = freeCaptureHint(chess);
  if (free.length) return free;
  const danger = bigDangers(chess.fen());
  if (danger.some((d) => d.square === "g4" && d.piece === "b")) {
    if (has(chess, "f3", "w", "n") && tryBlack(chess, "g4", "f3")) return arrow("g4", "f3");
    for (const to of ["f5", "h5"] as Square[]) if (ok("g4", to)) return arrow("g4", to);
  }
  const queen = danger.find((d) => d.piece === "q");
  if (queen) {
    for (const to of ["d8", "d6", "d7", "c7", "a5", "b6"] as Square[]) if (to !== queen.square && ok(queen.square, to)) return arrow(queen.square, to);
    return [];
  }
  if (!danger.length) {
    const guard = guardPawnHint(chess, ["b6", "c7", "d7", "c8", "e7"]);
    if (guard.length) return guard;
  }
  const base = shieldHints(chess);
  const s = base[0];
  const planStep = !s || ["b8", "g8", "f8"].includes(s.orig);
  const bishopHome = has(chess, "c8", "b", "b");
  let hint = base;
  if (s?.orig === "d5" && s.dest === "e4" && !pawn("d4", "w")) hint = developHint(chess);
  else if (pawn("c4", "w") && pawn("c7") && pawn("d7") && pawn("e7") && ok("e7", "e6")) hint = arrow("e7", "e6");
  else if (pawn("c4", "w") && pawn("e6") && pawn("d7") && ok("d7", "d5")) hint = arrow("d7", "d5");
  else if (pawn("c4", "w") && pawn("e6") && pawn("d5") && bishopHome && has(chess, "g8", "b", "n") && ok("g8", "f6")) hint = arrow("g8", "f6");
  else if (s?.orig === "c7" && !bishopHome && pawn("c4", "w") && pawn("d4", "w") && pawn("e7") && ok("e7", "e6")) hint = arrow("e7", "e6");
  else if (s?.orig === "c8" && has(chess, "g8", "b", "n") && !(has(chess, "f3", "w", "n") && pawn("e2", "w")) && ok("g8", "f6")) hint = arrow("g8", "f6");
  else if (s?.orig === "c8" && s.dest === "f5" && has(chess, "f3", "w", "n") && (pawn("g3", "w") || pawn("d3", "w")) && ok("c8", "g4")) hint = arrow("c8", "g4");
  else if (planStep && pawn("e6") && pawn("d5") && pawn("c7") && ok("c7", "c6")) hint = arrow("c7", "c6");
  else if (planStep && pawn("c4", "w") && bishopHome && pawn("d5") && pawn("e7") && !has(chess, "g8", "b", "n") && ok("e7", "e6")) hint = arrow("e7", "e6");
  return hint.length && keepsPiecesSafe(chess, hint[0]) ? hint : [];
}
