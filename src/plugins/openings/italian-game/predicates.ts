// Italian Arrow predicates: pure chess.js geometry, no engine, no mutation of the
// positions passed in. The player plays White. The engine decides what is good chess;
// these only say whether a sound move is "our plan", what to praise and what to hint.
// Tested by the plugin contract tests and __tests__/italian.test.ts.

import { Chess, type Move, type Square } from "chess.js";
import type { DrawableShape, HabitTrapMatch, MilestoneCheckResult, VoiceLine } from "../../types.ts";
import { replay } from "../../../chess/position.ts";
import { piecesInDanger } from "../../../engine/threats.ts";
import { PIECE_VALUE } from "../../../engine/score.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `italian-game.${voiceId}`, voiceText });

/** Lines the predicates can say (habit nudges and praise). Nodes list the ones they use in extraLines. */
export const LINES = {
  guardFirst: v("habit.guard-first", "Their knight is attacking your center pawn. Guard it first!"),

  center: v("praise.center", "Center pawn! You grabbed the middle."),
  kingKnight: v("praise.king-knight", "Knight out! It attacks their center pawn."),
  knightOut: v("praise.knight-out", "Knight jumps out toward the middle!"),
  arrow: v("praise.arrow", "Bishop out! It aims right at the weak spot by their king."),
  guardCenter: v("praise.guard-center", "Center pawn guarded! Now their knight gets nothing."),
  helperPawn: v("praise.helper-pawn", "The helper pawn steps up, ready to help the center."),
  castle: v("praise.castle", "Castled! Your king is safe in the corner."),
  littleStep: v("praise.little-step", "A little pawn step, so their pieces can't jump next to your king."),
  kickKnight: v("praise.kick-knight", "Kick that knight away from your king!"),
  bigCenter: v("praise.big-center", "Two center pawns side by side. A big center!"),
  swapCenter: v("praise.swap-center", "Swap center pawns! Now your pieces can come out."),
  pushPast: v("praise.push-past", "Push past and kick the knight!"),
  queenKick: v("praise.queen-kick", "Your piece came out and chased their queen. Double job!"),
  pawnKick: v("praise.pawn-kick", "A little pawn kicks the big queen. Go away!"),
  blockPiece: v("praise.block-piece", "Check blocked with a new piece. Two jobs in one!"),
  blockPawn: v("praise.block-pawn", "Check blocked! That's the B in ABC."),
  escape: v("praise.escape", "Nice escape! That piece is safe now."),
  takeBack: v("praise.take-back", "You took it back! Even trade."),
  freePawn: v("praise.free-pawn", "Free pawn! Take what they leave you."),
  freePiece: v("praise.free-piece", "Free piece! You found it!"),
  weakSpot: v("praise.weak-spot", "Knight jumps at the weak spot next to their king!"),
  fork: v("praise.fork", "Fork! Your knight attacks two big pieces at once!"),
  swapKnights: v("praise.swap-knights", "Swap knights! Their sneaky knight is gone."),
  surpriseJump: v("praise.surprise-jump", "Surprise jump! If they grab your queen, you checkmate!"),
} satisfies Record<string, VoiceLine>;

type MoveFn<T> = (before: Chess, after: Chess, moveSan: string) => T;

