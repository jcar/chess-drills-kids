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
import { START_FEN, after } from "../../../chess/position.ts";
import { assets } from "./assets.ts";
import {
  ARROW_PLAN,
  BIG_CENTER_PLAN,
  GUARD_PLAN,
  KICK_PLAN,
  LINES,
  guardFirst,
  italianHints,
  italianPraise,
  italianStructure,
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

/** Review drills by node id (for tests). */
export const DRILLS: Record<string, Drill[]> = {
  [aimTheArrow.id]: AIM_DRILLS,
  [guardTheCenter.id]: GUARD_DRILLS,
  [kickTheQueen.id]: KICK_DRILLS,
  [bigCenter.id]: BIG_DRILLS,
  [weakSpotTricks.id]: TRICK_DRILLS,
  [arrowBossArena.id]: BOSS_DRILLS,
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
  nodes: [aimTheArrow, guardTheCenter, kickTheQueen, bigCenter, weakSpotTricks, arrowBossArena],
};

export default plugin;
