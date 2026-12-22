// The Italian Game (White, 1.e4; its badge art is "the Italian Arrow"). SPEC §12, round 4.
//
// A second White world: the calm Italian (knight out, bishop aiming at the weak spot
// next to their king, guard the center pawn, castle, d3 and c3), plus answers to the
// early queen, a big center against every other first reply, and the classic tricks.
// Every taught line was run through Stockfish (depth 14) before it was written here;
// `npm run validate` re-checks engineCheckedLines (blueprints, branches, drills).
//
// Real sub-1000 replies to 1.e4 (Lichess, ../chess-openings explorer): …e5 62%, …d5 11%,
// …c5 7%, …e6 6%, …c6 4%, …d6 3%, …Nf6 2%, …Nc6 2%, …g6 2%.
//
// Engine findings that shaped the lessons:
//   - After 3…Nf6 the center pawn needs a guard: 4.d3 (4.O-O?! Nxe4 costs ~37 cp; the wild
//     4.Ng5 is sound but not taught). Against 2…Nf6 the knight guards (3.Nc3): 3.Bc4? Nxe4 −68.
//   - 3…h6: 4.d3 costs 62 cp (4.O-O is fine), so the plan castles first unless the center pawn is hit.
//   - With their bishop stuck behind …d6 and a knight on f6 (no castling soon), 5.Ng5 wins
//     material (+70 to +110 over any calm move): the weak-spot lesson. Not with …Bg4 pinning.
//   - 3…Nd4 (the bait knight): 4.Nxd4! exd4 5.O-O. 4.Nxe5?? Qg5 and 5.c3? (−97) are the traps.
//   - The pinned-knight trick works only after h3 Bh5 (with the bishop still on g4, …Nxe5 hits it).
//   - Early queen (…d5 exd5 Qxd5): 3.Nc3 kicks. After 3…Qe5+ block with the bishop (Be2);
//     after 4…Bg4 only the pawn kick d4 works (Nf3? Bxf3 −150). With the queen on d6, d4 before Bc4 (−59).
//   - Big center: 2.d4 against …e6, …c6, …d6, …g6, …Nc6 and odd moves; against …c5 the knight
//     first, then d4 anyway; against 1…Nf6 push past with 2.e5 (2.Nc3 −51). When …d5 hits the
//     center pawn after …e6 or …c6, swap it (exd5): equal and simple.

import type { BlueprintStep, DrawableShape, OpeningNode, OpeningPlugin, VoiceLine } from "../../types.ts";
import { Chess } from "chess.js";
import { START_FEN, after, epd } from "../../../chess/position.ts";
import { assets } from "./assets.ts";
import {
  ARROW_PLAN,
  BIG_CENTER_PLAN,
  BREAK_STEPS,
  GUARD_PLAN,
  KICK_PLAN,
  LINES,
  PIN_STEPS,
  PLAN_LINES,
  TOUR_STEPS,
  guardFirst,
  isPlanMove,
  italianHints,
  italianPraise,
  italianStructure,
  planHints,
  planLines,
  planPraise,
  planStructure,
  praiseLines,
  themeMoves,
  type PraiseIdea,
} from "./predicates.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `italian-game.${voiceId}`, voiceText });

/** A blueprint from a move list; `say` puts a voice line (and shapes) on chosen plies, by SAN index. */
function blueprint(moves: string, say: Record<number, [VoiceLine, DrawableShape[]?]>, from = START_FEN): BlueprintStep[] {
  const sans = moves.split(/\s+/);
  after(moves, from); // throws on a typo
  return sans.map((moveSan, i) => ({ moveSan, voice: say[i]?.[0], shapes: say[i]?.[1] ?? [] }));
}

const arrow = (orig: DrawableShape["orig"], dest: DrawableShape["orig"], brush: DrawableShape["brush"] = "emerald"): DrawableShape[] => [{ orig, dest, brush }];

/** A review drill: a position (moves from the start, player to move) and the plan move the hint shows. */
export type Drill = [position: string, answer: string];
const drillLines = (drills: Drill[]) => drills.map(([pos, answer]) => `${pos} ${answer}`);

/** Shared lines. */
const SHARED = {
  e4: v("bp.e4", "Center pawn two steps. Grab the middle!"),
  bc4: v("bp.bc4", "The bishop aims like an arrow at the weak spot by their king."),
  knightHits: v("bp.knight-hits", "Their knight attacks your center pawn! What now?"),
  d3: v("bp.d3", "Guard it with the pawn behind. Now your center pawn is safe."),
  c3: v("bp.c3", "Helper pawn! It keeps their pieces out of the middle."),
  nbd2: v("bp.nbd2", "The last knight comes out, tucked in behind."),
};

/** Plan moves by SAN (captures, castling, check answers, saving a piece and queen kicks always count). */
const ITALIAN_MOVES = ["e4", "Nf3", "Bc4", "d3", "c3", "h3", "Nbd2", "Bb3", "Re1", "a4", "Nc3", "Be3", "Bg5", "Qe2"];

// --- 3.1 Aim the Arrow -------------------------------------------------------------