const has = (chess: Chess, sq: Square, color: "w" | "b", type: string) => {
  const p = chess.get(sq);
  return !!p && p.color === color && p.type === type;
};
const strip = (san: string) => san.replace(/[+#]$/, "");
const verbose = (before: Chess, moveSan: string): Move | undefined => before.moves({ verbose: true }).find((m) => m.san === moveSan);
const legalFrom = (chess: Chess, from: Square, to: Square): Move | undefined =>
  chess.moves({ verbose: true }).find((m) => m.from === from && m.to === to && (!m.promotion || m.promotion === "q"));

/** Pawn prices of everything `color` has on the board (king 0). */
export function material(chess: Chess, color: "w" | "b"): number {
  let n = 0;
  for (const row of chess.board()) for (const p of row) if (p && p.color === color) n += PIECE_VALUE[p.type];
  return n;
}

/** Pawn prices of the White pieces that are attacked and either loose or attacked by something cheaper. */
const dangerValue = (chess: Chess) => piecesInDanger(chess.fen(), "w").reduce((s, d) => s + PIECE_VALUE[d.piece], 0);
const attackedByBlack = (chess: Chess, sq: Square) => chess.attackers(sq, "b").length > 0;

function findPiece(chess: Chess, color: "w" | "b", type: string): Square | null {
  for (const row of chess.board()) for (const p of row) if (p && p.color === color && p.type === type) return p.square;
  return null;
}

/** The move saves an attacked piece: it moves away, or a guard makes it safe. */
export function savesPiece(before: Chess, after: Chess, moveSan: string): boolean {
  const m = verbose(before, moveSan);
  if (!m) return false;
  if (m.piece !== "k" && m.piece !== "p" && attackedByBlack(before, m.from)) return true;
  return dangerValue(after) < dangerValue(before);
}

/** The moved piece (not the queen or king) now attacks the Black queen. */
export const kicksQueen: MoveFn<boolean> = (before, after, san) => {
  const m = verbose(before, san);
  if (!m || m.piece === "q" || m.piece === "k") return false;
  const q = findPiece(after, "b", "q");
  return !!q && after.attackers(q, "w").includes(m.to);
};

// --- Ideas ---------------------------------------------------------------------

/** Our e-pawn on e4 is attacked by a Black knight and nothing guards it. */
export const centerPawnHit = (c: Chess) =>
  has(c, "e4", "w", "p") && c.attackers("e4", "b").some((sq) => c.get(sq)?.type === "n") && c.attackers("e4", "w").length === 0;

/** The bishop on c4/b3 sees f7 with nothing in between. */
const bishopSeesF7 = (c: Chess) => {
  for (const sq of ["c4", "b3", "a2"] as Square[]) {
    if (!has(c, sq, "w", "b")) continue;
    const path: Square[] = sq === "c4" ? ["d5", "e6"] : sq === "b3" ? ["c4", "d5", "e6"] : ["b3", "c4", "d5", "e6"];
    if (path.every((p) => !c.get(p))) return true;
  }
  return false;
};

/**
 * The weak spot is open: our knight on f3 and bishop aiming at f7; f7 guarded only by
 * their king, which is still home with its bishop blocked (it can't castle in time);
 * nothing of theirs covers g5; and their d-pawn already moved, so …d5 can't block.
 * Engine: here Ng5 wins material (+70 to +110 over a calm move).
 */
export const weakSpotOpen = (c: Chess) =>
  c.turn() === "w" &&
  has(c, "f3", "w", "n") &&
  bishopSeesF7(c) &&
  has(c, "f7", "b", "p") &&
  has(c, "e8", "b", "k") &&
  has(c, "f8", "b", "b") &&
  has(c, "d6", "b", "p") &&
  // …c6 or …e6 would back up …d5, which blocks the bishop with a kick (engine: Ng5 then loses ~100).
  !has(c, "c6", "b", "p") &&
  !has(c, "e6", "b", "p") &&
  has(c, "f6", "b", "n") &&
  c.attackers("f7", "b").every((sq) => c.get(sq)?.type === "k") &&
  c.attackers("g5", "b").length === 0 &&
  // Not while their bishop pins the knight to our queen (…Bg4: Ng5?? Bxd1).
  !has(c, "g4", "b", "b") &&
  !has(c, "h5", "b", "b");

/** Our knight on g5 can take on f7 and hit their queen and the corner rook at once, with the bishop guarding it. */
export const forkOnF7 = (c: Chess) =>
  c.turn() === "w" &&
  has(c, "g5", "w", "n") &&
  has(c, "f7", "b", "p") &&
  bishopSeesF7(c) &&
  has(c, "d8", "b", "q") &&
  has(c, "h8", "b", "r");

/** Their knight jumped to d4 next to ours (the "bait" knight): swap it off. */
const baitKnight = (c: Chess) => has(c, "d4", "b", "n") && has(c, "f3", "w", "n") && has(c, "e5", "b", "p");

/** The pinned-knight trap: their bishop pins our f3 knight to the queen, our knight on c3 and bishop on c4 are ready. */
export const surpriseJumpReady = (c: Chess) =>
  has(c, "f3", "w", "n") &&
  has(c, "c3", "w", "n") &&
  has(c, "c4", "w", "b") &&
  has(c, "d1", "w", "q") &&
  // Only after h3 Bh5: with the bishop still on g4, …Nxe5 and the knight hits the queen on g4.
  has(c, "h5", "b", "b") &&
  has(c, "e5", "b", "p") &&
  has(c, "d6", "b", "p") &&
  has(c, "e8", "b", "k") &&
  has(c, "f8", "b", "b") &&
  !c.get("f6") &&
  !c.get("d5");

// --- isThemeMove ----------------------------------------------------------------

/**
 * Does a sound move follow the plan? Plan moves, castling, captures, check escapes,
 * saving an attacked piece and kicking their queen always count. `plan` lists the
 * node's quiet plan moves by SAN.
 */
export function themeMoves(plan: string[]): MoveFn<boolean> {
  const set = new Set(plan);
  return (before, after, san) => {
    const s = strip(san);
    if (set.has(s) || s.startsWith("O-O") || s.includes("x") || before.inCheck()) return true;
    if (savesPiece(before, after, san) || kicksQueen(before, after, san)) return true;
    const m = verbose(before, san);
    if (!m) return false;
    // The weak-spot jump and a kick of a knight next to our king are plan moves too.
    if (m.from === "f3" && m.to === "g5" && weakSpotOpen(before)) return true;
    if (s === "h3" && has(before, "g4", "b", "n")) return true;
    return false;
  };
}

// --- Habit nudge -----------------------------------------------------------------

/**
 * Leaving the center pawn to their knight (4.O-O?! Nxe4) while a quiet guard was there.
 * Not when the move takes something or answers a check. (Ng5 guards the pawn, so it never fires.)
 */
export function guardFirst(before: Chess, after: Chess, moveSan: string): HabitTrapMatch | null {
  const m = verbose(before, moveSan);
  if (!m || m.captured || before.inCheck() || !centerPawnHit(before) || !centerPawnHit(after)) return null;
  if (material(before, "w") < material(before, "b")) return null;
  if (piecesInDanger(before.fen(), "w").some((d) => d.square !== "e4")) return null;
  const guard = legalFrom(before, "d2", "d3") ?? legalFrom(before, "b1", "c3");
  if (!guard) return null;
  return {
    trapId: "italian.guard-center-first",
    // Engine: leaving the pawn costs 37–70 cp for the quiet moves (castling, the bishop out) and far more
    // for the rest, so it is a take-back, not a gentle nudge.
    severity: "undo",
    ...LINES.guardFirst,
    shapes: [
      { orig: "e4", brush: "crimson" },
      { orig: guard.from, dest: guard.to, brush: "gold" },
    ],
  };
}

// --- Praise ----------------------------------------------------------------------

/** The ideas a node praises. Routine moves get a chime, not a line. */
export type PraiseIdea =
  | "center"
  | "knights"
  | "arrow"
  | "guard"
  | "helper"
  | "castle"
  | "little-step"
  | "big-center"
  | "swap-center"
  | "push-past"
  | "queen-kick"
  | "block"
  | "escape"
  | "recapture"
  | "free"
  | "weak-spot"
  | "fork"
  | "swap-knights"
  | "surprise-jump";

const PRAISE_BY_IDEA: Record<PraiseIdea, VoiceLine[]> = {
  center: [LINES.center],
  knights: [LINES.kingKnight, LINES.knightOut],
  arrow: [LINES.arrow],
  guard: [LINES.guardCenter],
  helper: [LINES.helperPawn],
  castle: [LINES.castle],
  "little-step": [LINES.littleStep, LINES.kickKnight],
  "big-center": [LINES.bigCenter],
  "swap-center": [LINES.swapCenter],
  "push-past": [LINES.pushPast],
  "queen-kick": [LINES.queenKick, LINES.pawnKick],
  block: [LINES.blockPiece, LINES.blockPawn],
  escape: [LINES.escape],
  recapture: [LINES.takeBack],
  free: [LINES.freePawn, LINES.freePiece],
  "weak-spot": [LINES.weakSpot],
  fork: [LINES.fork],
  "swap-knights": [LINES.swapKnights],
  "surprise-jump": [LINES.surpriseJump],
};

/** The praise lines a node with these ideas can say, for its extraLines. */
export const praiseLines = (ideas: readonly PraiseIdea[]): VoiceLine[] => ideas.flatMap((i) => PRAISE_BY_IDEA[i]);

/** Specific praise for a sound move that does one of `ideas`; null for routine moves. */
export const italianPraise =
  (ideas: readonly PraiseIdea[]) =>
  (before: Chess, after: Chess, moveSan: string): VoiceLine | null => {
    const on = new Set(ideas);
    const m = verbose(before, moveSan);
    if (!m) return null;
    const san = strip(moveSan);

    if (before.inCheck()) {
      if (!on.has("block") || m.piece === "k" || m.captured) return null;
      return m.piece === "p" ? LINES.blockPawn : LINES.blockPiece;
    }
    if (m.san.startsWith("O-O")) return on.has("castle") ? LINES.castle : null;
    if (on.has("surprise-jump") && m.from === "f3" && m.to === "e5" && surpriseJumpReady(before)) return LINES.surpriseJump;

    if (m.captured) {
      if (on.has("fork") && m.from === "g5" && m.to === "f7" && forkOnF7(before)) return LINES.fork;
      if (on.has("swap-knights") && m.from === "f3" && m.to === "d4" && baitKnight(before)) return LINES.swapKnights;
      if (on.has("swap-center") && m.piece === "p" && m.from === "e4" && m.to === "d5" && has(before, "d4", "w", "p")) return LINES.swapCenter;
      const behind = material(before, "w") < material(before, "b");
      const guarded = attackedByBlack(before, m.to);
      if (on.has("recapture") && behind) return LINES.takeBack;
      if (on.has("free") && !guarded) return m.captured === "p" ? LINES.freePawn : LINES.freePiece;
      return null;
    }
    if (on.has("queen-kick") && kicksQueen(before, after, moveSan)) return m.piece === "p" ? LINES.pawnKick : LINES.queenKick;
    if (on.has("weak-spot") && m.from === "f3" && m.to === "g5" && weakSpotOpen(before)) return LINES.weakSpot;
    if (on.has("little-step") && san === "h3" && has(before, "g4", "b", "n")) return LINES.kickKnight;
    if (on.has("escape") && m.piece !== "p" && m.piece !== "k" && attackedByBlack(before, m.from) && piecesInDanger(before.fen(), "w").some((d) => d.square === m.from)) return LINES.escape;
    if (on.has("guard") && centerPawnHit(before) && !centerPawnHit(after) && has(after, "e4", "w", "p")) return LINES.guardCenter;
    if (on.has("push-past") && m.from === "e4" && m.to === "e5" && has(before, "f6", "b", "n")) return LINES.pushPast;

    if (on.has("center") && san === "e4" && m.from === "e2") return LINES.center;
    if (on.has("big-center") && san === "d4" && m.from === "d2" && has(before, "e4", "w", "p")) return LINES.bigCenter;
    if (on.has("knights") && san === "Nf3" && m.from === "g1") return has(before, "e5", "b", "p") ? LINES.kingKnight : LINES.knightOut;
    if (on.has("knights") && san === "Nc3" && m.from === "b1") return LINES.knightOut;
    if (on.has("arrow") && m.piece === "b" && m.from === "f1" && m.to === "c4" && has(before, "f7", "b", "p")) return LINES.arrow;
    if (on.has("helper") && san === "c3" && m.from === "c2" && (has(before, "e4", "w", "p") || has(before, "d3", "w", "p"))) return LINES.helperPawn;
    if (on.has("little-step") && san === "h3" && m.from === "h2" && (has(before, "f6", "b", "n") || has(before, "c8", "b", "b"))) return LINES.littleStep;
    return null;
  };

// --- Star 2: the plan built ---------------------------------------------------------

/** A node's own goal, on top of the three goals (center pawn, three little pieces out, castled). */
export type NodeGoal = "arrow" | "no-material-lost" | "big-center" | "trick";

const centerPawn = (c: Chess) => (["d4", "e4", "d5", "e5"] as Square[]).some((sq) => has(c, sq, "w", "p"));
const minorsOut = (c: Chess) => [!has(c, "b1", "w", "n"), !has(c, "g1", "w", "n"), !has(c, "c1", "w", "b"), !has(c, "f1", "w", "b")].filter(Boolean).length;
const castled = (c: Chess) => (has(c, "g1", "w", "k") && has(c, "f1", "w", "r")) || (has(c, "c1", "w", "k") && has(c, "d1", "w", "r"));

/**
 * The three goals plus the node's own goal. `history` is SAN from `startFen`.
 * Pure: replays on its own board.
 */
export const italianStructure =
  (startFen: string, goal: NodeGoal) =>
  (chess: Chess, history: string[]): MilestoneCheckResult => {
    let own: boolean;
    if (goal === "trick") {
      // The tricks lesson: win material (two pawns or more) or checkmate, with a center pawn and pieces out.
      const won = chess.isCheckmate() ? chess.turn() === "b" : material(chess, "w") - material(chess, "b") >= 2;
      const checks = [won, centerPawn(chess), minorsOut(chess) >= 2];
      const done = checks.filter(Boolean).length;
      return { achieved: done === checks.length, progressRatio: done / checks.length, celebrationShapes: [] };
    }
    if (goal === "arrow") {
      own = replay(startFen, history).some((m) => m.color === "w" && m.piece === "b" && m.from === "f1" && m.to === "c4");
    } else if (goal === "big-center") {
      own = replay(startFen, history).some((m) => m.color === "w" && m.to === "d4" && (m.piece === "p" || !!m.captured));
    } else {
      own = material(chess, "w") >= material(chess, "b");
    }
    const checks = [own, centerPawn(chess), minorsOut(chess) >= 3, castled(chess)];
    const done = checks.filter(Boolean).length;
    const shapes: DrawableShape[] = [];
    for (const sq of ["c4", "b3"] as Square[]) if (has(chess, sq, "w", "b")) shapes.push({ orig: sq, dest: "f7", brush: "gold" });
    if (has(chess, "g1", "w", "k")) shapes.push({ orig: "g1", brush: "emerald" });
    return { achieved: done === checks.length, progressRatio: done / checks.length, celebrationShapes: shapes };
  };

// --- Guided hints -------------------------------------------------------------------

/** One plan step: a move by its from/to squares, offered only `when` it fits. */
export interface PlanStep {
  from: Square;
  to: Square;
  when?: (chess: Chess) => boolean;
}

/** The move doesn't leave anything newly hanging. */
const safe = (chess: Chess, m: Move) => {
  const g = new Chess(chess.fen());
  g.move(m.san);
  return dangerValue(g) <= dangerValue(chess) && !piecesInDanger(g.fen(), "w").some((d) => d.square === m.to);
};

const arrow = (m: Move): DrawableShape[] => [{ orig: m.from, dest: m.to, brush: "sapphire" }];

const firstSafe = (chess: Chess, steps: PlanStep[]): Move | undefined => {
  for (const s of steps) {
    if (s.when && !s.when(chess)) continue;
    const m = legalFrom(chess, s.from, s.to);
    if (m && safe(chess, m)) return m;
  }
  return undefined;
};

/** Tactics that come before everything but a check: the fork, the bait swap, the surprise jump, the weak-spot jump. */
const TRICKS: PlanStep[] = [
  { from: "g5", to: "f7", when: forkOnF7 },
  // Engine: the jump beats guarding the center pawn here (+110).
  { from: "f3", to: "g5", when: weakSpotOpen },
  { from: "f3", to: "d4", when: baitKnight },
  { from: "f3", to: "e5", when: surpriseJumpReady },
];

/**
 * A safe kick of their queen: a pawn first (Engine: after 3…Qe5+ 4.Be2 Bg4, only the
 * pawn kick works; the knight kick loses to a bishop trade), else a little piece from
 * its home row to a square no Black piece attacks.
 */
function queenKick(chess: Chess): Move | undefined {
  const legal = chess.moves({ verbose: true }).filter((m) => !m.captured);
  const kicks = legal.filter((m) => {
    const g = new Chess(chess.fen());
    g.move(m.san);
    return kicksQueen(chess, g, m.san) && safe(chess, m);
  });
  return (
    // (Only a center pawn: a side pawn's kick, like c4 against a queen on d5, loosens our position.)
    kicks.find((m) => m.piece === "p" && (m.from[0] === "d" || m.from[0] === "e")) ??
    kicks.find((m) => (m.piece === "n" || m.piece === "b") && m.from[1] === "1" && chess.attackers(m.to, "b").length === 0)
  );
}

/**
 * Hint arrows for the Guided stage, in priority order:
 *   1. in check → block with a little piece from home (bishop first), else whatever leaves least hanging;
 *   2. the node's tricks (fork, swap the bait knight, surprise jump);
 *   3. free things, or even trades that take back when behind;
 *   4. their queen out early → a safe kick;
 *   5. anything hanging (the center pawn to a knight, a chased bishop) → the move that leaves least hanging;
 *   6. the next plan step that's legal and safe.
 */
export const italianHints =
  (plan: PlanStep[], opts: { kicks?: boolean } = {}) =>
  (chess: Chess): DrawableShape[] => {
    if (chess.turn() !== "w" || chess.isGameOver()) return [];
    const legal = chess.moves({ verbose: true });
    const leftAfter = (m: Move) => {
      const g = new Chess(chess.fen());
      g.move(m.san);
      return dangerValue(g);
    };

    if (chess.inCheck()) {
      const homeMinor = (m: Move) => ((m.piece === "b" || m.piece === "n") && m.from[1] === "1" ? (m.piece === "b" ? 0 : 1) : 2);
      const blocks = legal
        .filter((m) => m.piece !== "k" || !legal.some((x) => x.piece !== "k"))
        .sort((a, b) => leftAfter(a) - leftAfter(b) || homeMinor(a) - homeMinor(b) || PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece]);
      return blocks.length ? arrow(blocks[0]) : [];
    }

    const trick = TRICKS.find((s) => s.when?.(chess) && legalFrom(chess, s.from, s.to));
    if (trick) return arrow(legalFrom(chess, trick.from, trick.to)!);

    const behind = material(chess, "w") < material(chess, "b");
    const gain = (m: Move) => PIECE_VALUE[m.captured!] - (attackedByBlack(chess, m.to) ? PIECE_VALUE[m.piece] : 0);
    // Taking back in a chain we win (more of ours aim at the square than theirs guard it), with a little piece.
    const chainWin = (m: Move) => PIECE_VALUE[m.piece] <= 3 && chess.attackers(m.to, "w").length > chess.attackers(m.to, "b").length;
    // Never a capture that leaves something else hanging (a pinned knight taking drops the queen).
    const noNewHang = (m: Move) => {
      const g = new Chess(chess.fen());
      g.move(m.san);
      return !piecesInDanger(g.fen(), "w").some((d) => d.square !== m.to && !piecesInDanger(chess.fen(), "w").some((x) => x.square === d.square));
    };
    // Not a pawn grab that leaves our own center pawn to their knight (2…Nf6 3.Nxe5?! is a
    // sharp trade of center pawns; the guard is the calm plan).
    const grabLeavesCenter = (m: Move) => {
      if (m.captured !== "p" || !centerPawnHit(chess)) return false;
      const g = new Chess(chess.fen());
      g.move(m.san);
      return has(g, "e4", "w", "p") && g.attackers("e4", "b").some((sq) => g.get(sq)?.type === "n") && g.attackers("e4", "w").length === 0;
    };
    const takes = legal
      .filter((m) => m.captured && noNewHang(m) && !grabLeavesCenter(m) && ((gain(m) >= 0 && (behind || !attackedByBlack(chess, m.to))) || (behind && chainWin(m))))
      .sort((a, b) => gain(b) - gain(a) || PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece]);
    if (takes.length) return arrow(takes[0]);

    if (opts.kicks && findPiece(chess, "b", "q") && !has(chess, "d8", "b", "q")) {
      const k = queenKick(chess);
      if (k) return arrow(k);
    }

    // A knight next to our king (…Ng4 hitting f2): kick it with the pawn.
    if (has(chess, "g4", "b", "n") && has(chess, "h2", "w", "p") && !chess.get("h3")) {
      const k = legalFrom(chess, "h2", "h3");
      if (k) return arrow(k);
    }

    const hanging = dangerValue(chess);
    if (hanging > 0) {
      const dangersNow = piecesInDanger(chess.fen(), "w");
      const inDanger = new Set(dangersNow.map((d) => d.square));
      const attackerSquares = new Set(dangersNow.flatMap((d) => d.attackers));
      /** A fair capture of a piece that attacks one of ours. */
      const takesAttacker = (m: Move) => !!m.captured && attackerSquares.has(m.to) && gain(m) >= 0;
      // Taking the attacker in a fair trade first ("take it!"), then the node's plan, then a little piece from home.
      const rank = (m: Move) => {
        if (takesAttacker(m)) return -1;
        const i = plan.findIndex((s) => s.from === m.from && s.to === m.to && (!s.when || s.when(chess)));
        if (i >= 0) return i;
        // Then the piece in danger steps away, then a little piece from home, then anything else.
        if (inDanger.has(m.from) && m.piece !== "p") return plan.length;
        return plan.length + ((m.piece === "n" || m.piece === "b") && m.from[1] === "1" ? 1 : 2);
      };
      // A capture's leftover counts what it took (a pawn trade that removes the attacker is even).
      const best = legal
        .map((m) => ({ m, left: leftAfter(m) - (takesAttacker(m) ? PIECE_VALUE[m.captured!] : 0) }))
        .sort((a, b) => a.left - b.left || rank(a.m) - rank(b.m) || PIECE_VALUE[a.m.piece] - PIECE_VALUE[b.m.piece])[0];
      if (best && best.left < hanging) return arrow(best.m);
    }

    const m = firstSafe(chess, plan);
    return m ? arrow(m) : [];
  };

