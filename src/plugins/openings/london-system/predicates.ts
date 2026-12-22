// London System predicates: pure chess.js geometry, no engine, no mutation of
// the positions passed in. Tested by the plugin contract tests and
// __tests__/london.test.ts. The engine decides what is good chess; these only
// say whether a sound move is "our plan" and what to praise or hint.

import { Chess, type Move, type Square } from "chess.js";
import type { DrawableShape, HabitTrapMatch, MilestoneCheckResult, VoiceLine } from "../../types.ts";
import { replay } from "../../../chess/position.ts";
import { piecesInDanger } from "../../../engine/threats.ts";
import { PIECE_VALUE } from "../../../engine/score.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `london-system.${voiceId}`, voiceText });

/** Lines the predicates can say (habit traps and praise). Every one is listed in a node's extraLines. */
export const LINES = {
  e3TrapsBishop: v("habit.e3-traps-bishop", "Oops! That pawn traps your bishop inside. Bishop out first!"),
  nc3BlocksPyramid: v("habit.nc3-blocks-pyramid", "That knight blocks the pyramid pawn. Try the other square!"),

  center: v("praise.center", "Center pawn! You grabbed the middle."),
  bishopFirst: v("praise.bishop-first", "Bishop out first, before the door closes!"),
  doorClosed: v("praise.door-closed", "Door closed, and your bishop is already outside!"),
  kingKnight: v("praise.king-knight", "Knight jumps out toward the middle!"),
  pyramid: v("praise.pyramid", "Pawn Pyramid! Three pawns guarding each other."),
  knightBehind: v("praise.knight-behind", "Knight tucks in behind the pyramid. Strong and safe!"),
  otherBishop: v("praise.other-bishop", "Other bishop out. Now your king can castle!"),
  castle: v("praise.castle", "Castled! Your king is safe in the corner."),
  littleHouse: v("praise.little-house", "A little house for your bishop! Smart thinking."),
  intoHouse: v("praise.into-house", "Bishop hops into its little house!"),
  escape: v("praise.escape", "Nice escape! That piece is safe now."),
  guarded: v("praise.guarded", "You guarded it! Their attack gets nothing."),
  takeBack: v("praise.take-back", "You took it back! Even trade."),
  pawnTakesBack: v("praise.pawn-takes-back", "The knight blocks your queen, so the pawn takes back. Smart!"),
  trade: v("praise.trade", "Bishop trade! Three for three, and your king stays safe."),
  freePawn: v("praise.free-pawn", "Free pawn! Take what they leave you."),
  freePiece: v("praise.free-piece", "Free piece! You found it!"),
  queenKick: v("praise.queen-kick", "Your piece came out and chased their queen. Double job!"),
  blockPawn: v("praise.block-pawn", "Check blocked with a pawn! That's the B in ABC."),
  blockPiece: v("praise.block-piece", "Check blocked! That's the B in ABC."),

  // London 1.6 (Queen Raid Masters).
  raidBlock: v("praise.raid-block", "Bishop blocks the check, and now it's safe too!"),
  raidKnightOut: v("praise.raid-knight-out", "Knight out! Now your queen guards the rook in the corner."),
  raidRookChase: v("praise.raid-rook-chase", "Rook chases the queen! She has to run away."),
  raidKnightJump: v("praise.raid-knight-jump", "Knight jumps in! It wants to fork their king and rook."),
  raidKnightGuard: v("praise.raid-knight-guard", "Knight guards that pawn. Their sneaky knight gets nothing!"),
  raidFreePawn: v("praise.raid-free-pawn", "Their queen ran off and left that pawn. Free pawn!"),

  // London 1.7–1.9 (what now? plans for after the setup).
  stepBack: v("praise.step-back", "Bishop steps back. Let them come to you!"),
  openRoad: v("praise.open-road", "Pawn takes toward the middle. Your rook has an open road!"),
  outpost: v("praise.outpost", "Knight jumps into the middle. What a strong square!"),
  pawnKick: v("praise.pawn-kick", "Pawn takes back and chases their knight away!"),
  queenSwing: v("praise.queen-swing", "Queen swings over toward their king!"),
  joinAttack: v("praise.join-attack", "One more piece joins in. An attack needs friends!"),
  rookBehind: v("praise.rook-behind", "Rook behind the pawn. Ready to open the door!"),
  openDoor: v("praise.open-door", "Door open! Your pieces wake up."),
  knightBack: v("praise.knight-back", "Knight takes back, right into the middle!"),
  pawnFork: v("praise.pawn-fork", "Pawn fork! It attacks two pieces at once."),
} satisfies Record<string, VoiceLine>;

const has = (chess: Chess, sq: Square, color: "w" | "b", type: string) => {
  const p = chess.get(sq);
  return !!p && p.color === color && p.type === type;
};