const AIM_IDEAS: PraiseIdea[] = ["center", "knights", "arrow", "guard", "helper", "castle", "little-step", "escape", "recapture", "free", "block", "weak-spot"];
const AIM_DRILLS: Drill[] = [
  ["e4 e5", "Nf3"],
  ["e4 e5 Nf3 Nc6", "Bc4"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5", "O-O"],
  ["e4 e5 Nf3 Nc6 Bc4 h6", "O-O"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6", "d3"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6", "c3"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 O-O", "h3"],
];

const aimTheArrow: OpeningNode = {
  id: "italian-game.aim-the-arrow",
  order: 1,
  title: "Aim the Arrow",
  bookName: "Giuoco Pianissimo: d3, c3 and h3",
  shortLabel: "Arrow",
  kind: "concept",
  startingFen: START_FEN,
  blueprintSteps: blueprint("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 O-O h3 a6 Nbd2", {
    0: [SHARED.e4, arrow("e2", "e4")],
    2: [LINES.kingKnight, [...arrow("g1", "f3"), ...arrow("f3", "e5", "crimson")]],
    4: [SHARED.bc4, [...arrow("f1", "c4", "gold"), ...arrow("c4", "f7", "gold")]],
    6: [v("aim.bp.castle", "Castle early! Your king hides safely in the corner."), arrow("e1", "g1", "gold")],
    7: [SHARED.knightHits, arrow("f6", "e4", "crimson")],
    8: [SHARED.d3, [...arrow("d2", "d3"), { orig: "e4", brush: "gold" }]],
    10: [SHARED.c3, arrow("c2", "c3")],
    12: [LINES.littleStep, arrow("h2", "h3")],
    14: [SHARED.nbd2, arrow("b1", "d2")],
  }),
  blueprintOutro: v("aim.outro", "Center pawn, knight, arrow bishop, castle. Then guard and build!"),
  guidedPrompt: v("aim.guided", "Your turn! Knight out, then aim your bishop at the weak spot."),
  recallPrompt: v("aim.recall", "No hints now. Show me the Italian Arrow!"),
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [
    { at: "e4", bonusesCp: { e5: 200 } },
    { at: "e4 e5 Nf3", bonusesCp: { Nc6: 150 } },
    { at: "e4 e5 Nf3 Nc6 Bc4", bonusesCp: { Bc5: 150, h6: 40, d6: 40 } },
  ],
  isThemeMove: themeMoves(ITALIAN_MOVES),
  detectHabitTrap: guardFirst,
  evaluateStructure: italianStructure(START_FEN, "arrow"),
  praise: italianPraise(AIM_IDEAS),
  bossMoves: 12,
  reviewDrills: AIM_DRILLS.map(([pos]) => pos),
  guidedHintShapes: italianHints(ARROW_PLAN),
  bossPersonas: ["club-starter", "scholastic"],
  engineCheckedLines: [
    "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 O-O h3 a6 Nbd2",
    "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O d6 c3",
    "e4 e5 Nf3 Nc6 Bc4 h6 O-O Nf6 d3",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O d6 c3",
    "e4 e5 Nf3 d6 Bc4",
    "e4 e5 Nf3 f6 Bc4",
    ...drillLines(AIM_DRILLS),
  ],
  extraLines: [LINES.guardFirst, ...praiseLines(AIM_IDEAS)],
};

// --- 3.2 Guard the Center ----------------------------------------------------------

const GUARD_IDEAS: PraiseIdea[] = ["center", "knights", "arrow", "guard", "helper", "castle", "little-step", "escape", "recapture", "free", "block", "weak-spot"];
const GUARD_DRILLS: Drill[] = [
  ["e4 e5 Nf3 Nc6 Bc4 Nf6", "d3"],
  ["e4 e5 Nf3 Nf6", "Nc3"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7", "O-O"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Ng4", "h3"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Na5", "Nxe5"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5", "O-O"],
  ["e4 e5 Nf3 Nf6 Nc3 Nc6", "Bc4"],
];

const guardTheCenter: OpeningNode = {
  id: "italian-game.guard-the-center",
  order: 2,
  title: "Guard the Center",
  bookName: "Two Knights Defense (4.d3); Petrov's Defense (3.Nc3)",
  shortLabel: "Guard",
  kind: "concept",
  startingFen: START_FEN,
  blueprintSteps: blueprint("e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O c3 d6 h3 h6 Nbd2", {
    4: [SHARED.bc4, [...arrow("f1", "c4", "gold"), ...arrow("c4", "f7", "gold")]],
    5: [SHARED.knightHits, arrow("f6", "e4", "crimson")],
    6: [SHARED.d3, [...arrow("d2", "d3"), { orig: "e4", brush: "gold" }]],
    8: [v("guard.bp.castle", "Now castle. Your king and your center are both safe."), arrow("e1", "g1", "gold")],
    10: [SHARED.c3, arrow("c2", "c3")],
    12: [LINES.littleStep, arrow("h2", "h3")],
    14: [SHARED.nbd2, arrow("b1", "d2")],
  }),
  blueprintOutro: v("guard.outro", "When a knight attacks your center pawn, guard it first. Then castle!"),
  guidedPrompt: v("guard.guided", "Your turn! If their knight attacks your center pawn, guard it."),
  recallPrompt: v("guard.recall", "No hints now. Guard your center, then build!"),
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [
    { at: "e4", bonusesCp: { e5: 200 } },
    { at: "e4 e5 Nf3", bonusesCp: { Nc6: 100, Nf6: 80 } },
    { at: "e4 e5 Nf3 Nc6 Bc4", bonusesCp: { Nf6: 250 } },
    { at: "e4 e5 Nf3 Nc6 Bc4 Nf6 d3", bonusesCp: { Be7: 60, Bc5: 40, Ng4: 40 } },
  ],
  isThemeMove: themeMoves(ITALIAN_MOVES),
  detectHabitTrap: guardFirst,
  evaluateStructure: italianStructure(START_FEN, "no-material-lost"),
  praise: italianPraise(GUARD_IDEAS),
  bossMoves: 12,
  reviewDrills: GUARD_DRILLS.map(([pos]) => pos),
  guidedHintShapes: italianHints(GUARD_PLAN),
  bossPersonas: ["club-starter", "pawn-grabber", "scholastic"],
  engineCheckedLines: [
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O c3 d6 h3 h6 Nbd2",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 O-O O-O d6 h3",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bb4+ c3 Be7 O-O",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 h6 O-O d6 c3",
    "e4 e5 Nf3 Nf6 Nc3 Nc6 Bc4 Bc5 d3",
    "e4 e5 Nf3 Nf6 Nc3 d6 d4",
    ...drillLines(GUARD_DRILLS),
  ],
  extraLines: [LINES.guardFirst, ...praiseLines(GUARD_IDEAS)],
};

// --- 3.3 Kick the Queen -------------------------------------------------------------

const KICK_IDEAS: PraiseIdea[] = ["center", "knights", "arrow", "guard", "castle", "queen-kick", "block", "escape", "recapture", "free"];
const KICK_DRILLS: Drill[] = [
  ["e4 d5", "exd5"],
  ["e4 d5 exd5 Qxd5", "Nc3"],
  ["e4 d5 exd5 Qxd5 Nc3 Qe5+", "Be2"],
  ["e4 d5 exd5 Qxd5 Nc3 Qe6+", "Be2"],
  ["e4 d5 exd5 Qxd5 Nc3 Qe5+ Be2 Bg4", "d4"],
  ["e4 d5 exd5 Qxd5 Nc3 Qa5", "Nf3"],
  ["e4 d5 exd5 Qxd5 Nc3 Qd8", "Nf3"],
  ["e4 e5 Nf3 Qf6", "Nc3"],
];

const kickTheQueen: OpeningNode = {
  id: "italian-game.kick-the-queen",
  order: 3,
  title: "Kick the Queen",
  bookName: "Scandinavian Defense: 2.exd5 Qxd5 3.Nc3",
  shortLabel: "Kick",
  kind: "tactics",
  startingFen: START_FEN,
  // The world's tree only goes deep after 1…e5; the Scandinavian tree has real replies after 1…d5.
  explorer: "scandinavian",
  blueprintSteps: blueprint("e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Bc4 Bf5 O-O e6 d4 c6 Bd2", {
    1: [v("kick.bp.d5", "Their pawn pokes your center pawn. Take it!"), arrow("d5", "e4", "crimson")],
    3: [v("kick.bp.qxd5", "Their queen comes out early to take back.")],
    4: [LINES.queenKick, [...arrow("b1", "c3", "gold"), ...arrow("c3", "d5", "crimson")]],
    6: [LINES.knightOut, arrow("g1", "f3")],
    8: [SHARED.bc4, [...arrow("f1", "c4", "gold"), ...arrow("c4", "f7", "gold")]],
    10: [v("kick.bp.castle", "Castle! Your king is safe, and their queen is far away."), arrow("e1", "g1", "gold")],
    12: [v("kick.bp.d4", "Center pawn up two. Now it guards the middle."), arrow("d2", "d4")],
    14: [v("kick.bp.bd2", "Last little piece out. Your whole army is ready!"), arrow("c1", "d2")],
  }),
  blueprintOutro: v("kick.outro", "Early queen? Kick her with new pieces, then castle!"),
  guidedPrompt: v("kick.guided", "Your turn! Kick their queen with your pieces, then build."),
  recallPrompt: v("kick.recall", "No hints now. Kick that queen and build your house!"),
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [
    { at: "e4", bonusesCp: { d5: 400, e5: 40 } },
    { at: "e4 d5 exd5", bonusesCp: { Qxd5: 250 } },
    { at: "e4 d5 exd5 Qxd5 Nc3", bonusesCp: { Qa5: 60, "Qe5+": 60, "Qe6+": 40 } },
    { at: "e4 e5 Nf3", bonusesCp: { Qf6: 250, Qe7: 120 } },
    { at: "e4 e5 Nf3 Nc6 Bc4", bonusesCp: { Qf6: 150 } },
  ],
  isThemeMove: themeMoves([...ITALIAN_MOVES, "exd5", "d4", "Be2", "Bd2"]),
  detectHabitTrap: guardFirst,
  evaluateStructure: italianStructure(START_FEN, "no-material-lost"),
  praise: italianPraise(KICK_IDEAS),
  bossMoves: 12,
  reviewDrills: KICK_DRILLS.map(([pos]) => pos),
  guidedHintShapes: italianHints(KICK_PLAN, { kicks: true }),
  bossPersonas: ["queen-rusher", "scholastic"],
  engineCheckedLines: [
    "e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Bc4 Bf5 O-O e6 d4 c6 Bd2",
    "e4 d5 exd5 Qxd5 Nc3 Qe5+ Be2 Bg4 d4",
    "e4 d5 exd5 Qxd5 Nc3 Qe6+ Be2 Nf6 Nf3",
    "e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 Nc6 O-O e6 d4",
    "e4 d5 exd5 Qxd5 Nc3 Qe5+ Be2 Nf6 Nf3 Qa5 O-O c6 d4",
    "e4 d5 exd5 Nf6 d4 Nxd5 Nf3",
    "e4 e5 Nf3 Qf6 Nc3",
    "e4 e5 Nf3 Nc6 Bc4 Qf6 Nc3",
    ...drillLines(KICK_DRILLS),
  ],
  extraLines: [LINES.guardFirst, ...praiseLines(KICK_IDEAS)],
};

// --- 3.4 Big Center ------------------------------------------------------------------

const BIG_IDEAS: PraiseIdea[] = ["center", "big-center", "swap-center", "push-past", "knights", "guard", "castle", "escape", "recapture", "free", "block", "queen-kick"];
const BIG_DRILLS: Drill[] = [
  ["e4 e6", "d4"],
  ["e4 e6 d4 d5", "exd5"],
  ["e4 c6 d4 d5", "exd5"],
  ["e4 c5", "Nf3"],
  ["e4 c5 Nf3 d6", "d4"],
  ["e4 c5 Nf3 d6 d4 cxd4", "Nxd4"],
  ["e4 Nf6", "e5"],
  ["e4 d6 d4 Nf6", "Nc3"],
];

const bigCenter: OpeningNode = {
  id: "italian-game.big-center",
  order: 4,
  title: "Big Center",
  bookName: "Against the Pirc, Sicilian, French, Caro-Kann and Alekhine",
  shortLabel: "Center",
  kind: "concept",
  startingFen: START_FEN,
  blueprintSteps: blueprint("e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O", {
    0: [SHARED.e4, arrow("e2", "e4")],
    1: [v("big.bp.d6", "Only a small pawn step for them. Grab more of the middle!")],
    2: [LINES.bigCenter, [...arrow("d2", "d4"), { orig: "e4", brush: "gold" }]],
    3: [SHARED.knightHits, arrow("f6", "e4", "crimson")],
    4: [v("big.bp.nc3", "Knight out, and it guards your center pawn!"), [...arrow("b1", "c3"), { orig: "e4", brush: "gold" }]],
    6: [LINES.knightOut, arrow("g1", "f3")],
    8: [v("big.bp.be2", "Bishop out, safe behind the knight. Now you can castle."), arrow("f1", "e2")],
    10: [v("big.bp.castle", "Castled behind your big center. Great job!"), arrow("e1", "g1", "gold")],
  }),
  blueprintOutro: v("big.outro", "No pawn in the middle for them? Grab a big center, then castle!"),
  guidedPrompt: v("big.guided", "Your turn! Two center pawns side by side, then pieces out."),
  recallPrompt: v("big.recall", "No hints now. Build the big center!"),
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [{ at: "e4", bonusesCp: { e5: -600, d5: -400, d6: 150, e6: 120, c5: 120, c6: 100, g6: 80, Nc6: 60, Nf6: 40 } }],
  isThemeMove: themeMoves(["e4", "d4", "Nf3", "Nc3", "Be2", "Bd3", "c3", "h3", "Be3", "e5", "exd5"]),
  evaluateStructure: italianStructure(START_FEN, "big-center"),
  praise: italianPraise(BIG_IDEAS),
  bossMoves: 12,
  reviewDrills: BIG_DRILLS.map(([pos]) => pos),
  guidedHintShapes: italianHints(BIG_CENTER_PLAN),
  bossPersonas: ["club-starter", "scholastic"],
  engineCheckedLines: [
    "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O",
    "e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O c3",
    "e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Bd3",
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O",
    "e4 c5 Nf3 e6 d4 cxd4 Nxd4",
    "e4 g6 d4 Bg7 Nc3 d6 Nf3",
    "e4 Nf6 e5 Nd5 d4 d6 Nf3",
    "e4 Nc6 d4 d5 Nc3",
    ...drillLines(BIG_DRILLS),
  ],
  extraLines: [...praiseLines(BIG_IDEAS)],
};

// --- 3.5 Weak-Spot Tricks ----------------------------------------------------------------

const TRICK_IDEAS: PraiseIdea[] = ["weak-spot", "fork", "swap-knights", "surprise-jump", "free", "recapture", "escape", "block", "guard", "arrow", "castle", "knights"];
const TRICK_DRILLS: Drill[] = [
  ["e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6", "Ng5"],
  ["e4 e5 Nf3 Nc6 Bc4 d6 O-O Nf6", "Ng5"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6 Ng5 Be7", "Nxf7"],
  ["e4 e5 Nf3 Nc6 Bc4 Nd4", "Nxd4"],
  ["e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4 exd4", "O-O"],
  ["e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5", "Nxe5"],
  ["e4 e5 Nf3 Bc5", "Nxe5"],
  ["e4 e5 Nf3 Qh4", "Nxh4"],
];

const weakSpotTricks: OpeningNode = {
  id: "italian-game.weak-spot-tricks",
  order: 5,
  title: "Weak-Spot Tricks",
  bookName: "Tactics on f7: Ng5, Nxf7 and the …Nd4 trap",
  shortLabel: "Tricks",
  kind: "tactics",
  startingFen: START_FEN,
  blueprintSteps: blueprint("e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6 Ng5 Be7 Nxf7 Qd7 Nxh8", {
    4: [SHARED.bc4, [...arrow("f1", "c4", "gold"), ...arrow("c4", "f7", "gold")]],
    7: [v("tricks.bp.d6", "Their bishop is stuck, so only the king guards the weak spot!"), [{ orig: "f7", brush: "crimson" }]],
    8: [LINES.weakSpot, [...arrow("f3", "g5", "gold"), ...arrow("g5", "f7", "crimson")]],
    9: [v("tricks.bp.be7", "They forgot to guard it. Time to pounce!")],
    10: [LINES.fork, [...arrow("f7", "d8", "crimson"), ...arrow("f7", "h8", "crimson")]],
    12: [v("tricks.bp.nxh8", "Grab the rook! Your attack won big.")],
  }),
  blueprintOutro: v("tricks.outro", "Look for the weak spot, swap sneaky knights, and spot free pieces!"),
  guidedPrompt: v("tricks.guided", "Your turn! Look for a trick before every move."),
  recallPrompt: v("tricks.recall", "No hints now. Find the tricks yourself!"),
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [
    { at: "e4", bonusesCp: { e5: 200 } },
    { at: "e4 e5 Nf3", bonusesCp: { Nc6: 120 } },
    { at: "e4 e5 Nf3 Nc6 Bc4", bonusesCp: { Nf6: 100, Nd4: 150, d6: 80 } },
    { at: "e4 e5 Nf3 Nc6 Bc4 Nf6 d3", bonusesCp: { d6: 250 } },
    { at: "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6 Ng5", bonusesCp: { Be7: 600, Be6: 300 } },
    { at: "e4 e5 Nf3 Nc6 Bc4 d6 O-O", bonusesCp: { Nf6: 200 } },
  ],
  isThemeMove: themeMoves([...ITALIAN_MOVES, "Ng5"]),
  detectHabitTrap: guardFirst,
  evaluateStructure: italianStructure(START_FEN, "trick"),
  praise: italianPraise(TRICK_IDEAS),
  bossMoves: 12,
  reviewDrills: TRICK_DRILLS.map(([pos]) => pos),
  guidedHintShapes: italianHints(ARROW_PLAN),
  bossPersonas: ["scholastic", "pawn-grabber"],
  engineCheckedLines: [
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6 Ng5 Be7 Nxf7 Qd7 Nxh8",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6 Ng5 d5 exd5",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d6 Ng5 Be6 Nxe6 fxe6 Bxe6",
    "e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4 exd4 O-O",
    "e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#",
    "e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 dxe5 Qxh5",
    ...drillLines(TRICK_DRILLS),
  ],
  extraLines: [LINES.guardFirst, ...praiseLines(TRICK_IDEAS)],
};

// --- 3.6 Arrow Boss Arena --------------------------------------------------------------

const BOSS_IDEAS: PraiseIdea[] = ["center", "knights", "arrow", "guard", "helper", "castle", "little-step", "escape", "recapture", "free", "block", "weak-spot", "fork", "swap-knights", "queen-kick"];
const BOSS_DRILLS: Drill[] = [
  ["e4 e5 Nf3 Nc6", "Bc4"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6", "d3"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6", "d3"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O", "c3"],
  ["e4 e5 Nf3 Nc6 Bc4 Nd4", "Nxd4"],
  ["e4 e5 Nf3 Nf6", "Nc3"],
];

const arrowBossArena: OpeningNode = {
  id: "italian-game.arrow-boss-arena",
  order: 6,
  title: "Arrow Boss Arena",
  bookName: "Italian Game: the full setup",
  shortLabel: "Boss",
  kind: "boss",
  startingFen: START_FEN,
  blueprintSteps: blueprint("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O c3 d6 h3 a6 Nbd2 Ba7 Bb3", {
    4: [SHARED.bc4, [...arrow("f1", "c4", "gold"), ...arrow("c4", "f7", "gold")]],
    6: [v("boss.bp.castle", "Castle early, your king loves the corner."), arrow("e1", "g1", "gold")],
    8: [SHARED.d3, [...arrow("d2", "d3"), { orig: "e4", brush: "gold" }]],
    10: [SHARED.c3, arrow("c2", "c3")],
    12: [LINES.littleStep, arrow("h2", "h3")],
    14: [SHARED.nbd2, arrow("b1", "d2")],
    16: [v("boss.bp.bb3", "Bishop steps back but keeps aiming. Safe from pawn kicks!"), arrow("c4", "b3", "gold")],
  }),
  blueprintOutro: v("boss.outro", "Use everything: center, arrow bishop, guard, castle, and look for tricks!"),
  guidedPrompt: v("boss.guided", "Your turn! Build the whole Italian house, step by step."),
  recallPrompt: v("boss.recall", "No hints now. Show the boss your Italian Arrow!"),
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [
    { at: "e4", bonusesCp: { e5: 150 } },
    { at: "e4 e5 Nf3 Nc6 Bc4", bonusesCp: { Bc5: 80, Nf6: 60 } },
  ],
  isThemeMove: themeMoves([...ITALIAN_MOVES, "Ng5", "d4", "exd5", "Be2", "Bd2"]),
  detectHabitTrap: guardFirst,
  evaluateStructure: italianStructure(START_FEN, "arrow"),
  praise: italianPraise(BOSS_IDEAS),
  bossMoves: 14,
  reviewDrills: BOSS_DRILLS.map(([pos]) => pos),
  guidedHintShapes: italianHints(ARROW_PLAN, { kicks: true }),
  bossPersonas: ["club-starter", "queen-rusher", "pawn-grabber", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O c3 d6 h3 a6 Nbd2 Ba7 Bb3",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O c3 d6 h3",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 d5 exd5 Nxd5 O-O",
    "e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Bc4",
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4",
    ...drillLines(BOSS_DRILLS),
  ],
  extraLines: [LINES.guardFirst, ...praiseLines(BOSS_IDEAS)],
};

// --- 3.7–3.9: what now? ------------------------------------------------------------------
// Three lessons for after the house is built (SPEC §12, round 6). Each starts from a
// position the earlier lessons reach, with the opponent to move, and teaches one plan.
// The real-games tree stops at castling, so the bot plays these from the engine; its
// shallow search spreads over many moves, so the branch bonuses are large: they keep it
// on replies the plan was engine-checked against (measured: 99% of its replies when it
// isn't leaving a piece hanging on purpose). What sub-1000 players do around the setup
// (same tree, the lines without early castling): after d3, …d6 and c3 the pin …Bg4 is
// the most common move (32%); after h3 it is …O-O 39%, …Be6 18%, …h6 14%, …a6 7%,
// …Na5 3%.

/**
 * Bias entries for every order in which they can play the `quiet` replies while we play
 * `plan` (from `start`, after `prefix`): at each point the quiet replies not yet played
 * get a big bonus, `always` is added wherever its move is legal, and `atEnd` once the
 * plan has been played. One entry per position (the bot reads the first that matches).
 */
function quietOrders(start: string, prefix: string, plan: string[], quiet: string[], always: Record<string, number>, atEnd: Record<string, number> = {}): NonNullable<OpeningNode["opponentBranchBiases"]> {
  const out: NonNullable<OpeningNode["opponentBranchBiases"]> = [];
  const seen = new Set<string>();
  const walk = (moves: string[], left: string[], step: number) => {
    const at = moves.join(" ");
    const fen = after(at, start);
    const done = step === plan.length;
    if (!seen.has(epd(fen))) {
      seen.add(epd(fen));
      const legal = new Set(new Chess(fen).moves());
      const bonuses = { ...always, ...(done ? atEnd : {}), ...Object.fromEntries(left.map((q) => [q, 600])) };
      out.push({ at, bonusesCp: Object.fromEntries(Object.entries(bonuses).filter(([san]) => legal.has(san))) });
    }
    if (!done) for (const q of left) walk([...moves, q, plan[step]], left.filter((x) => x !== q), step + 1);
  };
  walk(prefix.split(" ").filter(Boolean), quiet, 0);
  return out;
}

// --- 3.7 Knight Tour -------------------------------------------------------------------
// Starts where the boss lesson's blueprint ends (the house, their bishop tucked away and
// ours stepped back), Black to move. Engine findings (depth 14):
//  • The rook slide, the knight back and the knight up are each within 30 cp of the best
//    move against …h6, …Re8 and …Be6 in every order, and against …Bd7 and …Rb8.
//  • …Bxb3: the pawn takes back (within 15 cp). The queen is fine too, but then her next
//    job is a pawn grab the tour would skip (−80), so only the pawn is the plan.
//  • …Na5: the bishop hides on c2 (the best move). After that a center break beats the
//    tour (the tour loses 50–120 in some lines), so the steps stop and any sound move is
//    fine; the bot is steered away from it.
//  • …Qe7 and …Kh8 make the break or a knight jump stronger than the tour (−46 to −85):
//    the bot is steered away. …Nh5 allows a knight trick on their center pawn (+0.9) and
//    …d5 wants taking (the tour moves lose 40–160): the steps wait in both.
//  • Starting a move earlier, with the bishop still on its first square, was tried and
//    dropped: there …Na5 and …Be6 make stepping back lose up to 47–74.

const TOUR_START = after("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O c3 d6 h3 a6 Nbd2 Ba7 Bb3");
const TOUR_DRILLS: Drill[] = [
  ["h6", "Re1"],
  ["Re8", "Re1"],
  ["h6 Re1 Re8", "Nf1"],
  ["h6 Re1 Re8 Nf1 Be6", "Ng3"],
  ["Be6 Re1 Bxb3", "axb3"],
  ["Na5", "Bc2"],
];

const knightTour: OpeningNode = {
  id: "italian-game.knight-tour",
  order: 7,
  title: "Knight Tour",
  bookName: "Giuoco Pianissimo: Re1 and Nbd2–f1–g3",
  shortLabel: "Tour",
  kind: "concept",
  startingFen: TOUR_START,
  blueprintSteps: blueprint(
    "h6 Re1 Re8 Nf1 Be6 Ng3",
    {
      0: [v("tour.bp.start", "Your house is built. Now your sleepy knight goes on a trip!"), [{ orig: "d2", brush: "gold" }]],
      1: [PLAN_LINES.rookOver, [...arrow("f1", "e1", "gold"), ...arrow("e1", "e4")]],
      3: [PLAN_LINES.knightBack, arrow("d2", "f1", "gold")],
      5: [PLAN_LINES.knightArrives, [...arrow("f1", "g3", "gold"), ...arrow("g3", "f5", "sapphire"), ...arrow("g3", "h5", "sapphire")]],
    },
    TOUR_START,
  ),
  blueprintOutro: v("tour.outro", "Rook over, knight back, knight up. Your sleepy knight joined the attack!"),
  guidedPrompt: v("tour.guided", "Your turn! Slide the rook over, then take your knight on its trip."),
  recallPrompt: v("tour.recall", "No hints now. Take your knight on its trip!"),
  stageMoves: { guided: 3, recall: 3 },
  opponentBranchBiases: quietOrders(TOUR_START, "", ["Re1", "Nf1", "Ng3"], ["h6", "Re8", "Be6"], { Bd7: 250, Na5: -600, Qe7: -500, Kh8: -500, Nh5: -600, Nh7: -300, Ne7: -300, d5: -300 }),
  isThemeMove: isPlanMove(TOUR_STEPS),
  evaluateStructure: planStructure(TOUR_START, "tour"),
  praise: planPraise(TOUR_STEPS),
  bossMoves: 10,
  reviewDrills: TOUR_DRILLS.map(([pos]) => pos),
  guidedHintShapes: planHints(TOUR_STEPS),
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    // Their quiet replies in every order (the bot is steered to these), then other replies.
    "h6 Re1 Re8 Nf1 Be6 Ng3",
    "h6 Re1 Be6 Nf1 Re8 Ng3",
    "Re8 Re1 h6 Nf1 Be6 Ng3",
    "Re8 Re1 Be6 Nf1 h6 Ng3",
    "Be6 Re1 h6 Nf1 Re8 Ng3",
    "Be6 Re1 Re8 Nf1 h6 Ng3",
    "Bd7 Re1 h6 Nf1 Re8 Ng3",
    "Rb8 Re1 h6 Nf1 Be6 Ng3",
    "Be6 Re1 Bxb3 axb3 h6 Nf1 Re8 Ng3",
    "h6 Re1 Na5 Bc2",
    ...drillLines(TOUR_DRILLS),
  ],
  extraLines: planLines(TOUR_STEPS),
};

// --- 3.8 Break the Pin -----------------------------------------------------------------
// Starts one move before the little step (1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O Nf6 5.d3 d6
// 6.c3, a position 3.1 reaches), Black to move: …Bg4 is the most common move here in
// sub-1000 games. Engine findings (depth 14):
//  • …Bg4: the little pawn step is within 8 cp of the best move.
//  • …Bxf3: the queen takes back (+0.8); the pawn by the king loses two pawns' worth.
//    With the other knight already behind, that knight takes (the queen is within 21–44).
//    After the trade the tour is too slow (the rook slide loses 51–66): no step there.
//  • …Bh5: the other knight, the rook slide, the knight back and the knight kick are each
//    within 30 cp against …O-O, …h6 and …a6 in every order, and against …Qd7. If they
//    castle long a pawn storm is better (−47): the steps stop.
//  • …Be6: trading bishops is best or within 13 cp; stepping back loses 16–36 and the
//    tour after it 50–95. So: trade, bring the knight out, and that is all.
//  • Without the pin (another first reply) a center push is often best (the little step
//    loses 74 against …Qd7): no step, any sound move is fine.
//  • Chasing the bishop with the pawns in front of the king is sharp: not taught.

const PIN_START = after("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3");
const PIN_DRILLS: Drill[] = [
  ["Bg4", "h3"],
  ["Bg4 h3 Bh5", "Nbd2"],
  ["Bg4 h3 Bxf3", "Qxf3"],
  ["Bg4 h3 Be6", "Bxe6"],
  ["Bg4 h3 Bh5 Nbd2 O-O", "Re1"],
  ["Bg4 h3 Bh5 Nbd2 O-O Re1 h6", "Nf1"],
  ["Bg4 h3 Bh5 Nbd2 O-O Re1 h6 Nf1 a6", "Ng3"],
  ["Bg4 h3 Bh5 Nbd2 O-O Re1 h6 Nf1 a6 Ng3 Bxf3", "Qxf3"],
];

const breakThePin: OpeningNode = {
  id: "italian-game.break-the-pin",
  order: 8,
  title: "Break the Pin",
  bookName: "The …Bg4 pin: h3, Nbd2, Re1 and Nf1–g3",
  shortLabel: "Pin",
  kind: "concept",
  startingFen: PIN_START,
  blueprintSteps: blueprint(
    "Bg4 h3 Bh5 Nbd2 O-O Re1 h6 Nf1 a6 Ng3 Bxf3 Qxf3",
    {
      0: [v("pin.bp.bg4", "Their bishop pins your knight. If it moves, your queen is lost!"), [...arrow("g4", "f3", "crimson"), ...arrow("f3", "d1", "crimson")]],
      1: [PLAN_LINES.askBishop, arrow("h2", "h3", "gold")],
      2: [v("pin.bp.bh5", "The bishop backs up, but it keeps the pin."), arrow("h5", "f3", "crimson")],
      3: [PLAN_LINES.backUp, [...arrow("b1", "d2", "gold"), ...arrow("d2", "f3")]],
      5: [PLAN_LINES.rookOver, arrow("f1", "e1")],
      7: [PLAN_LINES.knightBack, arrow("d2", "f1")],
      9: [PLAN_LINES.kickBishop, [...arrow("f1", "g3", "gold"), ...arrow("g3", "h5", "crimson")]],
      10: [v("pin.bp.bxf3", "They trade the bishop for your knight.")],
      11: [PLAN_LINES.queenBack, [...arrow("d1", "f3", "gold"), { orig: "g2", brush: "emerald" }]],
    },
    PIN_START,
  ),
  blueprintOutro: v("pin.outro", "Pinned knight? Ask with a pawn, then bring your other knight around!"),
  guidedPrompt: v("pin.guided", "Your turn! Ask the bishop with your little pawn, then bring help."),
  recallPrompt: v("pin.recall", "No hints now. Break that pin!"),
  stageMoves: { guided: 5, recall: 5 },
  opponentBranchBiases: [
    { at: "", bonusesCp: { Bg4: 1000 } },
    { at: "Bg4 h3", bonusesCp: { Bh5: 700, Bxf3: 600, Be6: 500, h5: -600 } },
    ...quietOrders(PIN_START, "Bg4 h3 Bh5 Nbd2", ["Re1", "Nf1", "Ng3"], ["O-O", "h6", "a6"], { g5: -600, Qd7: -300, Na5: -300 }, { Bg6: 600, Bxf3: 600 }),
  ],
  isThemeMove: isPlanMove(PIN_STEPS),
  evaluateStructure: planStructure(PIN_START, "pin"),
  praise: planPraise(PIN_STEPS),
  bossMoves: 10,
  reviewDrills: PIN_DRILLS.map(([pos]) => pos),
  guidedHintShapes: planHints(PIN_STEPS),
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    "Bg4 h3 Bh5 Nbd2 O-O Re1 h6 Nf1 a6 Ng3 Bxf3 Qxf3",
    // Their quiet replies in every order (the bot is steered to these), then other replies.
    "Bg4 h3 Bh5 Nbd2 O-O Re1 a6 Nf1 h6 Ng3",
    "Bg4 h3 Bh5 Nbd2 h6 Re1 O-O Nf1 a6 Ng3",
    "Bg4 h3 Bh5 Nbd2 h6 Re1 a6 Nf1 O-O Ng3",
    "Bg4 h3 Bh5 Nbd2 a6 Re1 O-O Nf1 h6 Ng3",
    "Bg4 h3 Bh5 Nbd2 a6 Re1 h6 Nf1 O-O Ng3",
    "Bg4 h3 Bh5 Nbd2 Qd7 Re1 O-O Nf1 h6 Ng3",
    "Bg4 h3 Bh5 Nbd2 O-O Re1 Bxf3 Nxf3",
    "Bg4 h3 Be6 Bxe6 fxe6 Nbd2",
    "Bg4 h3 h5 hxg4",
    ...drillLines(PIN_DRILLS),
  ],
  extraLines: planLines(PIN_STEPS),
};

// --- 3.9 Center Break ------------------------------------------------------------------
// Starts where the knight tour ended (3.7's blueprint), Black to move. Engine findings
// (depth 14):
//  • Before the tour the break just loses a pawn (the knight in front of the queen leaves
//    the pawn one guard short, −1.2): that is why it comes last.
//  • Here it is the best move or close against …Rb8 (−13), …Bd7, …Nh7, …b5 (best), …Qe7
//    (−24) and …Qd7 (−31 at depth 14, −8 at depth 16), and after …Bxb3 axb3 (−6 to −26).
//    Against …Na5 it loses 57 and against …Bb6 47: no step there, and the bot is steered
//    away from both.
//  • …exd4: the helper pawn takes back (the knight loses 53). …Bxb3: the pawn takes back
//    (after the break the queen taking loses 65–90; before it the pawn is within 14–24).
//  • If they leave bishop and knight in front of the pawn, it steps on and forks them (+5).
//  • …d5 after the pawns are traded: push past (+0.8 to +1.2; taking loses 117). Not with
//    their queen on the pawn's file (−473): no step there. …d5 before the trade: take it.

const BREAK_START = after("h6 Re1 Re8 Nf1 Be6 Ng3", TOUR_START);
const BREAK_DRILLS: Drill[] = [
  ["Rb8", "d4"],
  ["Bd7", "d4"],
  ["Bxb3", "axb3"],
  ["Rb8 d4 exd4", "cxd4"],
  ["Rb8 d4 Bxb3", "axb3"],
  ["Rb8 d4 b5", "d5"],
  ["Rb8 d4 exd4 cxd4 d5", "e5"],
];

const centerBreak: OpeningNode = {
  id: "italian-game.center-break",
  order: 9,
  title: "Center Break",
  bookName: "The d3–d4 break after Re1, Nf1–g3 and Bb3",
  shortLabel: "Break",
  kind: "concept",
  startingFen: BREAK_START,
  blueprintSteps: blueprint(
    "Rb8 d4 Bxb3 axb3 exd4 cxd4 d5 e5",
    {
      0: [v("break.bp.start", "Knight tour done, rook ready. Time to open the middle!"), [{ orig: "d3", brush: "gold" }]],
      1: [PLAN_LINES.centerBreak, [...arrow("d3", "d4", "gold"), ...arrow("c3", "d4"), ...arrow("d1", "d4")]],
      2: [v("break.bp.bxb3", "They trade bishops first.")],
      3: [PLAN_LINES.pawnBack, [...arrow("a2", "b3", "gold"), ...arrow("d1", "d4")]],
      4: [v("break.bp.exd4", "Now they take your pawn.")],
      5: [PLAN_LINES.helperTakes, [...arrow("c3", "d4", "gold"), { orig: "e4", brush: "gold" }]],
      6: [v("break.bp.d5", "Their pawn pokes your new center."), arrow("d5", "e4", "crimson")],
      7: [LINES.pushPast, [...arrow("e4", "e5", "gold"), ...arrow("e5", "f6", "crimson")]],
    },
    BREAK_START,
  ),
  blueprintOutro: v("break.outro", "Pieces ready first, then push. A center break opens the board for you!"),
  guidedPrompt: v("break.guided", "Your turn! Everything is ready. Push the pawn in the middle!"),
  recallPrompt: v("break.recall", "No hints now. Break open the middle!"),
  stageMoves: { guided: 4, recall: 4 },
  opponentBranchBiases: [
    { at: "", bonusesCp: { Rb8: 600, Bxb3: 600, Qd7: 500, Nh7: 300, Bd7: 300, d5: -600, Na5: -600, Bb6: -600, Nh5: -600, Ne7: -300 } },
    { at: "Qd7 d4", bonusesCp: { exd4: 600, Bxb3: 600 } },
    { at: "Rb8 d4", bonusesCp: { exd4: 600, Bxb3: 600 } },
    { at: "Bxb3 axb3", bonusesCp: { Qd7: 600, Rb8: 500, d5: -600, Ne7: -300 } },
    { at: "Bxb3 axb3 Qd7 d4", bonusesCp: { exd4: 700 } },
    { at: "Bxb3 axb3 Rb8 d4", bonusesCp: { exd4: 700 } },
    { at: "Qd7 d4 exd4 cxd4", bonusesCp: { Bxb3: 600, d5: 600 } },
    { at: "Rb8 d4 exd4 cxd4", bonusesCp: { Bxb3: 600, d5: 600 } },
    { at: "Qd7 d4 exd4 cxd4 Bxb3 axb3", bonusesCp: { d5: 700 } },
    { at: "Rb8 d4 exd4 cxd4 Bxb3 axb3", bonusesCp: { d5: 700 } },
  ],
  isThemeMove: isPlanMove(BREAK_STEPS),
  evaluateStructure: planStructure(BREAK_START, "break"),
  praise: planPraise(BREAK_STEPS),
  bossMoves: 10,
  reviewDrills: BREAK_DRILLS.map(([pos]) => pos),
  guidedHintShapes: planHints(BREAK_STEPS),
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    "Rb8 d4 Bxb3 axb3 exd4 cxd4 d5 e5",
    "Rb8 d4 exd4 cxd4 Bxb3 axb3 d5 e5",
    "Bxb3 axb3 Qd7 d4 exd4 cxd4 d5 e5",
    "Bxb3 axb3 Rb8 d4 exd4 cxd4 d5 e5",
    "Qd7 d4 exd4 cxd4 d5 e5",
    "Qd7 d4 Bxb3 axb3 exd4 cxd4 d5 e5",
    "Qd7 d4 Rad8 d5",
    "Qd7 d4 d5 exd5",
    "Rb8 d4 d5 exd5",
    "Nh7 d4",
    ...drillLines(BREAK_DRILLS),
  ],
  extraLines: planLines(BREAK_STEPS),
};

/** Review drills by node id (for tests). */
export const DRILLS: Record<string, Drill[]> = {
  [aimTheArrow.id]: AIM_DRILLS,
  [guardTheCenter.id]: GUARD_DRILLS,
  [kickTheQueen.id]: KICK_DRILLS,
  [bigCenter.id]: BIG_DRILLS,
  [weakSpotTricks.id]: TRICK_DRILLS,
  [arrowBossArena.id]: BOSS_DRILLS,
  [knightTour.id]: TOUR_DRILLS,
  [breakThePin.id]: PIN_DRILLS,
  [centerBreak.id]: BREAK_DRILLS,
};

const plugin: OpeningPlugin = {
  id: "italian-game",
  order: 3,
  title: "Italian Game",
  subtitle: "White",
  repertoireSlot: "white-main",
  playerColor: "w",
  accentTheme: "crimson",
  badgeAssetId: assets.badge.id,
  fallbackIcon: "swords",
  introVoice: v("intro", "Welcome to the Italian Game! Aim your bishop at their weak spot."),
  explorer: "italian-game",
  // The dream setup: center pawn, knight, arrow bishop, castle, d3 and c3, the little step, the last knight.
  recipe: "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 O-O h3 a6 Nbd2",
  assets,
  nodes: [aimTheArrow, guardTheCenter, kickTheQueen, bigCenter, weakSpotTricks, arrowBossArena, knightTour, breakThePin, centerBreak],
};

export default plugin;
