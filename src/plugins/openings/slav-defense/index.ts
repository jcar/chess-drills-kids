// The Slav Defense (Black against 1.d4 and 2.c4; its badge art is "the Slav Wall").
// SPEC §12, round 6. Every blueprint, branch and drill answer below was run through
// Stockfish (depth 14–16) before it was written; `npm run validate` re-checks the
// engineCheckedLines. The plan itself is one list of steps in predicates.ts.
//
// How the lessons were found: a script walked the real-games tree (sub-1000 Lichess,
// public/data/explorer/slav-defence.json) from 1.d4 d5 2.c4, played the hint for Black
// against every reply seen in at least one game in 500, and engine-checked each hint
// (89 hints; none loses more than 45 cp, three lose 31–44).
//
// Engine findings that shaped the lessons (cp lost against the best move, depth 14):
//   - 2…c6 costs 2, and 3…Nf6 0–4 against everything but an early bishop (below).
//   - The bishop comes out (…Bf5) only while no White knight is on c3 and their own
//     queen's bishop is at home (3.Nf3 Nf6 4.e3, or 3.e3): 0 there. With a knight on c3
//     first, …Bf5 loses 70–90 (Qb3 hits the side pawn and the center pawn together), so
//     the door closes first (…e6 0–2) and the bishop comes out later by the side door
//     (…b6, …Bb7), or straight out again once the door pawn has taken back on d5.
//   - Qb3 against the bishop that came out: …Qc8 costs 6–33 in every setup tried. …Qc7
//     is a little better with the pawns unswapped (6–12) but once they are swapped it is
//     hit by Nb5 or a rook (up to 86 two moves later); …Qb6 loses 47 after a swap. One
//     square for every case: next door.
//   - Nh4 chasing the bishop: …Bg6 and …hxg6 (toward the middle) cost 0–21. With the
//     little house built (…h6, 0–14 when their knight is on f3) the bishop steps into it.
//   - Exchange (3.cxd5 cxd5): the door closes first here too (…Bf5 is unreliable on the
//     open lane). After Bf4, Nb5 threatens a fork with check beside the queen (played in
//     16% of those games): …Bb4+ first (0–14), and …Na6 would lose 62. If their bishop
//     blocks, trade it (castling instead loses 96).
//   - They push past (3.c5): …e5! at once (0; after dxe5 Bxc5 Black is nearly a pawn
//     better). The open game after it has no short rule: walking knight-and-castle steps
//     through the tree gave hints that lost 45–180, so the lesson shows a model game and
//     the hints stop after the bishop takes back. A later push (after …Nf6) is poked with
//     …b6 (4–25); if they leave the pawn there, …bxc5 wins it. If they don't take after
//     the strike, …exd4 (0–29) unless a pawn on b4 backs the pusher (then only …a5 is
//     good, so the bot is steered off that).
//   - An early bishop (Bf4 or Bg5 while their door pawn is at home and their side pawn
//     still on c4; one game in five). The engine's move is …dxc4 (the side pawn really is
//     loose), but holding it takes …b5 and then a different only-move against each try
//     (…Qb6, …b4, …e6 or …Bb4 after a4); the other try, …Ne4 against Bg5, is within 26
//     and then turns into queen-and-knight tactics where the simple follow-ups lose
//     60–110. Both are too sharp for this app (calm lines only). Lesson 4.7 teaches the
//     calm choice instead: the same wall, door first (…e6), then …Be7 against the
//     bishop on g5 and …Bd6 (offer the trade) against the one on f4. That one move costs
//     59–77 against the grab and leaves Black 0.3–0.5 behind, where a normal game
//     starts; every hint after it, across 220 positions of the real-games tree, is back
//     within 45. It is declared with `isCalmChoice` (types.ts), so the coach grades it as
//     a good move and validate holds it to the wider limit. Lessons 4.1–4.6 still steer
//     the bot off the early bishop; 4.7 steers it on.
//     With their bishop already on f4 the poke against a pushed pawn fails (54–90, and
//     up to 278 after a second poke), so there the plan just keeps building; and if their
//     knight jumps in between the two bishops (Ne5) only castling is hinted (…Nbd7 walks
//     into a pawn push at our bishop and lost 210–232).
//     The Exchange with Bg5 before …e6: …e6 costs 44 (best is …Ne4).
//   - 3.Nc3 e6 (door before knight) was rejected: 4.e4 is a real gambit there.

import type { Square } from "chess.js";
import type { BlueprintStep, BranchBias, DrawableShape, OpeningNode, OpeningPlugin, VoiceLine } from "../../types.ts";
import { START_FEN, after } from "../../../chess/position.ts";
import { assets } from "./assets.ts";
import { LINES, isSlavCalm, isSlavMove, planLines, slavHints, slavPlanStructure, slavPraise, slavStructure } from "./predicates.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `slav-defense.${voiceId}`, voiceText });

const SHARED = {
  castle: v("castle", "Castle! Your king is safe behind your wall."),
  knightGuards: v("knight-guards", "Knight out! Now two friends guard your center pawn."),
  dontTake: v("dont-take", "Their side pawn pokes your center pawn. Don't take it!"),
};

const arrow = (orig: Square, dest: Square, brush: DrawableShape["brush"] = "emerald"): DrawableShape[] => [{ orig, dest, brush }];
const step = (moveSan: string, shapes: DrawableShape[] = [], voice?: VoiceLine): BlueprintStep => ({ moveSan, shapes, ...(voice ? { voice } : {}) });

/** A review position (moves from the start, the player to move) and the plan's answer there. */
export type Drill = [position: string, answer: string];
const drillLines = (drills: Drill[]) => drills.map(([position, answer]) => `${position} ${answer}`);

// --- steering the bot -------------------------------------------------------------
// Bonuses are large on purpose: in the real-games phase a move's weight is its share of
// games times e^(bonus / temperature), so 900 makes a move near certain and −900 removes
// it; past the data the shallow engine search needs 300+ to follow a line nine times in ten.