const strip = (san: string) => san.replace(/[+#]$/, "");

/** The bishop next to the queen hasn't left home yet. */
export const bishopHome = (chess: Chess) => has(chess, "c1", "w", "b");

const verbose = (before: Chess, moveSan: string): Move | undefined => before.moves({ verbose: true }).find((m) => m.san === moveSan);

/** Pawn prices of everything `color` has on the board (king 0). */
export function material(chess: Chess, color: "w" | "b"): number {
  let n = 0;
  for (const row of chess.board()) for (const p of row) if (p && p.color === color) n += PIECE_VALUE[p.type];
  return n;
}

/** Pawn prices of the White pieces that are attacked and either loose or attacked by something cheaper. */
const dangerValue = (chess: Chess) => piecesInDanger(chess.fen(), "w").reduce((s, d) => s + PIECE_VALUE[d.piece], 0);

/** Is the piece on `sq` attacked at all by Black (even if it is guarded)? */
const attackedByBlack = (chess: Chess, sq: Square) => chess.attackers(sq, "b").length > 0;

/** The move saves an attacked piece: it moves away, or a sound guard makes it safe. */
export function savesPiece(before: Chess, after: Chess, moveSan: string): boolean {
  const m = verbose(before, moveSan);
  if (!m) return false;
  if (m.piece !== "k" && attackedByBlack(before, m.from)) return true;
  return dangerValue(after) < dangerValue(before);
}

/** Moves that build the London. Captures, check escapes and saving an attacked piece also count. */
const PLAN = new Set(["d4", "Bf4", "e3", "Nf3", "c3", "Nbd2", "Nd2", "Bd3", "Be2", "h3", "O-O", "Bg3", "Bh2"]);

/**
 * Does a sound move follow the London plan? The engine has already said it's sound;
 * this only decides "our plan" vs "good, but not our plan". Recaptures, check escapes
 * and saving an attacked piece (a chased bishop stepping to safety, a guard for the
 * pawn their queen is eyeing) always count.
 */
export function isLondonMove(before: Chess, after: Chess, moveSan: string): boolean {
  const san = strip(moveSan);
  if (PLAN.has(san) || san.includes("x") || before.inCheck()) return true;
  return savesPiece(before, after, moveSan);
}

/** Does the moved piece now attack the enemy queen? ("kick the early queen") */
export function kicksQueen(before: Chess, after: Chess, moveSan: string): boolean {
  const m = verbose(before, moveSan);
  if (!m || m.piece === "q" || m.piece === "k") return false;
  for (const row of after.board()) {
    for (const p of row) {
      if (p?.color === "b" && p.type === "q") return after.attackers(p.square, "w").includes(m.to);
    }
  }
  return false;
}

/** A knight or bishop leaving its first square, or castling. */
export function develops(before: Chess, moveSan: string): boolean {
  const m = verbose(before, moveSan);
  if (!m) return false;
  return m.san.startsWith("O-O") || ((m.piece === "n" || m.piece === "b") && m.from[1] === "1");
}

/** London 1.4: against wild play, take what's free, develop fast and chase the queen. */
export function isChaosMove(before: Chess, after: Chess, moveSan: string): boolean {
  return isLondonMove(before, after, moveSan) || develops(before, moveSan) || kicksQueen(before, after, moveSan);
}

/**
 * A quiet moment: not in check, not behind, nothing of ours hanging and nothing of
 * theirs free. Plan nudges only fire then; otherwise the engine's view (take it back,
 * grab it, save it) matters more than our move order.
 */
export function calm(before: Chess): boolean {
  if (before.inCheck() || material(before, "w") < material(before, "b") || dangerValue(before) > 0) return false;
  return !before.moves({ verbose: true }).some((m) => m.captured && before.attackers(m.to, "b").length === 0);
}

/** `e3` while the bishop is still on c1: sound, but it breaks the plan. */
export function e3BeforeBishop(before: Chess, _after: Chess, moveSan: string): HabitTrapMatch | null {
  if (strip(moveSan) !== "e3" || !bishopHome(before) || !calm(before)) return null;
  return {
    trapId: "london.e3-before-bf4",
    severity: "nudge",
    ...LINES.e3TrapsBishop,
    shapes: [
      { orig: "c1", brush: "crimson" },
      { orig: "c1", dest: "f4", brush: "gold" },
    ],
  };
}

/**
 * `Nc3` once the London is under way: the knight stands where the pyramid's side pawn
 * goes. Not when it answers a check or a queen eyeing the side pawn (there it can be
 * the best move).
 */
export function nc3BlocksPyramid(before: Chess, after: Chess, moveSan: string): HabitTrapMatch | null {
  if (strip(moveSan) !== "Nc3" || !calm(before)) return null;
  if (!has(before, "c2", "w", "p") || !has(before, "d4", "w", "p") || bishopHome(before)) return null;
  if (attackedByBlack(before, "b2") || dangerValue(after) < dangerValue(before)) return null;
  return {
    trapId: "london.nc3-blocks-pyramid",
    severity: "nudge",
    ...LINES.nc3BlocksPyramid,
    shapes: [
      { orig: "c3", brush: "crimson" },
      { orig: "c2", dest: "c3", brush: "gold" },
      { orig: "b1", dest: "d2", brush: "gold" },
    ],
  };
}

/** Run every trap in order; the first match wins. */
export const habits =
  (...traps: ((before: Chess, after: Chess, moveSan: string) => HabitTrapMatch | null)[]) =>
  (before: Chess, after: Chess, moveSan: string): HabitTrapMatch | null => {
    for (const t of traps) {
      const r = t(before, after, moveSan);
      if (r) return r;
    }
    return null;
  };

// --- Praise ---------------------------------------------------------------

/** The ideas a node praises. Routine moves get a chime, not a line. */
export type PraiseIdea =
  | "center"
  | "bishop-first"
  | "door"
  | "knights"
  | "pyramid"
  | "other-bishop"
  | "castle"
  | "house"
  | "escape"
  | "guard"
  | "recapture"
  | "free"
  | "queen-kick"
  | "block";

const isPyramid = (c: Chess) => has(c, "c3", "w", "p") && has(c, "d4", "w", "p") && has(c, "e3", "w", "p");

/** Specific praise for a sound move that does one of `ideas`; null for routine moves. */
export const londonPraise =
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

    if (m.captured) {
      const behind = material(before, "w") < material(before, "b");
      const guarded = before.attackers(m.to, "b").length > 0;
      if (on.has("recapture") && behind) {
        if (m.piece === "p" && m.to === "d3" && m.from === "c2" && has(before, "d2", "w", "n")) return LINES.pawnTakesBack;
        return LINES.takeBack;
      }
      if (on.has("free") && !guarded) return m.captured === "p" ? LINES.freePawn : LINES.freePiece;
      if (on.has("recapture") && m.piece === "b" && m.captured === "b") return LINES.trade;
      return null;
    }
    if (on.has("queen-kick") && kicksQueen(before, after, moveSan)) return LINES.queenKick;
    if (on.has("house") && san === "Bh2" && attackedByBlack(before, "f4")) return LINES.intoHouse;
    if (on.has("escape") && m.piece !== "p" && m.piece !== "k" && attackedByBlack(before, m.from)) return LINES.escape;
    if (on.has("guard") && dangerValue(after) < dangerValue(before)) return LINES.guarded;

    if (on.has("center") && san === "d4" && m.from === "d2") return LINES.center;
    if (on.has("bishop-first") && san === "Bf4" && m.from === "c1" && has(before, "e2", "w", "p")) return LINES.bishopFirst;
    if (on.has("door") && san === "e3" && !bishopHome(before)) return LINES.doorClosed;
    if (on.has("pyramid") && san === "c3" && isPyramid(after)) return LINES.pyramid;
    if (on.has("knights") && san === "Nf3" && m.from === "g1") return LINES.kingKnight;
    if (on.has("knights") && m.piece === "n" && m.from === "b1" && m.to === "d2") return LINES.knightBehind;
    if (on.has("other-bishop") && m.piece === "b" && m.from === "f1" && (san === "Bd3" || san === "Be2") && !has(after, "g1", "w", "n")) return LINES.otherBishop;
    if (on.has("house") && san === "h3" && m.from === "h2" && (has(before, "f4", "w", "b") || has(before, "g3", "w", "b"))) return LINES.littleHouse;
    return null;
  };


// --- Star 2: the plan built -----------------------------------------------

/** A node's own goal, on top of the three goals. */
export type NodeGoal = "bishop-first" | "pyramid" | "hideout" | "no-material-lost";

const centerPawn = (c: Chess) => (["d4", "e4", "d5", "e5"] as Square[]).some((sq) => has(c, sq, "w", "p"));
const minorsOut = (c: Chess) => [!has(c, "b1", "w", "n"), !has(c, "g1", "w", "n"), !bishopHome(c), !has(c, "f1", "w", "b")].filter(Boolean).length;
const castled = (c: Chess) => (has(c, "g1", "w", "k") && has(c, "f1", "w", "r")) || (has(c, "c1", "w", "k") && has(c, "d1", "w", "r"));

/**
 * The three goals (a center pawn, three of four little pieces out, castled) plus the
 * node's own goal. `history` is SAN from `startFen`. Pure: replays on its own board.
 */
export const londonStructure =
  (startFen: string, goal: NodeGoal) =>
  (chess: Chess, history: string[]): MilestoneCheckResult => {
    const moves = replay(startFen, history);
    const white = moves.filter((m) => m.color === "w");
    let own = false;
    if (goal === "bishop-first") {
      const bishopOut = white.findIndex((m) => m.piece === "b" && m.from === "c1");
      const e3 = white.findIndex((m) => m.piece === "p" && m.to === "e3" && m.from === "e2");
      own = bishopOut >= 0 ? e3 === -1 || bishopOut < e3 : !bishopHome(new Chess(startFen)) && !bishopHome(chess);
    } else if (goal === "pyramid") {
      const g = new Chess(startFen);
      own = isPyramid(g);
      for (const m of moves) {
        g.move(m.san);
        if (isPyramid(g)) own = true;
      }
    } else if (goal === "hideout") {
      const darkBishop = chess.board().flat().some((p) => p?.color === "w" && p.type === "b" && (p.square.charCodeAt(0) + Number(p.square[1])) % 2 === 0);
      own = has(chess, "h3", "w", "p") || has(chess, "h2", "w", "b") || has(chess, "g3", "w", "b") || (!darkBishop && !bishopHome(chess));
    } else {
      own = material(chess, "w") >= material(chess, "b");
    }
    const checks = [own, centerPawn(chess), minorsOut(chess) >= 3, castled(chess)];
    const done = checks.filter(Boolean).length;
    const shapes: DrawableShape[] = [
      { orig: "d4", brush: "gold" },
      { orig: "g1", brush: "emerald" },
    ];
    return { achieved: done === checks.length, progressRatio: done / checks.length, celebrationShapes: shapes };
  };

// --- Guided hints -----------------------------------------------------------

/** One plan step for the hint arrows: a move by its from/to squares, offered only `when` it fits. */
export interface PlanStep {
  from: Square;
  to: Square;
  when?: (chess: Chess) => boolean;
}

const legalFrom = (chess: Chess, from: Square, to: Square): Move | undefined =>
  chess.moves({ verbose: true }).find((m) => m.from === from && m.to === to && (!m.promotion || m.promotion === "q"));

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

/** Where the f4 bishop goes when it is chased, best first (the engine still grades it). */
const BISHOP_ESCAPES: PlanStep[] = [
  { from: "f4", to: "h2" },
  { from: "f4", to: "e5" },
  { from: "f4", to: "g5" },
  { from: "f4", to: "g3" },
];

/** The queen guards the side pawn. Engine: with the knight on d2 the queen is better in front; with it on f3, beside. */
const b2Guards = (chess: Chess): PlanStep[] =>
  has(chess, "d2", "w", "n")
    ? [
        { from: "d1", to: "b3" },
        { from: "d1", to: "c2" },
      ]
    : [
        { from: "d1", to: "c2" },
        { from: "d1", to: "b3" },
      ];

/**
 * Hint arrows for the Guided stage, in priority order:
 *   1. in check → the block or capture that leaves the least hanging, cheapest piece first;
 *   2. behind in material, or something is free → take it (best gain, then cheapest taker);
 *   3. the f4 bishop is chased → its little house or another safe square
 *      (or trade first if their bishop offers it);
 *   4. their queen eyes the side pawn → the queen guards it (or the knight jumps out if the side pawn hasn't moved);
 *   5. anything else hanging → the move that leaves the least hanging;
 *   6. the next plan step that's legal and safe.
 */
export const londonHints =
  (plan: PlanStep[]) =>
  (chess: Chess): DrawableShape[] => {
    if (chess.turn() !== "w" || chess.isGameOver()) return [];
    const legal = chess.moves({ verbose: true });

    if (chess.inCheck()) {
      // Block (or capture the checker) with whatever leaves the least hanging, cheapest piece first.
      const left = (m: Move) => {
        const g = new Chess(chess.fen());
        g.move(m.san);
        return dangerValue(g);
      };
      const blocks = legal.filter((m) => m.piece !== "k").sort((a, b) => left(a) - left(b) || PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece]);
      return blocks.length ? arrow(blocks[0]) : [];
    }

    // Free things, or (when behind) even trades that take back. Best net gain first,
    // then the cheapest taker, then the one nearer the middle (the e-pawn before the c-pawn).
    const behind = material(chess, "w") < material(chess, "b");
    const gain = (m: Move) => PIECE_VALUE[m.captured!] - (chess.attackers(m.to, "b").length ? PIECE_VALUE[m.piece] : 0);
    const middle = (m: Move) => Math.abs(m.from.charCodeAt(0) - 100.5);
    // Not the center pawn taking toward the side (…c5): the engine shows they win it back.
    const keepsCenter = (m: Move) => !(m.piece === "p" && m.from === "d4" && m.to === "c5");
    const takes = legal
      .filter((m) => m.captured && gain(m) >= 0 && keepsCenter(m) && (behind || chess.attackers(m.to, "b").length === 0))
      .sort((a, b) => gain(b) - gain(a) || PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece] || middle(a) - middle(b));
    if (takes.length) return arrow(takes[0]);

    // Chased: a knight on the edge, a bishop offering a trade, a pawn, or simply in danger.
    // (A knight on g6 also eyes the bishop, but the engine is happy to let it take there.)
    const chasers = chess.attackers("f4", "b").filter((sq) => {
      const t = chess.get(sq)?.type;
      return sq === "h5" || t === "b" || t === "p";
    });
    const f4Danger = piecesInDanger(chess.fen(), "w").some((d) => d.square === "f4");
    if (has(chess, "f4", "w", "b") && (chasers.length || f4Danger)) {
      const trade = legal.find((m) => m.from === "f4" && m.captured === "b");
      const m = trade ?? firstSafe(chess, BISHOP_ESCAPES);
      if (m) return arrow(m);
    }

    if (has(chess, "b2", "w", "p") && chess.attackers("b2", "b").some((sq) => chess.get(sq)?.type === "q") && !chess.attackers("b2", "w").length) {
      const m = has(chess, "c2", "w", "p") ? firstSafe(chess, [{ from: "b1", to: "c3" }]) : firstSafe(chess, b2Guards(chess));
      if (m) return arrow(m);
    }

    // Anything else hanging: the move that leaves the least hanging, a little piece coming out first.
    const hanging = dangerValue(chess);
    if (hanging > 0) {
      const left = (m: Move) => {
        const g = new Chess(chess.fen());
        g.move(m.san);
        return dangerValue(g);
      };
      // Prefer the node's own plan step, then a little piece coming out, then the cheapest piece.
      const rank = (m: Move) => {
        const i = plan.findIndex((s) => s.from === m.from && s.to === m.to);
        return i >= 0 ? i : plan.length + ((m.piece === "n" || m.piece === "b") && m.from[1] === "1" ? 0 : 1);
      };
      const best = legal.map((m) => ({ m, left: left(m) })).sort((a, b) => a.left - b.left || rank(a.m) - rank(b.m) || PIECE_VALUE[a.m.piece] - PIECE_VALUE[b.m.piece])[0];
      if (best && best.left < hanging) return arrow(best.m);
    }

    const m = firstSafe(chess, plan);
    return m ? arrow(m) : [];
  };