/** For drills and tests: the move a hint arrow shows, as SAN (null if none). */
export function hintSan(chess: Chess, shapes: DrawableShape[]): string | null {
  const s = shapes.find((x) => x.dest);
  if (!s?.dest) return null;
  return legalFrom(chess, s.orig, s.dest)?.san ?? null;
}

// --- Plans ----------------------------------------------------------------------------

const pawnE5 = (c: Chess) => has(c, "e5", "b", "p");
const noBlackC5 = (c: Chess) => !has(c, "c5", "b", "p");

export const CENTER: PlanStep = { from: "e2", to: "e4" };
export const KING_KNIGHT: PlanStep = { from: "g1", to: "f3" };
/** The arrow bishop: only once their e-pawn is on e5 (against …e6 or …c6 a pawn would chase it). */
export const ARROW: PlanStep = { from: "f1", to: "c4", when: (c) => pawnE5(c) || !has(c, "e4", "w", "p") };
/** Guard the center pawn their knight attacks: the pawn behind it, else the knight. */
export const GUARD: PlanStep = { from: "d2", to: "d3", when: centerPawnHit };
/** Against 2…Nf6 (bishop still home) the knight guards: Bc4 there drops the pawn (engine: −68). */
export const GUARD_KNIGHT_FIRST: PlanStep = { from: "b1", to: "c3", when: (c) => centerPawnHit(c) && has(c, "f1", "w", "b") };
export const WEAK_SPOT: PlanStep = { from: "f3", to: "g5", when: weakSpotOpen };
export const CASTLE: PlanStep = { from: "e1", to: "g1" };
export const QUIET_D3: PlanStep = { from: "d2", to: "d3", when: pawnE5 };
export const HELPER: PlanStep = { from: "c2", to: "c3", when: (c) => has(c, "d3", "w", "p") && !has(c, "c3", "w", "n") };
/** The little step: no jumps to g4 for their knight or bishop. */
export const LITTLE_STEP: PlanStep = { from: "h2", to: "h3", when: (c) => !has(c, "g1", "w", "k") || has(c, "f6", "b", "n") || has(c, "c8", "b", "b") };
export const QUEEN_KNIGHT_LOW: PlanStep = { from: "b1", to: "d2", when: (c) => has(c, "c3", "w", "p") };