/** Every lesson: they play the side pawn (22% of real games), and never the early bishop. */
const ALWAYS: BranchBias[] = [
  { at: "d4 d5", bonusesCp: { c4: 900 } },
  { at: "d4 d5 c4 c6", bonusesCp: { Bf4: -900, Bg5: -900 } },
  { at: "d4 d5 c4 c6 Nc3 Nf6", bonusesCp: { Bg5: -900, Bf4: -900 } },
  { at: "d4 d5 c4 c6 Nf3 Nf6", bonusesCp: { Bg5: -900, Bf4: -900 } },
  { at: "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6", bonusesCp: { Bf4: -900 } },
  { at: "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6", bonusesCp: { Bg5: -900 } },
  { at: "d4 d5 c4 c6 cxd5 cxd5 Nf3 Nf6", bonusesCp: { Bg5: -900 } },
];

/** A lesson's own steering on top of ALWAYS (the bot reads one entry per position, so they are merged). */
function steer(...own: BranchBias[]): BranchBias[] {
  const byPosition = new Map<string, Record<string, number>>();
  for (const b of [...ALWAYS, ...own]) byPosition.set(b.at, { ...byPosition.get(b.at), ...b.bonusesCp });
  return [...byPosition].map(([at, bonusesCp]) => ({ at, bonusesCp }));
}

// --- 4.1 Hold the Middle ------------------------------------------------------------

const HOLD = {
  outro: v("hold.outro", "Center pawn, helper pawn, knight, then bishop out before the door closes!"),
  guided: v("hold.guided", "Your turn! Hold the middle with your helper pawn."),
  recall: v("hold.recall", "No hints now. Show me how you hold the middle!"),
};