const bishopOut = (c: Chess) => !bishopHome(c);
const pyramidReady = (c: Chess) => has(c, "d4", "w", "p") && has(c, "e3", "w", "p");

const CENTER: PlanStep = { from: "d2", to: "d4" };
const BISHOP: PlanStep = { from: "c1", to: "f4" };
const DOOR: PlanStep = { from: "e2", to: "e3", when: bishopOut };
const KING_KNIGHT: PlanStep = { from: "g1", to: "f3" };
const SIDE_PAWN: PlanStep = { from: "c2", to: "c3", when: pyramidReady };
const QUEEN_KNIGHT: PlanStep = { from: "b1", to: "d2", when: (c) => !has(c, "c2", "w", "p") || !has(c, "d4", "w", "p") };
const OTHER_BISHOP: PlanStep = { from: "f1", to: "d3" };
const OTHER_BISHOP_LOW: PlanStep = { from: "f1", to: "e2" };
const CASTLE: PlanStep = { from: "e1", to: "g1" };
/**
 * The little house: only while the bishop is out on its diagonal and their king's
 * knight could chase it. The engine found it loses time against the c6 knight and
 * f5 bishop pair, and after the bishops are traded, so no hint then.
 */
const HOUSE: PlanStep = {
  from: "h2",
  to: "h3",
  when: (c) => has(c, "f4", "w", "b") && has(c, "f6", "b", "n") && !(has(c, "c6", "b", "n") && (has(c, "f5", "b", "b") || has(c, "e6", "b", "p"))),
};