/** The Italian house: e4, knight, arrow bishop, guard if hit, the weak-spot jump if open, castle, d3, c3, h3, the other knight. */
export const ARROW_PLAN: PlanStep[] = [CENTER, KING_KNIGHT, GUARD_KNIGHT_FIRST, ARROW, GUARD, WEAK_SPOT, CASTLE, QUIET_D3, HELPER, LITTLE_STEP, QUEEN_KNIGHT_LOW];

/** 3.2: guard first. Against 2…Nf6 the knight guards (the bishop would lose the pawn). */
export const GUARD_PLAN: PlanStep[] = [CENTER, KING_KNIGHT, GUARD_KNIGHT_FIRST, ARROW, GUARD, WEAK_SPOT, CASTLE, QUIET_D3, HELPER, LITTLE_STEP, QUEEN_KNIGHT_LOW];

const bigCenterSafe = (c: Chess) => has(c, "e4", "w", "p") && !pawnE5(c) && !has(c, "d5", "b", "p");
/** 3.4: the big center. Against …c5 the knight comes first, then d4 anyway. */
export const BIG_CENTER_PLAN: PlanStep[] = [
  CENTER,
  { from: "e4", to: "e5", when: (c) => has(c, "f6", "b", "n") && centerPawnHit(c) && !has(c, "d6", "b", "p") },
  { from: "d2", to: "d4", when: (c) => has(c, "e5", "w", "p") },
  { from: "e4", to: "d5", when: (c) => has(c, "d4", "w", "p") && (has(c, "e6", "b", "p") || has(c, "c6", "b", "p")) },
  { from: "d2", to: "d4", when: (c) => bigCenterSafe(c) && noBlackC5(c) },
  KING_KNIGHT,
  { from: "d2", to: "d4", when: (c) => has(c, "f3", "w", "n") && has(c, "e4", "w", "p") && !pawnE5(c) },
  { from: "b1", to: "c3", when: (c) => !has(c, "c2", "w", "p") || !has(c, "b1", "w", "n") || has(c, "e4", "w", "p") },
  { from: "f1", to: "d3", when: (c) => has(c, "d5", "b", "p") && !has(c, "e4", "w", "p") },
  { from: "f1", to: "e2" },
  CASTLE,
  { from: "c2", to: "c3" },
];

/** 3.3: their queen came out early. Kick her, then knights, a center pawn, the arrow bishop, castle. */
export const KICK_PLAN: PlanStep[] = [
  CENTER,
  { from: "e4", to: "d5", when: (c) => has(c, "d5", "b", "p") },
  { from: "b1", to: "c3" },
  KING_KNIGHT,
  // Engine: with their queen on d6 the d-pawn goes two (the bishop alone loses ~60).
  { from: "d2", to: "d4", when: (c) => has(c, "d6", "b", "q") },
  ARROW,
  GUARD,
  CASTLE,
  // With our e-pawn traded off, the d-pawn takes two steps to the center; else one, to guard.
  { from: "d2", to: "d4", when: (c) => !has(c, "e4", "w", "p") },
  { from: "d2", to: "d3" },
  { from: "c1", to: "d2", when: (c) => has(c, "a5", "b", "q") },
  LITTLE_STEP,
];