export const HOLD_DRILLS: Drill[] = [
  ["d4", "d5"],
  ["d4 d5 c4", "c6"],
  ["d4 d5 c4 c6 Nf3", "Nf6"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3", "Bf5"],
  ["d4 d5 c4 c6 e3 Nf6 Nf3", "Bf5"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3", "e6"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3", "Bxd3"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 cxd5", "cxd5"],
];

const holdTheMiddle: OpeningNode = {
  id: "slav-defense.hold-the-middle",
  order: 1,
  title: "Hold the Middle",
  bookName: "Slav Defense: 1.d4 d5 2.c4 c6",
  shortLabel: "Helper",
  kind: "concept",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "d4",
  blueprintSteps: [
    step("d4"),
    step("d5", arrow("d7", "d5"), LINES.centerPawn),
    step("c4", arrow("c4", "d5", "crimson"), SHARED.dontTake),
    step("c6", [...arrow("c7", "c6", "gold"), { orig: "d5", brush: "gold" }], LINES.helperPawn),
    step("Nf3"),
    step("Nf6", [...arrow("g8", "f6"), ...arrow("f6", "d5", "gold")], SHARED.knightGuards),
    step("e3"),
    step("Bf5", arrow("c8", "f5", "gold"), LINES.bishopOut),
    step("Nc3"),
    step("e6", [...arrow("e7", "e6"), { orig: "c6", brush: "gold" }, { orig: "d5", brush: "gold" }, { orig: "e6", brush: "gold" }], LINES.closeDoor),
    step("Bd3", arrow("d3", "f5", "crimson")),
    step("Bxd3", arrow("f5", "d3", "gold"), LINES.fairTrade),
    step("Qxd3"),
    step("Nbd7", arrow("b8", "d7")),
    step("O-O"),
    step("Be7", arrow("f8", "e7")),
    step("b3"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: HOLD.outro,
  guidedPrompt: HOLD.guided,
  recallPrompt: HOLD.recall,
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: steer(
    { at: "d4 d5 c4 c6", bonusesCp: { Nf3: 500, e3: 400, Nc3: -600, cxd5: -400, c5: -500 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6", bonusesCp: { e3: 700, Nc3: -600, cxd5: -400, c5: -400 } },
    { at: "d4 d5 c4 c6 e3 Nf6", bonusesCp: { Nf3: 600, Nc3: -600, Bd3: -900, cxd5: -400, c5: -400 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5", bonusesCp: { Nc3: 300, Bd3: 300, Qb3: -600, cxd5: -300, c5: -300 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6", bonusesCp: { Bd3: 300, Be2: 200, Qb3: -500, cxd5: -300 } },
  ),
  isThemeMove: isSlavMove,
  evaluateStructure: slavStructure("helper", "bishop-out"),
  praise: slavPraise,
  bossMoves: 12,
  reviewDrills: HOLD_DRILLS.map(([position]) => position),
  guidedHintShapes: slavHints,
  bossPersonas: ["club-starter", "scholastic"],
  engineCheckedLines: [
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Be7 b3 O-O",
    "d4 d5 c4 c6 e3 Nf6 Nf3 Bf5 Bd3 Bxd3 Qxd3 e6 O-O Nbd7 Nc3 Be7",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Be2 h6 O-O Nbd7",
    "d4 d5 c4 c6 Nf3 Nf6 Nbd2 Bf5 e3 e6 Be2 h6 O-O Nbd7 b3 Be7",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 cxd5 cxd5 Nc3 e6 Bd3 Bxd3 Qxd3 Nc6 O-O Be7",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 cxd5 cxd5 Bb5+ Nbd7 O-O e6 Nc3 Be7",
    // The other good square for the king's bishop counts as the plan too.
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Bd6",
    ...drillLines(HOLD_DRILLS),
  ],
  extraLines: planLines,
};

// --- 4.2 Guard the Side Pawn --------------------------------------------------------

const GUARD = {
  qb3: v("guard.bp.qb3", "Their queen eyes the side pawn your bishop left behind."),
  nh4: v("guard.bp.nh4", "Now their knight chases your bishop."),
  outro: v("guard.outro", "Queen next door guards the side pawn. A chased bishop steps back!"),
  guided: v("guard.guided", "Your turn! Watch for their queen, and guard your side pawn."),
  recall: v("guard.recall", "No hints now. Keep your side pawn and your bishop safe!"),
};

export const GUARD_DRILLS: Drill[] = [
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3", "Qc8"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Qb3", "Qc8"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3", "e6"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3 e6 Nh4", "Bg6"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3 e6 Nh4 Bg6 Nxg6", "hxg6"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Be2", "h6"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Be2 h6 O-O Nbd7 Nh4", "Bh7"],
];

const guardTheSidePawn: OpeningNode = {
  id: "slav-defense.guard-the-side-pawn",
  order: 2,
  title: "Guard the Side Pawn",
  bookName: "Slav Defense: Qb3 Qc8, and Nh4 Bg6",
  shortLabel: "Guard",
  kind: "tactics",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "d4",
  blueprintSteps: [
    step("d4"),
    step("d5", arrow("d7", "d5")),
    step("c4"),
    step("c6", arrow("c7", "c6")),
    step("Nf3"),
    step("Nf6", arrow("g8", "f6")),
    step("e3"),
    step("Bf5", arrow("c8", "f5", "gold"), LINES.bishopOut),
    step("Qb3", arrow("b3", "b7", "crimson"), GUARD.qb3),
    step("Qc8", [...arrow("d8", "c8", "gold"), ...arrow("c8", "b7", "emerald")], LINES.guardSidePawn),
    step("Nc3"),
    step("e6", arrow("e7", "e6"), LINES.closeDoor),
    step("Nh4", arrow("h4", "f5", "crimson"), GUARD.nh4),
    step("Bg6", arrow("f5", "g6", "gold"), LINES.bishopBack),
    step("Nxg6"),
    step("hxg6", arrow("h7", "g6", "gold"), LINES.towardMiddle),
    step("Be2"),
    step("Nbd7", arrow("b8", "d7")),
    step("O-O"),
    step("Be7", arrow("f8", "e7")),
    step("Bd2"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: GUARD.outro,
  guidedPrompt: GUARD.guided,
  recallPrompt: GUARD.recall,
  stageMoves: { guided: 6, recall: 6 },
  opponentBranchBiases: steer(
    { at: "d4 d5 c4 c6", bonusesCp: { Nf3: 500, e3: 400, Nc3: -600, cxd5: -400, c5: -500 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6", bonusesCp: { e3: 700, Nc3: -600, cxd5: -400, c5: -400, g3: -300 } },
    { at: "d4 d5 c4 c6 e3 Nf6", bonusesCp: { Nf3: 600, Nc3: -600, Bd3: -900, cxd5: -400, c5: -400 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5", bonusesCp: { Qb3: 900, Nc3: 300, cxd5: -400, c5: -300 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6", bonusesCp: { Qb3: 700, Nh4: 700, cxd5: -400 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8", bonusesCp: { Nc3: 500, Nbd2: 200, cxd5: -500, Ne5: -300 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3 e6", bonusesCp: { Nh4: 600, Be2: 300, Bd2: 300, cxd5: -500 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3 e6 Nh4 Bg6", bonusesCp: { Nxg6: 500 } },
  ),
  isThemeMove: isSlavMove,
  evaluateStructure: slavStructure("bishop-out", "side-pawn"),
  praise: slavPraise,
  bossMoves: 12,
  reviewDrills: GUARD_DRILLS.map(([position]) => position),
  guidedHintShapes: slavHints,
  bossPersonas: ["club-starter", "queen-rusher"],
  engineCheckedLines: [
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3 e6 Nh4 Bg6 Nxg6 hxg6 Be2 Nbd7 O-O Be7 Bd2 O-O",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3 e6 Bd2 h6 Be2 Nbd7 O-O Be7 Rac1 O-O",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Qb3 Qc8 Be2 h6 O-O Nbd7 Bd2 Be7",
    "d4 d5 c4 c6 e3 Nf6 Nf3 Bf5 Qb3 Qc8 Nc3 e6 Be2 h6 O-O Nbd7 Bd2 Be7",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4 Bg6 Nxg6 hxg6 Bd3 Nbd7 O-O Be7",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Be2 h6 O-O Nbd7 Nh4 Bh7",
    // Their queen takes the guarded pawn, and after the pawns are swapped.
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 Nc3 e6 Qxb7 Qxb7",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 cxd5 cxd5 Qb3 Qc8 Nc3 e6 Bd2 Nc6 Be2 Be7 O-O O-O",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 cxd5 cxd5 Nc3 e6 Qb3 Qc8 Bb5 Nc6 O-O Be7 Bd2 O-O",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3 Qc8 c5 b6 Nc3 bxc5",
    ...drillLines(GUARD_DRILLS),
  ],
  extraLines: planLines,
};

// --- 4.3 The Bishop Waits -----------------------------------------------------------

const WAIT = {
  nc3: v("wait.bp.nc3", "This knight hits your center pawn right away."),
  bg5: v("wait.bp.bg5", "Their bishop pins your knight to your queen."),
  outro: v("wait.outro", "Knight on your pawn? Door first. The bishop comes out the side door later."),
  guided: v("wait.guided", "Your turn! Look for their knight before your bishop moves."),
  recall: v("wait.recall", "No hints now. Does the bishop go out, or wait?"),
};

export const WAIT_DRILLS: Drill[] = [
  ["d4 d5 c4 c6 Nc3", "Nf6"],
  ["d4 d5 c4 c6 Nc3 Nf6 Nf3", "e6"],
  ["d4 d5 c4 c6 Nc3 Nf6 e3", "e6"],
  ["d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5", "Be7"],
  ["d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 cxd5", "exd5"],
  ["d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 cxd5 exd5 Bg5 Be7 e3", "Bf5"],
  ["d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Be7 e3 O-O Bd3 Nbd7 O-O", "h6"],
  ["d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 e3 Nbd7 Bd3 Be7 O-O O-O b3", "b6"],
  ["d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 e3 Nbd7 Bd3 Be7 O-O O-O b3 b6 Bb2", "Bb7"],
];

const theBishopWaits: OpeningNode = {
  id: "slav-defense.the-bishop-waits",
  order: 3,
  title: "The Bishop Waits",
  bookName: "Semi-Slav setup: 3.Nc3 Nf6 4.Nf3 e6",
  shortLabel: "Wait",
  kind: "concept",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "d4",
  blueprintSteps: [
    step("d4"),
    step("d5", arrow("d7", "d5")),
    step("c4"),
    step("c6", arrow("c7", "c6")),
    step("Nc3", arrow("c3", "d5", "crimson"), WAIT.nc3),
    step("Nf6", arrow("g8", "f6")),
    step("Nf3"),
    step("e6", [...arrow("e7", "e6", "gold"), { orig: "c8", brush: "sapphire" }], LINES.doorFirst),
    step("Bg5", [...arrow("g5", "f6", "crimson"), ...arrow("f6", "d8", "crimson")], WAIT.bg5),
    step("Be7", arrow("f8", "e7", "gold"), LINES.breakPin),
    step("e3"),
    step("O-O", arrow("e8", "g8"), SHARED.castle),
    step("Bd3"),
    step("Nbd7", arrow("b8", "d7")),
    step("O-O"),
    step("h6", arrow("h7", "h6", "gold"), LINES.askBishop),
    step("Bh4"),
    step("b6", arrow("b7", "b6", "gold"), LINES.sideDoor),
    step("Rc1"),
    step("Bb7", arrow("c8", "b7", "gold"), LINES.outSideDoor),
  ],
  blueprintOutro: WAIT.outro,
  guidedPrompt: WAIT.guided,
  recallPrompt: WAIT.recall,
  stageMoves: { guided: 5, recall: 6 },
  opponentBranchBiases: steer(
    { at: "d4 d5 c4 c6", bonusesCp: { Nc3: 800, Nf3: 300, e3: -300, cxd5: -500, c5: -500 } },
    { at: "d4 d5 c4 c6 Nc3 Nf6", bonusesCp: { Nf3: 400, e3: 300, cxd5: -400, c5: -400, f3: -300 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6", bonusesCp: { Nc3: 900, e3: -400, cxd5: -400, c5: -400 } },
    { at: "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6", bonusesCp: { Bg5: 200, e3: 300, cxd5: 200, c5: -300 } },
    { at: "d4 d5 c4 c6 Nc3 Nf6 e3 e6", bonusesCp: { Nf3: 400, Bd3: 300, c5: -300 } },
    { at: "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Be7", bonusesCp: { e3: 300, Bxf6: 100, e4: -300 } },
  ),
  isThemeMove: isSlavMove,
  evaluateStructure: slavStructure("helper", "door-first"),
  praise: slavPraise,
  bossMoves: 12,
  reviewDrills: WAIT_DRILLS.map(([position]) => position),
  guidedHintShapes: slavHints,
  bossPersonas: ["club-starter", "scholastic"],
  engineCheckedLines: [
    "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Be7 e3 O-O Bd3 Nbd7 O-O h6 Bh4 b6 Rc1 Bb7",
    "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 e3 Nbd7 Bd3 Be7 O-O O-O b3 b6 Bb2 Bb7",
    "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Be7 e3 O-O Bd3 Nbd7 O-O h6 Bxf6 Bxf6",
    "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Be7 Bxf6 Bxf6 e3 O-O Bd3 Nd7",
    "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 cxd5 exd5 Bg5 Be7 e3 Bf5 Bd3 Bxd3 Qxd3 O-O O-O Nbd7",
    "d4 d5 c4 c6 Nc3 Nf6 e3 e6 Nf3 Nbd7 Bd3 Be7 O-O O-O e4 dxe4 Nxe4 Nxe4 Bxe4 Nf6",
    "d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 e3 Nbd7 b3 Bd6 Bb2 O-O",
    "d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Qc2 Be7 Bd3 O-O O-O b6",
    ...drillLines(WAIT_DRILLS),
  ],
  extraLines: planLines,
};

// --- 4.4 Swap in the Middle ---------------------------------------------------------

const SWAP = {
  cxd5: v("swap.bp.cxd5", "They take your center pawn. Who takes back?"),
  e6: v("swap.bp.e6", "The side lane is open now, so the door closes first."),
  nb5: v("swap.bp.nb5", "Sneaky! Knight and bishop both aim at the square beside your queen."),
  outro: v("swap.outro", "Helper pawn takes back, door first, and watch for sneaky knight jumps!"),
  guided: v("swap.guided", "Your turn! When they take, take back with the helper pawn."),
  recall: v("swap.recall", "No hints now. Take back the right way and get castled!"),
};

export const SWAP_DRILLS: Drill[] = [
  ["d4 d5 c4 c6 cxd5", "cxd5"],
  ["d4 d5 c4 c6 cxd5 cxd5 Nc3", "Nf6"],
  ["d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3", "e6"],
  ["d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4", "e6"],
  ["d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 e6 Nb5", "Bb4+"],
  ["d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Bf4 Nc6 Nb5", "Bb4+"],
  ["d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Bf4 Nc6 Nb5 Bb4+ Bd2", "Bxd2+"],
  ["d4 d5 c4 c6 cxd5 cxd5 Qa4+", "Nc6"],
];

const swapInTheMiddle: OpeningNode = {
  id: "slav-defense.swap-in-the-middle",
  order: 4,
  title: "Swap in the Middle",
  bookName: "Exchange Slav: 3.cxd5 cxd5",
  shortLabel: "Swap",
  kind: "concept",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "d4",
  blueprintSteps: [
    step("d4"),
    step("d5", arrow("d7", "d5")),
    step("c4"),
    step("c6", arrow("c7", "c6")),
    step("cxd5", arrow("c4", "d5", "crimson"), SWAP.cxd5),
    step("cxd5", arrow("c6", "d5", "gold"), LINES.helperTakes),
    step("Nc3"),
    step("Nf6", arrow("g8", "f6")),
    step("Nf3"),
    step("e6", [...arrow("e7", "e6", "gold"), ...arrow("c1", "c8", "sapphire")], SWAP.e6),
    step("Bf4"),
    step("Nc6", arrow("b8", "c6")),
    step("Nb5", [...arrow("b5", "c7", "crimson"), ...arrow("f4", "c7", "crimson")], SWAP.nb5),
    step("Bb4+", arrow("f8", "b4", "gold"), LINES.checkFirst),
    step("Bd2"),
    step("Bxd2+", arrow("b4", "d2", "gold"), LINES.fairTrade),
    step("Qxd2"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: SWAP.outro,
  guidedPrompt: SWAP.guided,
  recallPrompt: SWAP.recall,
  stageMoves: { guided: 5, recall: 6 },
  opponentBranchBiases: steer(
    { at: "d4 d5 c4 c6", bonusesCp: { cxd5: 900 } },
    { at: "d4 d5 c4 c6 cxd5 cxd5", bonusesCp: { Nc3: 300, Nf3: 300, Bf4: 100, e4: -300 } },
    { at: "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6", bonusesCp: { Nf3: 300, Bf4: 300, e4: -300 } },
    { at: "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6", bonusesCp: { Bf4: 500, e3: 100 } },
    { at: "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 e6", bonusesCp: { Nb5: 300, Nf3: 300, e3: 200 } },
    { at: "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Bf4 Nc6", bonusesCp: { Nb5: 500, e3: 400 } },
    { at: "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Bf4 Nc6 Nb5 Bb4+", bonusesCp: { Bd2: 400, Nd2: 300, Nc3: 300 } },
  ),
  isThemeMove: isSlavMove,
  evaluateStructure: slavStructure("helper", "took-back"),
  praise: slavPraise,
  bossMoves: 12,
  reviewDrills: SWAP_DRILLS.map(([position]) => position),
  guidedHintShapes: slavHints,
  bossPersonas: ["club-starter", "scholastic"],
  engineCheckedLines: [
    "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Bf4 Nc6 Nb5 Bb4+ Bd2 Bxd2+ Qxd2 O-O",
    "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Bf4 Nc6 e3 Be7 Bd3 O-O O-O",
    "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 e6 e3 Nc6 Nf3 Be7 Bd3 O-O",
    "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 e6 Nb5 Bb4+ Nc3 O-O",
    "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 e6 Nb5 Bb4+ Bd2 Bxd2+ Qxd2 O-O",
    "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Bf4 Nc6 Nb5 Bb4+ Nd2 O-O a3 Bxd2+",
    "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 e6 Bg5 Be7 e3 O-O Bd3 Nc6 O-O h6",
    "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 e3 e6 Nf3 Nc6 Bd3 Be7 O-O O-O",
    "d4 d5 c4 c6 cxd5 cxd5 Qa4+ Nc6 Nc3 Nf6 Nf3 e6 Bf4 Be7",
    "d4 d5 c4 c6 cxd5 cxd5 Nf3 Nf6 Bf4 e6 e3 Nc6 Nc3 Be7 Bd3 O-O",
    ...drillLines(SWAP_DRILLS),
  ],
  extraLines: planLines,
};

// --- 4.5 They Push Past -------------------------------------------------------------

const PUSH = {
  c5: v("push.bp.c5", "They push past! Now nothing pokes your center pawn."),
  dxe5: v("push.bp.dxe5", "They grab a pawn. But look what they left behind!"),
  knights: v("push.bp.knights", "Now two knights gang up on the pawn that's stuck out front."),
  falls: v("push.bp.falls", "And it falls. You are a pawn ahead!"),
  outro: v("push.outro", "When they push past, strike in the middle or poke the pawn!"),
  guided: v("push.guided", "Your turn! If their pawn pushes past, strike in the middle."),
  recall: v("push.recall", "No hints now. What do you do when they push past?"),
};

export const PUSH_DRILLS: Drill[] = [
  ["d4 d5 c4 c6 c5", "e5"],
  ["d4 d5 c4 c6 c5 e5 dxe5", "Bxc5"],
  ["d4 d5 c4 c6 c5 e5 Nc3", "exd4"],
  ["d4 d5 c4 c6 Nf3 Nf6 c5", "b6"],
  ["d4 d5 c4 c6 Nc3 Nf6 c5", "b6"],
  ["d4 d5 c4 c6 Nf3 Nf6 c5 b6 cxb6", "axb6"],
  ["d4 d5 c4 c6 Nf3 Nf6 c5 b6 b4", "a5"],
  ["d4 d5 c4 c6 Nf3 Nf6 c5 b6 Nc3", "bxc5"],
];

const theyPushPast: OpeningNode = {
  id: "slav-defense.they-push-past",
  order: 5,
  title: "They Push Past",
  bookName: "3.c5 e5! and the …b6 poke",
  shortLabel: "Push",
  kind: "tactics",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "d4",
  blueprintSteps: [
    step("d4"),
    step("d5", arrow("d7", "d5")),
    step("c4"),
    step("c6", arrow("c7", "c6")),
    step("c5", arrow("c4", "c5", "crimson"), PUSH.c5),
    step("e5", arrow("e7", "e5", "gold"), LINES.strike),
    step("dxe5", arrow("d4", "e5", "crimson"), PUSH.dxe5),
    step("Bxc5", arrow("f8", "c5", "gold"), LINES.winItBack),
    step("Nf3"),
    step("Ne7", arrow("g8", "e7")),
    step("Nc3"),
    step("O-O", arrow("e8", "g8"), SHARED.castle),
    step("e3"),
    step("Nd7", arrow("b8", "d7")),
    step("Be2"),
    step("Ng6", [...arrow("g6", "e5", "gold"), ...arrow("d7", "e5", "gold")], PUSH.knights),
    step("O-O"),
    step("Ndxe5", arrow("d7", "e5", "gold"), PUSH.falls),
  ],
  blueprintOutro: PUSH.outro,
  guidedPrompt: PUSH.guided,
  recallPrompt: PUSH.recall,
  stageMoves: { guided: 4, recall: 4 },
  opponentBranchBiases: steer(
    // Mostly the push at once (the strike); sometimes a knight first and then the push (the poke).
    { at: "d4 d5 c4 c6", bonusesCp: { c5: 900, Nf3: 700, Nc3: 500, cxd5: -500 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6", bonusesCp: { c5: 900 } },
    { at: "d4 d5 c4 c6 Nc3 Nf6", bonusesCp: { c5: 900 } },
    // Not b4 behind the pusher: there the only good answer is a poke on the far side (…a5).
    { at: "d4 d5 c4 c6 c5 e5", bonusesCp: { dxe5: 500, e3: 200, Nf3: 100, b4: -600 } },
    { at: "d4 d5 c4 c6 c5 e5 dxe5 Bxc5", bonusesCp: { Nf3: 300, e3: 300, Nc3: 200 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6 c5 b6", bonusesCp: { cxb6: 400, b4: 400, Nc3: 200 } },
    { at: "d4 d5 c4 c6 Nc3 Nf6 c5 b6", bonusesCp: { cxb6: 400, b4: 400, Nf3: 200 } },
  ),
  isThemeMove: isSlavMove,
  evaluateStructure: slavStructure("helper", "answered-push"),
  praise: slavPraise,
  bossMoves: 12,
  reviewDrills: PUSH_DRILLS.map(([position]) => position),
  guidedHintShapes: slavHints,
  bossPersonas: ["club-starter", "pawn-grabber"],
  engineCheckedLines: [
    "d4 d5 c4 c6 c5 e5 dxe5 Bxc5 Nf3 Ne7 Nc3 O-O e3 Nd7 Be2 Ng6 O-O Ndxe5",
    "d4 d5 c4 c6 c5 e5 dxe5 Bxc5 a3 Ne7 b4 Bb6",
    "d4 d5 c4 c6 c5 e5 e3 exd4",
    "d4 d5 c4 c6 c5 e5 Nc3 exd4",
    "d4 d5 c4 c6 c5 e5 Nf3 exd4 Nxd4 Bxc5",
    "d4 d5 c4 c6 Nf3 Nf6 c5 b6 b4 a5 Ba3 axb4 Bxb4 e6",
    "d4 d5 c4 c6 Nf3 Nf6 c5 b6 cxb6 axb6 Nc3 e6 e3 Nbd7",
    "d4 d5 c4 c6 Nc3 Nf6 c5 b6 cxb6 axb6 Nf3 e6 e3 Nbd7",
    "d4 d5 c4 c6 Nf3 Nf6 c5 b6 b4 a5 Nc3 axb4",
    "d4 d5 c4 c6 Nc3 Nf6 c5 b6 Nf3 bxc5 dxc5 e6 e3 Bxc5",
    "d4 d5 c4 c6 e3 Nf6 c5 b6 cxb6 axb6 Nf3 Bf5 Nc3 e6",
    ...drillLines(PUSH_DRILLS),
  ],
  extraLines: planLines,
};

// --- 4.6 Slav Boss Arena ------------------------------------------------------------

const ARENA = {
  e4: v("arena.bp.e4", "Everyone is out. Now they push into the middle."),
  trade: v("arena.bp.trade", "Knights swap too. Fewer pieces, and your wall still stands."),
  outro: v("arena.outro", "Use everything: helper pawn, bishop out or wait, then castle!"),
  guided: v("arena.guided", "Your turn! Build your whole Slav wall, step by step."),
  recall: v("arena.recall", "No hints now. Show the boss your wall!"),
};

export const ARENA_DRILLS: Drill[] = [
  ["d4 d5 c4", "c6"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3", "Bf5"],
  ["d4 d5 c4 c6 Nc3 Nf6 Nf3", "e6"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Qb3", "Qc8"],
  ["d4 d5 c4 c6 cxd5", "cxd5"],
  ["d4 d5 c4 c6 c5", "e5"],
  ["d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Be7 e4", "dxe4"],
];

const slavBossArena: OpeningNode = {
  id: "slav-defense.slav-boss-arena",
  order: 6,
  title: "Slav Boss Arena",
  bookName: "Slav Defense: every answer",
  shortLabel: "Boss",
  kind: "boss",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "d4",
  blueprintSteps: [
    step("d4"),
    step("d5", arrow("d7", "d5")),
    step("c4"),
    step("c6", arrow("c7", "c6", "gold"), LINES.helperPawn),
    step("Nf3"),
    step("Nf6", arrow("g8", "f6")),
    step("e3"),
    step("Bf5", arrow("c8", "f5", "gold"), LINES.bishopOut),
    step("Nc3"),
    step("e6", arrow("e7", "e6"), LINES.closeDoor),
    step("Bd3"),
    step("Bxd3", arrow("f5", "d3", "gold"), LINES.fairTrade),
    step("Qxd3"),
    step("Nbd7", arrow("b8", "d7")),
    step("O-O"),
    step("Be7", arrow("f8", "e7")),
    step("e4", arrow("e3", "e4", "crimson"), ARENA.e4),
    step("dxe4", arrow("d5", "e4", "gold"), LINES.takeMiddle),
    step("Nxe4"),
    step("Nxe4", arrow("f6", "e4", "gold"), ARENA.trade),
    step("Qxe4"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: ARENA.outro,
  guidedPrompt: ARENA.guided,
  recallPrompt: ARENA.recall,
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: steer(
    // The boss plays what real opponents play, minus the early bishop.
    { at: "d4 d5 c4 c6 e3 Nf6", bonusesCp: { Bd3: -900 } },
  ),
  isThemeMove: isSlavMove,
  evaluateStructure: slavStructure("helper"),
  praise: slavPraise,
  bossMoves: 14,
  reviewDrills: ARENA_DRILLS.map(([position]) => position),
  guidedHintShapes: slavHints,
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Be7 e4 dxe4 Nxe4 Nxe4 Qxe4 O-O",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Be7 Rd1 O-O e4 dxe4",
    "d4 d5 c4 c6 Nf3 Nf6 g3 Bf5 Bg2 e6 O-O h6",
    ...drillLines(ARENA_DRILLS),
  ],
  extraLines: planLines,
};

// --- 4.7 The Bishop Comes Early ---------------------------------------------------

const EARLY = {
  bf4: v("early.bf4", "Surprise! Their bishop comes out before their door pawn moves."),
  bait: v("early.bait", "Their side pawn is bait. Leave it, and close the door!"),
  queenBack: v("early.queen-back", "They traded. Your queen takes back and stands in the middle."),
  outro: v("early.outro", "Early bishop? Same wall! Close the door, offer the trade, castle."),
  guided: v("early.guided", "Your turn! Their bishop comes early. Build your wall anyway."),
  recall: v("early.recall", "No hints now. Stay calm when their bishop comes early!"),
};

export const EARLY_DRILLS: Drill[] = [
  ["d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 e3", "Be7"],
  ["d4 d5 c4 c6 Nf3 Nf6 Bg5 e6 e3", "Be7"],
  ["d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 Bxf6", "Qxf6"],
  ["d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 e3", "Bd6"],
  ["d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 e3 Bd6 Bxd6", "Qxd6"],
  ["d4 d5 c4 c6 Nf3 Nf6 Bf4 e6 e3 Bd6 Nc3", "Bxf4"],
  ["d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 e3 Be7 Nf3", "O-O"],
];

const theBishopComesEarly: OpeningNode = {
  id: "slav-defense.the-bishop-comes-early",
  order: 7,
  title: "The Bishop Comes Early",
  bookName: "4.Bg5 or 4.Bf4 before e3: …e6, not …dxc4",
  shortLabel: "Early",
  kind: "concept",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "d4",
  blueprintSteps: [
    step("d4"),
    step("d5", arrow("d7", "d5")),
    step("c4"),
    step("c6", arrow("c7", "c6")),
    step("Nc3"),
    step("Nf6", arrow("g8", "f6")),
    step("Bf4", arrow("c1", "f4", "crimson"), EARLY.bf4),
    step("e6", [...arrow("e7", "e6", "gold"), { orig: "c4", brush: "crimson" }], EARLY.bait),
    step("e3"),
    step("Bd6", [...arrow("f8", "d6", "gold"), ...arrow("d6", "f4", "gold")], LINES.offerTrade),
    step("Bxd6"),
    step("Qxd6", arrow("d8", "d6", "gold"), EARLY.queenBack),
    step("Nf3"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
    step("Bd3"),
    step("Nbd7", arrow("b8", "d7")),
  ],
  blueprintOutro: EARLY.outro,
  guidedPrompt: EARLY.guided,
  recallPrompt: EARLY.recall,
  stageMoves: { guided: 5, recall: 6 },
  // The one lesson where the bishop does come early: either knight, then either bishop square.
  opponentBranchBiases: steer(
    { at: "d4 d5 c4 c6", bonusesCp: { Nc3: 900, Nf3: 900 } },
    { at: "d4 d5 c4 c6 Nc3 Nf6", bonusesCp: { Bg5: 900, Bf4: 900 } },
    { at: "d4 d5 c4 c6 Nf3 Nf6", bonusesCp: { Bg5: 900, Bf4: 900 } },
  ),
  isThemeMove: isSlavMove,
  isCalmChoice: isSlavCalm,
  evaluateStructure: slavStructure("helper", "door-first"),
  praise: slavPraise,
  bossMoves: 12,
  reviewDrills: EARLY_DRILLS.map(([position]) => position),
  guidedHintShapes: slavHints,
  bossPersonas: ["club-starter", "scholastic"],
  engineCheckedLines: [
    "d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 e3 Bd6 Bxd6 Qxd6 Nf3 O-O Bd3 Nbd7",
    "d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 e3 Be7 Nf3 O-O Bd3 Nbd7 O-O h6 Bh4 b6",
    "d4 d5 c4 c6 Nf3 Nf6 Bg5 e6 e3 Be7 Nc3 O-O Bd3 Nbd7",
    "d4 d5 c4 c6 Nf3 Nf6 Bf4 e6 e3 Bd6 Bxd6 Qxd6 Nc3 O-O",
    "d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 Nf3 Bd6 e3 Bxf4 exf4 O-O",
    "d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 Bxf6 Qxf6 e3 Nd7",
    "d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 e3 Bd6 Bg3 O-O",
    "d4 d5 c4 c6 Nf3 Nf6 Bf4 e6 e3 Bd6 Ne5 O-O",
    "d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 cxd5 exd5 e3 Be7 Bd3 O-O Nf3 Nbd7",
    "d4 d5 c4 c6 Nc3 Nf6 Bg5 e6 Nf3 Be7 e3 O-O",
    "d4 d5 c4 c6 Nc3 Nf6 Bf4 e6 c5 Nbd7",
    ...drillLines(EARLY_DRILLS),
  ],
  extraLines: planLines,
};

// --- "What now?" lessons (4.8, 4.9) ---------------------------------------------------
// Each starts from a setup the earlier lessons build, with White to move, and teaches the
// next two or three moves. The real-games data ends before these positions (the bot plays
// from its shallow search here), so every step was walked against the engine's plausible
// replies instead (scratch tree walks, depth 16):
//   - 4.8, the bishop got outside (…Bf5, …e6, …h6, …Nbd7, king's bishop out, castled):
//     …Ne4 costs 0–26 against nine White moves, with the king's bishop on either square
//     (against Nh4 the chased bishop steps back first; with a second knight covering e4
//     the jump lost 73, so no arrow). If they take: with our bishop on d6 the center pawn
//     takes back and chases their knight (0; the bishop taking lost 17–63), with it on e7
//     the bishop takes (0–6). If they don't, …Nxc3 (0–31; not with their rook on e1, where
//     a pin is better by 81) and then …Be4 (0–22, or the usual bishop trade if theirs
//     stands on d3; not once their knight has left f3, when it lost 159). Supporting the
//     knight with …Ndf6 instead was tried and lost up to 199 when their queen came to c2.
//   - 4.9, the bishop waited (…e6, …Nbd7, …Be7, castled, then …b6 and …Bb7): …c5 costs
//     0–16 against six White moves. If they take on d5, the door pawn takes back (0–19); if
//     they wait, …cxd4 (0–4 on the next move; a move later, with the pawns changed, it lost
//     60–97, so the step asks for the unchanged middle). After that there is no arrow.

/** A blueprint from a later position: moves from `from`, with a line and arrows for some of them (by index). */
function blueprintFrom(from: string, moves: string, say: Record<number, [VoiceLine, DrawableShape[]]>): BlueprintStep[] {
  after(moves, from); // throws on a typo
  return moves.split(/\s+/).map((moveSan, i) => step(moveSan, say[i]?.[1] ?? [], say[i]?.[0]));
}

// (The king's bishop is on d6 because that is where the plan puts it against b3: lesson 4.3.)
const MIDDLE_START = after("d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Be2 h6 O-O Nbd7 b3 Bd6 Bb2 O-O");

const MIDDLE = {
  outro: v("middle.outro", "Knight in, trade, bishop in. The middle belongs to you!"),
  guided: v("middle.guided", "Everyone is out. What now? Send your knight to the middle!"),
  recall: v("middle.recall", "No hints now. Everyone is out, so where does your knight go?"),
};

export const MIDDLE_DRILLS: Drill[] = [
  ["Rc1", "Ne4"],
  ["h3", "Ne4"],
  ["a4", "Ne4"],
  ["Rc1 Ne4 Nxe4", "dxe4"],
  ["Rc1 Ne4 h3", "Nxc3"],
  ["Rc1 Ne4 h3 Nxc3 Bxc3", "Be4"],
  ["Nh4", "Bh7"],
];

const knightToTheMiddle: OpeningNode = {
  id: "slav-defense.knight-to-the-middle",
  order: 8,
  title: "Knight to the Middle",
  bookName: "Middlegame: …Ne4, trade knights, then …Be4",
  shortLabel: "Knight",
  kind: "concept",
  startingFen: MIDDLE_START,
  blueprintSteps: blueprintFrom(MIDDLE_START, "Rc1 Ne4 h3 Nxc3 Bxc3 Be4", {
    1: [LINES.knightMiddle, [...arrow("f6", "e4", "gold"), ...arrow("f5", "e4"), ...arrow("d5", "e4")]],
    3: [LINES.tradeKnights, arrow("e4", "c3", "gold")],
    5: [LINES.bishopMiddle, arrow("f5", "e4", "gold")],
  }),
  blueprintOutro: MIDDLE.outro,
  guidedPrompt: MIDDLE.guided,
  recallPrompt: MIDDLE.recall,
  stageMoves: { guided: 3, recall: 4 },
  // (Not the rook to the king's file: a pin on the knight is the best answer there, and that is another lesson.
  // Not a pawn trade on move one either: with the door pawn gone the steps were not checked, so there is no arrow.)
  opponentBranchBiases: [{ at: "", bonusesCp: { Rc1: 600, h3: 550, a4: 500, Qd2: 450, Re1: -500, cxd5: -700 } }],
  isThemeMove: isSlavMove,
  evaluateStructure: slavPlanStructure(MIDDLE_START, "knight-middle"),
  praise: slavPraise,
  bossMoves: 10,
  reviewDrills: MIDDLE_DRILLS.map(([position]) => position),
  guidedHintShapes: slavHints,
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: ["Rc1 Ne4 h3 Nxc3 Bxc3 Be4", "Rc1 Ne4 Bd3 Nxc3 Bxc3 Bxd3", "h3 Ne4 Nxe4 dxe4", "a4 Ne4 Nxe4 dxe4", "Bd3 Bxd3", ...drillLines(MIDDLE_DRILLS)],
  extraLines: planLines,
};

const STRIKE_START = after("d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 e3 Nbd7 Bd3 Be7 O-O O-O");

const STRIKE = {
  outro: v("strike.outro", "Side door, bishop out, helper pawn strikes. The game opens up!"),
  guided: v("strike.guided", "Your wall is built. Open the side door, then strike!"),
  recall: v("strike.recall", "No hints now. Side door, bishop out, then the helper pawn!"),
};

export const STRIKE_DRILLS: Drill[] = [
  ["b3", "b6"],
  ["b3 b6 Bb2", "Bb7"],
  ["b3 b6 Bb2 Bb7 Qe2", "c5"],
  ["b3 b6 Bb2 Bb7 Rc1", "c5"],
  ["b3 b6 Bb2 Bb7 Qe2 c5 cxd5", "exd5"],
  ["b3 b6 Bb2 Bb7 Qe2 c5 Rfd1", "cxd4"],
  ["b3 b6 Bb2 Bb7 Re1 c5 dxc5", "Nxc5"],
];

const theHelperStrikes: OpeningNode = {
  id: "slav-defense.the-helper-strikes",
  order: 9,
  title: "The Helper Strikes",
  bookName: "Middlegame: the …c5 break after …b6 and …Bb7",
  shortLabel: "Strike",
  kind: "concept",
  startingFen: STRIKE_START,
  blueprintSteps: blueprintFrom(STRIKE_START, "b3 b6 Bb2 Bb7 Qe2 c5 Rfd1 cxd4", {
    1: [LINES.sideDoor, arrow("b7", "b6", "gold")],
    3: [LINES.outSideDoor, arrow("c8", "b7", "gold")],
    5: [LINES.helperStrikes, [...arrow("c6", "c5", "gold"), ...arrow("c5", "d4", "crimson")]],
    7: [LINES.takeFirst, arrow("c5", "d4", "gold")],
  }),
  blueprintOutro: STRIKE.outro,
  guidedPrompt: STRIKE.guided,
  recallPrompt: STRIKE.recall,
  stageMoves: { guided: 4, recall: 4 },
  opponentBranchBiases: [
    { at: "", bonusesCp: { b3: 700 } },
    { at: "b3 b6", bonusesCp: { Bb2: 600 } },
    // Not the knight into the middle before the strike: the engine wants it traded first, and there is no arrow for that.
    { at: "b3 b6 Bb2 Bb7", bonusesCp: { Qe2: 300, Rc1: 300, Qc2: 200, Re1: 200, Ne5: -500 } },
  ],
  isThemeMove: isSlavMove,
  evaluateStructure: slavPlanStructure(STRIKE_START, "helper-strike"),
  praise: slavPraise,
  bossMoves: 10,
  reviewDrills: STRIKE_DRILLS.map(([position]) => position),
  guidedHintShapes: slavHints,
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: ["b3 b6 Bb2 Bb7 Qe2 c5 Rfd1 cxd4", "b3 b6 Bb2 Bb7 Qc2 c5 Rad1 cxd4", "b3 b6 Bb2 Bb7 h3 c5 cxd5 exd5", "Qe2 b6 e4 dxe4", ...drillLines(STRIKE_DRILLS)],
  extraLines: planLines,
};

const plugin: OpeningPlugin = {
  id: "slav-defense",
  order: 4,
  title: "Slav Defense",
  subtitle: "Black",
  repertoireSlot: "black-vs-d4",
  playerColor: "b",
  accentTheme: "sapphire",
  badgeAssetId: assets.badge.id,
  fallbackIcon: "crown",
  introVoice: v("intro", "Welcome to the Slav Defense! Your helper pawn holds the middle tight."),
  explorer: "slav-defence",
  // The dream setup: center pawn, helper pawn, bishop outside the wall, knights out, castled.
  recipe: "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Be7 b3 O-O",
  assets,
  nodes: [holdTheMiddle, guardTheSidePawn, theBishopWaits, swapInTheMiddle, theyPushPast, slavBossArena, theBishopComesEarly, knightToTheMiddle, theHelperStrikes],
};

export default plugin;