/** London 1.1's plan: center, bishop out first, door, knight, other bishop, castle. */
export const GATE_PLAN: PlanStep[] = [CENTER, BISHOP, DOOR, KING_KNIGHT, OTHER_BISHOP, CASTLE];
/** London 1.2: the Pawn Pyramid, both knights, then the other bishop and castle. */
export const PYRAMID_PLAN: PlanStep[] = [CENTER, BISHOP, DOOR, SIDE_PAWN, KING_KNIGHT, QUEEN_KNIGHT, OTHER_BISHOP, OTHER_BISHOP_LOW, CASTLE];
/** London 1.3: knight, little house, other bishop, castle, then the pyramid. */
export const HIDEOUT_PLAN: PlanStep[] = [KING_KNIGHT, HOUSE, OTHER_BISHOP, OTHER_BISHOP_LOW, CASTLE, SIDE_PAWN, QUEEN_KNIGHT];
/** London 1.4: little pieces out fast, then castle. */
export const CHAOS_PLAN: PlanStep[] = [CENTER, KING_KNIGHT, BISHOP, DOOR, OTHER_BISHOP, OTHER_BISHOP_LOW, CASTLE, SIDE_PAWN, QUEEN_KNIGHT];
/** London 1.5: the whole fortress. */
export const FORTRESS_PLAN: PlanStep[] = [CENTER, BISHOP, DOOR, SIDE_PAWN, KING_KNIGHT, QUEEN_KNIGHT, OTHER_BISHOP, OTHER_BISHOP_LOW, HOUSE, CASTLE];

/** 1.1's hint arrows. Kept as a named export for the e2e and coach tests. */
export const gateHints = londonHints(GATE_PLAN);

/** For drills and tests: the move a hint arrow shows, as SAN (null if none). */
export function hintSan(chess: Chess, shapes: DrawableShape[]): string | null {
  const s = shapes.find((x) => x.dest);
  if (!s?.dest) return null;
  return legalFrom(chess, s.orig, s.dest)?.san ?? null;
}

const PRAISE_BY_IDEA: Record<PraiseIdea, VoiceLine[]> = {
  center: [LINES.center],
  "bishop-first": [LINES.bishopFirst],
  door: [LINES.doorClosed],
  knights: [LINES.kingKnight, LINES.knightBehind],
  pyramid: [LINES.pyramid],
  "other-bishop": [LINES.otherBishop],
  castle: [LINES.castle],
  house: [LINES.littleHouse, LINES.intoHouse],
  escape: [LINES.escape],
  guard: [LINES.guarded],
  recapture: [LINES.takeBack, LINES.pawnTakesBack, LINES.trade],
  free: [LINES.freePawn, LINES.freePiece],
  "queen-kick": [LINES.queenKick],
  block: [LINES.blockPawn, LINES.blockPiece],
};

/** The praise lines a node with these ideas can say, for its extraLines. */
export const praiseLines = (ideas: readonly PraiseIdea[]): VoiceLine[] => ideas.flatMap((i) => PRAISE_BY_IDEA[i]);

// --- London 1.6: Queen Raid Masters ---------------------------------------------
// The …Qb4+ queen raid after 1…e5 2.dxe5 and the early …Qf6/…Qh4 raid after 1…e6.
// Each step below is the engine's best move (depth 14–16, mostly the only good one) in
// one exact position, so its `when` is narrow on purpose. The generic hints can't find them: after the rook
// chases the queen a pawn looks loose, and the knight's jump guards nothing.

/** A raid move: from/to squares, offered only in the position `when` describes. */
interface RaidStep extends PlanStep {
  when: (chess: Chess) => boolean;
  line: VoiceLine;
}

const englundRaid = (c: Chess) => has(c, "d2", "w", "b") && has(c, "e5", "w", "p");

const RAID_STEPS: RaidStep[] = [
  // The queen grabbed the side pawn: the knight comes out so the queen guards the corner rook.
  { from: "b1", to: "c3", line: LINES.raidKnightOut, when: (c) => englundRaid(c) && has(c, "b2", "b", "q") && has(c, "a1", "w", "r") && has(c, "d1", "w", "q") },
  // Their bishop joins in: the rook chases the queen.
  { from: "a1", to: "b1", line: LINES.raidRookChase, when: (c) => englundRaid(c) && has(c, "b2", "b", "q") && has(c, "b4", "b", "b") && has(c, "c3", "w", "n") },
  // The queen ran to the corner: the knight jumps in, eyeing a fork of king and rook.
  {
    from: "c3",
    to: "d5",
    line: LINES.raidKnightJump,
    when: (c) => englundRaid(c) && has(c, "a3", "b", "q") && has(c, "b4", "b", "b") && has(c, "b1", "w", "r") && has(c, "c7", "b", "p") && has(c, "e8", "b", "k") && has(c, "a8", "b", "r"),
  },
  // Their knight eyes the side pawn next to the king: our knight guards it.
  { from: "f3", to: "d4", line: LINES.raidKnightGuard, when: (c) => englundRaid(c) && has(c, "b2", "b", "q") && has(c, "b4", "b", "n") && has(c, "c3", "w", "n") && has(c, "c2", "w", "p") },
];

const raidStep = (before: Chess, m: Move): RaidStep | undefined => RAID_STEPS.find((s) => s.from === m.from && s.to === m.to && s.when(before));

/** Our pawn took on e5 and the d-pawn is gone (1…e5 2.dxe5): no pyramid to build here. */
const englundPawn = (c: Chess) => has(c, "e5", "w", "p") && !has(c, "d4", "w", "p") && !has(c, "d2", "w", "p");
/**
 * London 1.6: center, bishop out, then the usual. With our pawn on e5 the king's knight
 * comes first (it guards the pawn), the queen's knight goes to c3, the e-pawn takes two
 * steps and the bishop stays low (on d3 it drops a pawn to …Nxd5 in the blueprint).
 */
export const RAID_PLAN: PlanStep[] = [
  CENTER,
  { ...KING_KNIGHT, when: englundPawn },
  BISHOP,
  KING_KNIGHT,
  { from: "b1", to: "c3", when: englundPawn },
  { from: "e2", to: "e4", when: englundPawn },
  { ...OTHER_BISHOP_LOW, when: englundPawn },
  DOOR,
  OTHER_BISHOP,
  OTHER_BISHOP_LOW,
  CASTLE,
  SIDE_PAWN,
  QUEEN_KNIGHT,
];

const raidPlanHints = londonHints(RAID_PLAN);

/** London 1.6: the 1.4 plan, plus the raid answers and the plan steps against the e5 pawn. */
export function isRaidMove(before: Chess, after: Chess, moveSan: string): boolean {
  const m = verbose(before, moveSan);
  if (isChaosMove(before, after, moveSan)) return true;
  return !!m && (!!raidStep(before, m) || RAID_PLAN.some((s) => s.when === englundPawn && s.from === m.from && s.to === m.to && englundPawn(before)));
}

/**
 * After the raid only the corner pawn is loose, to their queen, and nothing of theirs is
 * free: the engine says let it go and keep building (guarding it costs over a pawn).
 */
const onlyCornerPawnLoose = (c: Chess) => {
  const d = piecesInDanger(c.fen(), "w");
  if (d.length !== 1 || d[0].square !== "a2" || !d[0].attackers.every((sq) => c.get(sq)?.type === "q")) return false;
  return !c.moves({ verbose: true }).some((m) => m.captured && (!c.attackers(m.to, "b").length || PIECE_VALUE[m.captured] > PIECE_VALUE[m.piece]));
};

/** London 1.6's hint arrows: a raid answer when one fits, else the usual hints. */
export function raidHints(chess: Chess): DrawableShape[] {
  if (chess.turn() !== "w" || chess.isGameOver()) return [];
  for (const s of RAID_STEPS) {
    if (!s.when(chess)) continue;
    const m = legalFrom(chess, s.from, s.to);
    if (m) return arrow(m);
  }
  if (!chess.inCheck() && onlyCornerPawnLoose(chess)) {
    const m = firstSafe(chess, RAID_PLAN);
    if (m) return arrow(m);
  }
  return raidPlanHints(chess);
}

/** London 1.6 praises these too, after its own raid lines. */
export const RAID_IDEAS: PraiseIdea[] = ["free", "queen-kick", "block", "recapture", "escape", "guard", "center", "bishop-first", "knights", "other-bishop", "castle"];

const raidFallback = londonPraise(RAID_IDEAS);

/** London 1.6's praise: names the raid answer, else the usual praise. */
export function raidPraise(before: Chess, after: Chess, moveSan: string): VoiceLine | null {
  const m = verbose(before, moveSan);
  if (!m) return null;
  if (before.inCheck() && m.piece === "b" && m.from === "f4" && m.to === "d2") return LINES.raidBlock;
  const step = raidStep(before, m);
  if (step) return step.line;
  // The queen left home early, so the pawn beside the king is free.
  if (m.piece === "b" && m.to === "c7" && m.captured === "p" && !has(before, "d8", "b", "q") && !attackedByBlack(before, "c7")) return LINES.raidFreePawn;
  return raidFallback(before, after, moveSan);
}

/** Every line 1.6's praise can say, for its extraLines. */
export const RAID_LINES: VoiceLine[] = [LINES.raidBlock, ...RAID_STEPS.map((s) => s.line), LINES.raidFreePawn, ...praiseLines(RAID_IDEAS)];

// --- London 1.7–1.9: what now? ---------------------------------------------------
// Plans for after the setup: the answer to a bishop trade offer (1.7), the knight jump
// into the middle (1.8) and the pawn break (1.9). A plan here is a short list of steps,
// each tied by its `when` to the kind of position the engine checked it in (depth
// 14–16; the findings are next to each node in index.ts). Where no step fits, any
// sound move is fine: these positions have several good moves, and the engine grades.

/** A plan step and the line that praises it (null: a routine move, a chime). */
interface NamedStep extends PlanStep {
  when: (chess: Chess) => boolean;
  line: VoiceLine | null;
  /** The step also stands when we are behind in material (a fork that wins it back). */
  behind?: true;
}

const empty = (c: Chess, sq: Square) => !c.get(sq);
/** A Black knight or pawn is chasing the piece on `sq` (a bishop guarded by a pawn still has to move). */
const chased = (c: Chess, sq: Square) => c.attackers(sq, "b").some((a) => ["n", "p"].includes(c.get(a)?.type ?? ""));
/** Something of theirs is simply free: nothing guards it (as in londonHints, not the center pawn taking toward the side). */
const freeCapture = (c: Chess) =>
  c.moves({ verbose: true }).some((m) => m.captured && c.attackers(m.to, "b").length === 0 && !(m.piece === "p" && m.from === "d4" && m.to === "c5"));

interface Fit {
  move: Move;
  step: NamedStep;
}

/**
 * The plan moves in this position: the steps that fit, are legal, and leave nothing
 * newly hanging. `want` is the one the hint arrow shows; `all` are the ones that count
 * as the plan (the order of two building moves is the player's choice).
 *   • A step that takes something stands alone (it is the right way to take back).
 *   • When something of theirs is free, or of ours is in danger and the step doesn't
 *     help, or we are behind in material (take back first), there is no plan move:
 *     the usual hints and the engine take over.
 */
function planMoves(chess: Chess, steps: NamedStep[]): { want: Fit | null; all: Fit[] } {
  const none = { want: null, all: [] };
  if (chess.turn() !== "w" || chess.inCheck()) return none;
  const danger = dangerValue(chess);
  const behind = material(chess, "w") < material(chess, "b");
  const fits = steps.flatMap((step) => {
    if (!step.when(chess)) return [];
    const move = legalFrom(chess, step.from, step.to);
    if (!move || !safe(chess, move)) return [];
    if (danger > 0) {
      const g = new Chess(chess.fen());
      g.move(move.san);
      if (dangerValue(g) >= danger) return [];
    }
    return [{ move, step }];
  });
  const taking = fits.find((f) => f.move.captured);
  if (taking) return { want: taking, all: [taking] };
  if (freeCapture(chess)) return none;
  const all = behind ? fits.filter((f) => f.step.behind) : fits;
  return { want: all[0] ?? null, all };
}

const urgentHints = londonHints([]);
const same = (f: Fit, m: Move) => f.move.from === m.from && f.move.to === m.to;

/** Hint arrows for a plan node: out of check first, then the plan step, then the usual (free things, chased or hanging pieces). */
export const planHints =
  (steps: NamedStep[]) =>
  (chess: Chess): DrawableShape[] => {
    if (chess.turn() !== "w" || chess.isGameOver()) return [];
    const { want } = planMoves(chess, steps);
    return want ? arrow(want.move) : urgentHints(chess);
  };

/**
 * "Our plan" for a plan node: where steps fit, one of them (or, unless the step is the
 * right way to take back, a move that gets out of real danger); anywhere else every
 * sound move counts.
 */
export const isPlanMove =
  (steps: NamedStep[]) =>
  (before: Chess, after: Chess, moveSan: string): boolean => {
    const m = verbose(before, moveSan);
    if (!m) return false;
    const { want, all } = planMoves(before, steps);
    if (!want || all.some((f) => same(f, m))) return true;
    return !want.move.captured && dangerValue(before) > 0 && dangerValue(after) < dangerValue(before);
  };

/** What a plan node praises besides its own steps. */
export const PLAN_IDEAS: PraiseIdea[] = ["free", "recapture", "escape", "guard", "block", "castle"];
const planFallback = londonPraise(PLAN_IDEAS);

/** Praise for a plan node: the step's own line, else the usual praise. */
export const planPraise =
  (steps: NamedStep[]) =>
  (before: Chess, after: Chess, moveSan: string): VoiceLine | null => {
    const m = verbose(before, moveSan);
    if (!m) return null;
    const fit = planMoves(before, steps).all.find((f) => same(f, m));
    return fit ? fit.step.line : planFallback(before, after, moveSan);
  };

/** Every line a plan node's praise can say, for its extraLines. */
export const planLines = (steps: NamedStep[]): VoiceLine[] => [...new Set([...steps.flatMap((s) => (s.line ? [s.line] : [])), ...praiseLines(PLAN_IDEAS)])];

/** 1.7: the bishop stepped back, or was taken there and the rook's pawn took back. */
const steppedBack = (c: Chess) => has(c, "g3", "w", "b") || (has(c, "g3", "w", "p") && !has(c, "h2", "w", "p"));

/**
 * London 1.7: their bishop offers a trade, ours steps back; if they take, the rook's pawn
 * takes back (the other pawn loses most of a pawn). Then the usual building, ending with
 * the knight jump. No castling step: after the pawn takes back the rook wants its open file.
 */
export const STEP_BACK_STEPS: NamedStep[] = [
  { from: "f4", to: "g3", line: LINES.stepBack, when: (c) => has(c, "f4", "w", "b") && has(c, "d6", "b", "b") && has(c, "h2", "w", "p") && has(c, "e3", "w", "p") },
  { from: "h2", to: "g3", line: LINES.openRoad, when: (c) => c.get("g3")?.color === "b" },
  { from: "c2", to: "c3", line: LINES.pyramid, when: (c) => steppedBack(c) && has(c, "c5", "b", "p") && pyramidReady(c) },
  { from: "b1", to: "d2", line: LINES.knightBehind, when: steppedBack },
  { from: "f1", to: "d3", line: null, when: (c) => steppedBack(c) && has(c, "d2", "w", "n") },
  { from: "f3", to: "e5", line: LINES.outpost, when: (c) => steppedBack(c) && has(c, "d3", "w", "b") && has(c, "d2", "w", "n") && has(c, "d4", "w", "p") && empty(c, "e5") },
];

/**
 * London 1.8: the knight jumps into the middle (pawn and bishop both guard it). If they
 * trade knights the pawn takes back and chases their other knight off; with that guard
 * gone the queen swings toward their king and the second knight follows.
 */
export const OUTPOST_STEPS: NamedStep[] = [
  { from: "d4", to: "e5", line: LINES.pawnKick, when: (c) => has(c, "e5", "b", "n") && has(c, "f6", "b", "n") },
  {
    from: "f3",
    to: "e5",
    line: LINES.outpost,
    when: (c) => empty(c, "e5") && has(c, "d4", "w", "p") && has(c, "f4", "w", "b") && has(c, "d2", "w", "n") && castled(c) && !chased(c, "f4") && !has(c, "c7", "b", "q"),
  },
  {
    from: "d1",
    to: "g4",
    line: LINES.queenSwing,
    // Not with their knight on e4: there the queen swing needs an only-move a few moves on.
    when: (c) =>
      has(c, "e5", "w", "p") && !has(c, "d4", "w", "p") && !has(c, "f6", "b", "n") && !has(c, "h5", "b", "n") && !has(c, "e4", "b", "n") && has(c, "d2", "w", "n") && has(c, "g8", "b", "k"),
  },
  {
    from: "d2",
    to: "f3",
    line: LINES.joinAttack,
    // Once they have answered the queen (king to the corner, or the pawn up). If they
    // ignore her there is something stronger, and the engine's clue shows it.
    when: (c) => has(c, "g4", "w", "q") && has(c, "e5", "w", "p") && (has(c, "h8", "b", "k") || has(c, "g6", "b", "p")),
  },
];

/** 1.9's setup: pieces out, castled, the dark bishops traded off, their center pawn still there and not yet side by side with a second one. */
const doorReady = (c: Chess) => has(c, "d3", "w", "b") && has(c, "d2", "w", "n") && has(c, "d4", "w", "p") && has(c, "d5", "b", "p") && !has(c, "e5", "b", "p") && has(c, "g1", "w", "k");

/**
 * London 1.9: the rook goes behind the door pawn, then the pawn pushes and opens the
 * game. If they take the pawn the knight takes back; if they take the other pawn
 * instead, the door pawn steps on and forks queen and knight.
 */
export const DOOR_STEPS: NamedStep[] = [
  { from: "d2", to: "e4", line: LINES.knightBack, when: (c) => has(c, "e4", "b", "p") && has(c, "e1", "w", "r") },
  { from: "e4", to: "e5", line: LINES.pawnFork, behind: true, when: (c) => has(c, "e4", "w", "p") && empty(c, "e5") && has(c, "d6", "b", "q") && has(c, "f6", "b", "n") },
  { from: "f1", to: "e1", line: LINES.rookBehind, when: (c) => doorReady(c) && has(c, "e3", "w", "p") && empty(c, "e4") && !bishopHome(c) && !has(c, "f4", "w", "b") },
  { from: "e3", to: "e4", line: LINES.openDoor, when: (c) => doorReady(c) && has(c, "e1", "w", "r") && empty(c, "e4") },
];

/** A plan node's own goal. */
export type PlanGoal = "step-back" | "outpost" | "open-door";

/**
 * Star 2 for a plan node: the plan's key move was played at some point, and no
 * material was lost doing it (1.7 also wants the little pieces out, as it starts early).
 */
export const planStructure =
  (startFen: string, goal: PlanGoal) =>
  (chess: Chess, history: string[]): MilestoneCheckResult => {
    const white = replay(startFen, history).filter((m) => m.color === "w");
    const own =
      goal === "step-back"
        ? white.some((m) => m.to === "g3" && ((m.piece === "b" && m.from === "f4") || (m.piece === "p" && m.from === "h2")))
        : goal === "outpost"
          ? white.some((m) => m.piece === "n" && m.to === "e5")
          : white.some((m) => m.piece === "p" && m.from === "e3" && m.to === "e4");
    const checks = [own, material(chess, "w") >= material(chess, "b")];
    if (goal === "step-back") checks.push(minorsOut(chess) >= 3);
    const done = checks.filter(Boolean).length;
    return { achieved: done === checks.length, progressRatio: done / checks.length, celebrationShapes: [] };
  };
