// The London System (White; its badge art is "the London Fortress"). SPEC §7.1, round 2 (§12).
//
// Every taught line was run through Stockfish (depth 14) before it was written
// here; `npm run validate` re-checks engineCheckedLines, which include every
// blueprint, every branch we teach and every review drill with its answer.
// Engine findings that shaped the lessons are noted next to the node.

import type { BlueprintStep, DrawableShape, OpeningNode, OpeningPlugin, VoiceLine } from "../../types.ts";
import { START_FEN, after } from "../../../chess/position.ts";
import { assets } from "./assets.ts";
import {
  CHAOS_PLAN,
  DOOR_STEPS,
  FORTRESS_PLAN,
  HIDEOUT_PLAN,
  LINES,
  OUTPOST_STEPS,
  PYRAMID_PLAN,
  RAID_LINES,
  STEP_BACK_STEPS,
  e3BeforeBishop,
  gateHints,
  habits,
  isChaosMove,
  isLondonMove,
  isPlanMove,
  isRaidMove,
  londonHints,
  londonPraise,
  londonStructure,
  nc3BlocksPyramid,
  planHints,
  planLines,
  planPraise,
  planStructure,
  praiseLines,
  raidHints,
  raidPraise,
  type PraiseIdea,
} from "./predicates.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `london-system.${voiceId}`, voiceText });

/** A blueprint from a move list; `say` puts a voice line (and arrow) on chosen plies, by SAN index. */
function blueprint(moves: string, say: Record<number, [VoiceLine, DrawableShape[]?]>, from = START_FEN): BlueprintStep[] {
  const sans = moves.split(/\s+/);
  after(moves, from); // throws on a typo
  return sans.map((moveSan, i) => ({ moveSan, voice: say[i]?.[0], shapes: say[i]?.[1] ?? [] }));
}

/** A review drill: a position (moves from the node start, player to move) and the plan move the hint shows. */
export type Drill = [position: string, answer: string];

const drillLines = (drills: Drill[]) => drills.map(([pos, answer]) => `${pos} ${answer}`);

const ALL_IDEAS: PraiseIdea[] = ["center", "bishop-first", "door", "knights", "pyramid", "other-bishop", "castle", "house", "escape", "guard", "recapture", "free", "queen-kick", "block"];

// --- 1.1 Escape the Gate -----------------------------------------------------

const GATE_IDEAS: PraiseIdea[] = ["center", "bishop-first", "door", "knights", "other-bishop", "castle"];
const GATE_DRILLS: Drill[] = [
  ["d4 d5", "Bf4"],
  ["d4 Nf6", "Bf4"],
  ["d4 d5 Bf4 Nf6", "e3"],
  ["d4 d5 Bf4 Nc6", "e3"],
  ["d4 d5 Bf4 Nf6 e3 e6", "Nf3"],
  ["d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7", "Bd3"],
  ["d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 O-O", "O-O"],
];

const escapeTheGate: OpeningNode = {
  id: "london-system.escape-the-gate",
  order: 1,
  title: "Escape the Gate",
  bookName: "London System: 1.d4 and 2.Bf4",
  shortLabel: "Gate",
  kind: "concept",
  startingFen: START_FEN,
  blueprintSteps: [
    { moveSan: "d4", voice: v("gate.bp.d4", "Push the queen's pawn two steps. Grab the center!"), shapes: [{ orig: "d2", dest: "d4", brush: "emerald" }] },
    { moveSan: "d5", shapes: [] },
    { moveSan: "Bf4", voice: v("gate.bp.bf4", "Bishop out the gate first, before the door closes!"), shapes: [{ orig: "c1", dest: "f4", brush: "gold" }] },
    { moveSan: "Nf6", shapes: [] },
    {
      moveSan: "e3",
      voice: v("gate.bp.e3", "Now this pawn closes the door. Your bishop is already free!"),
      shapes: [
        { orig: "e2", dest: "e3", brush: "emerald" },
        { orig: "f4", brush: "gold" },
      ],
    },
    { moveSan: "e6", shapes: [] },
    { moveSan: "Nf3", voice: v("gate.bp.nf3", "Knight out, jumping toward the center."), shapes: [{ orig: "g1", dest: "f3", brush: "emerald" }] },
    { moveSan: "Be7", shapes: [] },
    { moveSan: "Bd3", voice: v("gate.bp.bd3", "The other bishop comes out too."), shapes: [{ orig: "f1", dest: "d3", brush: "emerald" }] },
    { moveSan: "O-O", shapes: [] },
    { moveSan: "O-O", voice: v("gate.bp.castle", "Castle! Your king hides safely behind its pawns."), shapes: [{ orig: "e1", dest: "g1", brush: "gold" }] },
  ],
  blueprintOutro: v("gate.outro", "Three goals: grab the center, bring pieces out, castle your king!"),
  guidedPrompt: v("gate.guided", "Your turn! Grab the center, then get your bishop out."),
  recallPrompt: v("gate.recall", "No hints now. Show me the London start!"),
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [{ at: "d4", bonusesCp: { d5: 60, Nf6: 40, e6: 30 } }],
  isThemeMove: isLondonMove,
  detectHabitTrap: e3BeforeBishop,
  evaluateStructure: londonStructure(START_FEN, "bishop-first"),
  praise: londonPraise(GATE_IDEAS),
  bossMoves: 12,
  reviewDrills: GATE_DRILLS.map(([pos]) => pos),
  guidedHintShapes: gateHints,
  bossPersonas: ["club-starter", "queen-rusher", "scholastic"],
  engineCheckedLines: ["d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 O-O O-O", "d4 Nf6 Bf4 d5 e3 e6 Nf3", "d4 e6 Bf4 d5 e3 Nf6 Nf3", ...drillLines(GATE_DRILLS)],
  extraLines: [LINES.e3TrapsBishop, ...praiseLines(GATE_IDEAS)],
};

// --- 1.2 Pawn Pyramid ---------------------------------------------------------
// Engine findings:
//  • Their queen on the b-file side (…c5 + …Qb6): the queen steps beside (Qc2) when the
//    king's knight is out; with the queen's knight on d2 instead, in front (Qb3) is better.
//    Leaving the pawn (Nbd2 Qxb2) is a gambit the engine allows but no 6-year-old should.
//  • …cxd4: take back with the e-pawn (best). After that the f4 bishop has no pawn guard,
//    so when …Bd6 offers a trade, trade first: castling there drops the bishop (−6 pawns).
//  • …Bf5 with the knight on d2: the queen can't reach the d3 square, so a bishop there is
//    only safe while the side pawn can take back (cxd3). With the pawn already on c3 it
//    just hangs (Bd3?? Bxd3 loses a piece).

const PYRAMID_IDEAS: PraiseIdea[] = ["center", "bishop-first", "door", "pyramid", "knights", "other-bishop", "castle", "guard", "recapture"];
const PYRAMID_DRILLS: Drill[] = [
  ["d4 d5 Bf4 Nf6 e3 c5", "c3"],
  ["d4 d5 Bf4 Nf6 e3 c5 c3 Nc6", "Nf3"],
  ["d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 Qb6", "Qc2"],
  ["d4 d5 Bf4 Nf6 e3 c5 c3 Qb6", "Qc2"],
  ["d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 cxd4", "exd4"],
  ["d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 cxd4 exd4 Bg4", "Nbd2"],
  ["d4 d5 Bf4 Nf6 e3 Bf5 Nf3 e6 Nbd2 c5 Bd3 Bxd3", "cxd3"],
  ["d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bd3 Bxf4", "exf4"],
];

const pawnPyramid: OpeningNode = {
  id: "london-system.pawn-pyramid",
  order: 2,
  title: "Pawn Pyramid",
  bookName: "The c3–d4–e3 pawn triangle; …c5 and …Qb6",
  shortLabel: "Pyramid",
  kind: "concept",
  startingFen: START_FEN,
  blueprintSteps: blueprint("d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 cxd4 exd4 Bg4 Nbd2 e6 Bd3 Bd6 Bxd6 Qxd6 O-O", {
    5: [v("pyramid.bp.c5", "Their side pawn pokes at your center pawn."), [{ orig: "c5", dest: "d4", brush: "crimson" }]],
    6: [
      v("pyramid.bp.c3", "Pawn Pyramid! Three pawns hold hands and guard the middle."),
      [
        { orig: "c3", brush: "gold" },
        { orig: "d4", brush: "gold" },
        { orig: "e3", brush: "gold" },
      ],
    ],
    8: [v("pyramid.bp.nf3", "Knight out toward the middle."), [{ orig: "g1", dest: "f3", brush: "emerald" }]],
    10: [v("pyramid.bp.exd4", "They took a pawn. Take it back!"), [{ orig: "e3", dest: "d4", brush: "emerald" }]],
    12: [v("pyramid.bp.nbd2", "The other knight tucks in behind your pawns."), [{ orig: "b1", dest: "d2", brush: "emerald" }]],
    14: [v("pyramid.bp.bd3", "Other bishop out, ready to castle."), [{ orig: "f1", dest: "d3", brush: "emerald" }]],
    15: [v("pyramid.bp.bd6", "Their bishop wants to fight yours."), [{ orig: "d6", dest: "f4", brush: "crimson" }]],
    16: [v("pyramid.bp.bxd6", "Trade first! Three points for three points."), [{ orig: "f4", dest: "d6", brush: "gold" }]],
    18: [v("pyramid.bp.castle", "Castle! Pyramid built, pieces out, king safe."), [{ orig: "e1", dest: "g1", brush: "gold" }]],
  }),
  blueprintOutro: v("pyramid.outro", "Build the pyramid. If they take a pawn, take it back!"),
  guidedPrompt: v("pyramid.guided", "Build the Pawn Pyramid, then bring both knights out."),
  recallPrompt: v("pyramid.recall", "No hints now. Build your pyramid and watch their queen!"),
  stageMoves: { guided: 6, recall: 6 },
  opponentBranchBiases: [
    { at: "d4", bonusesCp: { d5: 80, Nf6: 20 } },
    { at: "d4 d5 Bf4", bonusesCp: { Nf6: 70, e6: 20 } },
    { at: "d4 d5 Bf4 Nf6 e3", bonusesCp: { c5: 120, e6: 30, Bf5: 30 } },
    { at: "d4 d5 Bf4 Nf6 e3 c5 c3", bonusesCp: { Nc6: 60, Qb6: 80 } },
    { at: "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3", bonusesCp: { Qb6: 100, cxd4: 90 } },
    { at: "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2", bonusesCp: { Qb6: 90, cxd4: 90 } },
    { at: "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 cxd4 exd4", bonusesCp: { Bg4: 60, Bf5: 60 } },
    { at: "d4 d5 Bf4 Nf6 e3 e6 Nf3", bonusesCp: { Bd6: 80, c5: 40 } },
  ],
  isThemeMove: isLondonMove,
  detectHabitTrap: habits(e3BeforeBishop, nc3BlocksPyramid),
  evaluateStructure: londonStructure(START_FEN, "pyramid"),
  praise: londonPraise(PYRAMID_IDEAS),
  bossMoves: 12,
  reviewDrills: PYRAMID_DRILLS.map(([pos]) => pos),
  guidedHintShapes: londonHints(PYRAMID_PLAN),
  bossPersonas: ["club-starter", "pawn-grabber", "scholastic"],
  engineCheckedLines: [
    "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 cxd4 exd4 Bg4 Nbd2 e6 Bd3 Bd6 Bxd6 Qxd6 O-O",
    "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 Qb6 Qb3",
    "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 cxd4 exd4",
    "d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bd3 Bxf4 exf4 O-O O-O",
    "d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bxd6 Qxd6 Nbd2 O-O Bd3 c5 c3 Nc6 O-O",
    "d4 d5 Bf4 Nc6 e3 Nf6 c3 Bf5 Nf3 e6 Nbd2",
    ...drillLines(PYRAMID_DRILLS),
  ],
  extraLines: [LINES.e3TrapsBishop, LINES.nc3BlocksPyramid, ...praiseLines(PYRAMID_IDEAS)],
};

// --- 1.3 Bishop's Little House -----------------------------------------------
// Starts after 1.d4 d5 2.Bf4 Nf6 3.e3 (1.1 and 1.2 drill the start), Black to move.
// Engine findings:
//  • …Nh5 chasing the bishop: with the little house built, Bh2 is best. Without it,
//    Be5 is best and Bg5 is fine; Bg3 (allowing …Nxg3) was about a third of a pawn
//    worse at depth 14, so we don't teach it here.
//  • The little house isn't always right: after the dark bishops are traded it just
//    loses time, and against …Nc6 with …Bf5 it costs over half a pawn. The hint only
//    shows it while the bishop is out and their knight can chase it.

const HIDEOUT_START = after("d4 d5 Bf4 Nf6 e3");
const HIDEOUT_IDEAS: PraiseIdea[] = ["house", "escape", "knights", "other-bishop", "castle", "pyramid", "recapture"];
const HIDEOUT_DRILLS: Drill[] = [
  ["e6 Nf3 Be7", "h3"],
  ["g6 Nf3 Bg7", "h3"],
  ["e6 Nf3 Be7 h3 O-O Bd3 Nh5", "Bh2"],
  ["g6 Nf3 Bg7 h3 Nh5", "Bh2"],
  ["e6 Nf3 Nh5", "Be5"],
  ["e6 Nf3 Be7 h3 O-O", "Bd3"],
  ["e6 Nf3 Bd6", "Bxd6"],
];

const bishopHideoutCastle: OpeningNode = {
  id: "london-system.bishop-hideout-castle",
  order: 3,
  title: "Bishop's Little House",
  bookName: "h3 and the h2 retreat; kingside castling",
  shortLabel: "Hideout",
  kind: "concept",
  startingFen: HIDEOUT_START,
  blueprintSteps: blueprint(
    "e6 Nf3 Be7 h3 O-O Bd3 Nh5 Bh2 c5 c3 Nc6 Nbd2 Nf6 O-O",
    {
      3: [
        v("hideout.bp.h3", "Tiny pawn step. Now your bishop has a little house!"),
        [
          { orig: "h2", dest: "h3", brush: "emerald" },
          { orig: "h2", brush: "gold" },
        ],
      ],
      5: [v("hideout.bp.bd3", "Other bishop out, so the king can castle."), [{ orig: "f1", dest: "d3", brush: "emerald" }]],
      6: [v("hideout.bp.nh5", "Their knight chases your bishop!"), [{ orig: "h5", dest: "f4", brush: "crimson" }]],
      7: [v("hideout.bp.bh2", "Bishop hops into its little house. Safe!"), [{ orig: "f4", dest: "h2", brush: "gold" }]],
      9: [v("hideout.bp.c3", "The pyramid pawn joins in."), [{ orig: "c2", dest: "c3", brush: "emerald" }]],
      13: [v("hideout.bp.castle", "Castle! Bishop safe, king safe."), [{ orig: "e1", dest: "g1", brush: "gold" }]],
    },
    HIDEOUT_START,
  ),
  blueprintOutro: v("hideout.outro", "Little house for the bishop, other bishop out, then castle!"),
  guidedPrompt: v("hideout.guided", "Make a little house for your bishop, then castle!"),
  recallPrompt: v("hideout.recall", "No hints now. Keep your bishop safe and castle!"),
  stageMoves: { guided: 5, recall: 6 },
  opponentBranchBiases: [
    { at: "", bonusesCp: { e6: 90, g6: 70 } },
    { at: "e6 Nf3", bonusesCp: { Be7: 50, Nh5: 60, Bd6: 40 } },
    { at: "e6 Nf3 Be7 h3", bonusesCp: { "O-O": 60, Nh5: 40 } },
    { at: "e6 Nf3 Be7 h3 O-O Bd3", bonusesCp: { Nh5: 120 } },
    { at: "g6 Nf3", bonusesCp: { Bg7: 90 } },
    { at: "g6 Nf3 Bg7 h3", bonusesCp: { Nh5: 120 } },
  ],
  isThemeMove: isLondonMove,
  evaluateStructure: londonStructure(HIDEOUT_START, "hideout"),
  praise: londonPraise(HIDEOUT_IDEAS),
  bossMoves: 12,
  reviewDrills: HIDEOUT_DRILLS.map(([pos]) => pos),
  guidedHintShapes: londonHints(HIDEOUT_PLAN),
  bossPersonas: ["club-starter", "queen-rusher", "tournament-challenger"],
  engineCheckedLines: [
    "e6 Nf3 Be7 h3 O-O Bd3 Nh5 Bh2 c5 c3 Nc6 Nbd2 Nf6 O-O",
    "g6 Nf3 Bg7 h3 Nh5 Bh2 O-O Be2 c5 O-O",
    "e6 Nf3 Nh5 Bg5 Be7 Bxe7 Qxe7",
    "Bf5 Nf3 e6 h3 Bd6 Bxd6 Qxd6 Bd3 Bxd3 Qxd3 O-O O-O",
    "Bg4 Nf3 e6 h3 Bh5 Nbd2",
    "e6 Nf3 Bd6 Bg3 O-O Bd3",
    "e6 Nf3 Bd6 Bxd6 Qxd6 Nbd2 O-O Bd3 c5 c3 Nc6 O-O",
    ...drillLines(HIDEOUT_DRILLS),
  ],
  extraLines: praiseLines(HIDEOUT_IDEAS),
};

// --- 1.4 Chaos Punisher -------------------------------------------------------
// Engine findings:
//  • 1…e5 2.dxe5 wins a pawn, but then the London autopilot (e3) is a mistake in
//    several lines (−0.7 to −1 pawn): develop the knights, guard the extra pawn, chase
//    the queen. Against 3…Qe7 the knight to c3 is too slow (−0.6); the bishop guards.
//  • Early …Qb6 before our side pawn moves: knight to c3, and if the queen grabs the
//    pawn, the d5 pawn is free. Guarding with the queen (Qc1) loses most of a pawn here.
// The …Qb4+ queen check and Bxc7 against early queen raids are too hard for the
// youngest; they moved to 1.6 (SPEC §12). The bot here is steered away from them:
// negative bonuses make those queen moves rare (the queen-rusher used to play …Qb4+
// there nine times in ten; now about one in thirty).

const CHAOS_IDEAS: PraiseIdea[] = ["free", "queen-kick", "block", "recapture", "escape", "guard", "bishop-first", "knights", "castle"];
const CHAOS_DRILLS: Drill[] = [
  ["d4 e5", "dxe5"],
  ["d4 e5 dxe5 Bb4+", "c3"],
  ["d4 e5 dxe5 Qh4", "Nf3"],
  ["d4 e5 dxe5 Nc6", "Nf3"],
  ["d4 d5 Bf4 c5 e3 Qb6", "Nc3"],
  ["d4 d5 Bf4 c5 e3 Qb6 Nc3 Qxb2", "Nxd5"],
];

const chaosPunisher: OpeningNode = {
  id: "london-system.chaos-punisher",
  order: 4,
  title: "Chaos Punisher",
  bookName: "Englund Gambit (1…e5) and an early …Bb4+",
  shortLabel: "Chaos",
  kind: "tactics",
  startingFen: START_FEN,
  blueprintSteps: blueprint("d4 e5 dxe5 Bb4+ c3 Bc5 Bf4 Ne7 e3 a5 Nf3 O-O Nbd2 d5 Bd3 Ng6 O-O", {
    1: [v("chaos.bp.e5", "Whoa! Their pawn steps up where yours can take it."), [{ orig: "e5", brush: "crimson" }]],
    2: [v("chaos.bp.dxe5", "Free pawn! Take it."), [{ orig: "d4", dest: "e5", brush: "emerald" }]],
    3: [v("chaos.bp.bb4", "Check! Remember ABC."), [{ orig: "b4", dest: "e1", brush: "crimson" }]],
    4: [v("chaos.bp.c3", "Block with a pawn, and it chases their bishop away!"), [{ orig: "c2", dest: "c3", brush: "gold" }]],
    6: [v("chaos.bp.bf4", "Bishop out first. It guards your extra pawn."), [{ orig: "f4", dest: "e5", brush: "gold" }]],
    10: [v("chaos.bp.nf3", "Knights out fast! Wild moves wasted their time."), [{ orig: "g1", dest: "f3", brush: "emerald" }]],
    16: [v("chaos.bp.castle", "Castle! A pawn ahead, and your king is safe."), [{ orig: "e1", dest: "g1", brush: "gold" }]],
  }),
  blueprintOutro: v("chaos.outro", "Wild moves? Take free stuff, chase their queen, bring pieces out!"),
  guidedPrompt: v("chaos.guided", "They play wild moves. Look for free stuff first!"),
  recallPrompt: v("chaos.recall", "No hints now. Punish their wild moves!"),
  stageMoves: { guided: 5, recall: 6 },
  opponentBranchBiases: [
    { at: "d4", bonusesCp: { e5: 220 } },
    { at: "d4 e5 dxe5", bonusesCp: { "Bb4+": 90, Qh4: 70, Qe7: 50, Nc6: 30 } },
    { at: "d4 e5 dxe5 Nc6 Nf3", bonusesCp: { "Bb4+": 90 } },
    // Away from the 1.6 raids (negative = a penalty).
    { at: "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4", bonusesCp: { "Qb4+": -450 } },
    { at: "d4 e5 dxe5 Qe7 Bf4", bonusesCp: { "Qb4+": -450, Qh4: -300 } },
    { at: "d4 e6 Bf4", bonusesCp: { "Bb4+": 80, Qf6: -300, Qh4: -300 } },
    { at: "d4 d5 Bf4", bonusesCp: { c5: 90 } },
    { at: "d4 d5 Bf4 c5 e3", bonusesCp: { Qb6: 160 } },
  ],
  isThemeMove: isChaosMove,
  evaluateStructure: londonStructure(START_FEN, "no-material-lost"),
  praise: londonPraise(CHAOS_IDEAS),
  bossMoves: 12,
  reviewDrills: CHAOS_DRILLS.map(([pos]) => pos),
  guidedHintShapes: londonHints(CHAOS_PLAN),
  bossPersonas: ["queen-rusher", "scholastic"],
  engineCheckedLines: [
    "d4 e5 dxe5 Bb4+ c3 Bc5 Bf4 Ne7 e3 a5 Nf3 O-O Nbd2 d5 Bd3 Ng6 O-O",
    "d4 e5 dxe5 Nc6 Nf3 Bb4+ c3 Be7 Bf4",
    "d4 e5 dxe5 Qh4 Nf3 Qe7 Nc3",
    "d4 e5 dxe5 d6 Bf4 Nc6 Nf3",
    "d4 d5 Bf4 Nf6 e3 e6 Nf3 Bb4+ Nbd2",
    "d4 d5 Bf4 Nf6 e3 e6 Nf3 Bb4+ c3",
    "d4 e5 dxe5 Nc6 Nf3",
    "d4 d5 Bf4 e6 e3 Bb4+ c3",
    ...drillLines(CHAOS_DRILLS),
  ],
  extraLines: praiseLines(CHAOS_IDEAS),
};

// --- 1.5 Fortress Boss ----------------------------------------------------------

/** The dream setup, both sides, for the recipe card and the boss recap. */
const RECIPE = "d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 c3 O-O Nbd2 c5 Bd3 Nc6 h3 b6 O-O";
const BOSS_DRILLS: Drill[] = [
  ["d4 d5", "Bf4"],
  ["d4 d5 Bf4 Nf6 e3 c5", "c3"],
  ["d4 e5", "dxe5"],
  ["d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nf3 Qb6", "Qc2"],
  ["d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 c3 O-O", "Nbd2"],
];

const londonBossArena: OpeningNode = {
  id: "london-system.london-boss-arena",
  order: 5,
  title: "Fortress Boss",
  bookName: "London System: the full setup",
  shortLabel: "Boss",
  kind: "boss",
  startingFen: START_FEN,
  blueprintSteps: blueprint(RECIPE, {
    0: [v("boss.bp.d4", "Center pawn!"), [{ orig: "d2", dest: "d4", brush: "emerald" }]],
    2: [v("boss.bp.bf4", "Bishop out first!"), [{ orig: "c1", dest: "f4", brush: "gold" }]],
    8: [
      v("boss.bp.c3", "Pawn Pyramid!"),
      [
        { orig: "c3", brush: "gold" },
        { orig: "d4", brush: "gold" },
        { orig: "e3", brush: "gold" },
      ],
    ],
    10: [v("boss.bp.knights", "Both knights out."), [{ orig: "b1", dest: "d2", brush: "emerald" }]],
    14: [v("boss.bp.h3", "Little house for the bishop."), [{ orig: "h2", dest: "h3", brush: "emerald" }]],
    16: [v("boss.bp.castle", "Castle! The fortress is built."), [{ orig: "e1", dest: "g1", brush: "gold" }]],
  }),
  blueprintOutro: v("boss.outro", "That's the whole fortress. Now go beat the boss!"),
  guidedPrompt: v("boss.guided", "Warm up! Build your fortress one piece at a time."),
  recallPrompt: v("boss.recall", "No hints now. Show the boss your fortress!"),
  stageMoves: { guided: 3, recall: 4 },
  isThemeMove: isLondonMove,
  detectHabitTrap: habits(e3BeforeBishop, nc3BlocksPyramid),
  evaluateStructure: londonStructure(START_FEN, "bishop-first"),
  praise: londonPraise(ALL_IDEAS),
  bossMoves: 14,
  reviewDrills: BOSS_DRILLS.map(([pos]) => pos),
  guidedHintShapes: londonHints(FORTRESS_PLAN),
  bossPersonas: ["club-starter", "queen-rusher", "pawn-grabber", "scholastic", "tournament-challenger"],
  engineCheckedLines: [RECIPE, "d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 h3 O-O c3 c5 Nbd2 Nc6 Bd3 b6 O-O", ...drillLines(BOSS_DRILLS)],
  extraLines: [LINES.e3TrapsBishop, LINES.nc3BlocksPyramid, ...praiseLines(ALL_IDEAS)],
};

// --- 1.6 Queen Raid Masters ---------------------------------------------------
// The advanced follow-up to 1.4, after the boss (SPEC §12: too hard for the youngest
// at first). Engine findings (depth 14 and 16):
//  • 1…e5 2.dxe5 Nc6 3.Nf3 Qe7 4.Bf4 Qb4+: only the bishop block (Bd2) holds; c3 or a
//    knight block drops the f4 bishop to the queen (−4 to −5 pawns).
//  • 5…Qxb2: only 6.Nc3 (now the queen guards the corner rook). 6…Bb4: only 7.Rb1, and
//    after 7…Qa3, 8.Nd5 (threat: the knight forks king and rook) is best. 8.Rb3 was about
//    two thirds of a pawn worse at depth 16, so we don't teach it.
//  • 6…Nb4 (eyeing the pawn beside the king): only 7.Nd4 (+3); anything slow loses to …Nxc2+.
//  • 5…Qe7 or 5…Qc5 (the queen goes home): the queen's knight to c3.
//  • In the blueprint, 11.Bd3?? loses most of a pawn to …Nxd5; Be2 is safe.
//  • 1…e6 2.Bf4 Qf6/Qh4: the c7 pawn is free (Bxc7, best by a pawn or more). After
//    2…Qh4 3.Bxc7 Nc6 the scores swing between Nf3 and e3 with depth, so no drill there;
//    after 3…d6 the knight chases the queen (Nf3, best).

const RAID_DRILLS: Drill[] = [
  ["d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+", "Bd2"],
  ["d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2", "Nc3"],
  ["d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Bb4", "Rb1"],
  ["d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Bb4 Rb1 Qa3", "Nd5"],
  ["d4 e6 Bf4 Qf6", "Bxc7"],
  ["d4 e6 Bf4 Qh4", "Bxc7"],
  ["d4 e6 Bf4 Qh4 Bxc7 d6", "Nf3"],
];
const RAID = "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Bb4 Rb1 Qa3 Nd5 Bxd2+ Qxd2 Kd8 e4 Nge7 Be2 Re8 O-O";

const queenRaidMasters: OpeningNode = {
  id: "london-system.queen-raid-masters",
  order: 6,
  title: "Queen Raid Masters",
  bookName: "Englund Gambit: the …Qe7 and …Qb4+ trap",
  shortLabel: "Raids",
  kind: "tactics",
  startingFen: START_FEN,
  blueprintSteps: blueprint(RAID, {
    6: [v("raid.bp.bf4", "Bishop out. It guards your extra pawn."), [{ orig: "f4", dest: "e5", brush: "gold" }]],
    7: [
      v("raid.bp.qb4", "Check! And their queen attacks your bishop at the same time."),
      [
        { orig: "b4", dest: "e1", brush: "crimson" },
        { orig: "b4", dest: "f4", brush: "crimson" },
      ],
    ],
    8: [v("raid.bp.bd2", "Block with the bishop! The check is gone, and the bishop is safe."), [{ orig: "f4", dest: "d2", brush: "gold" }]],
    9: [v("raid.bp.qxb2", "Their queen grabs a pawn. Now she eyes your rook!"), [{ orig: "b2", dest: "a1", brush: "crimson" }]],
    10: [
      LINES.raidKnightOut,
      [
        { orig: "b1", dest: "c3", brush: "gold" },
        { orig: "d1", dest: "a1", brush: "emerald" },
      ],
    ],
    11: [v("raid.bp.bb4", "Their bishop joins in and gangs up on your knight."), [{ orig: "b4", dest: "c3", brush: "crimson" }]],
    12: [LINES.raidRookChase, [{ orig: "a1", dest: "b1", brush: "gold" }]],
    14: [
      LINES.raidKnightJump,
      [
        { orig: "c3", dest: "d5", brush: "gold" },
        { orig: "d5", dest: "c7", brush: "sapphire" },
      ],
    ],
    16: [v("raid.bp.qxd2", "Check! Take their bishop back with your queen."), [{ orig: "d1", dest: "d2", brush: "emerald" }]],
    20: [v("raid.bp.be2", "Other bishop out, so the king can castle."), [{ orig: "f1", dest: "e2", brush: "emerald" }]],
    22: [v("raid.bp.castle", "Castle! Their queen raid failed, and your king is safe."), [{ orig: "e1", dest: "g1", brush: "gold" }]],
  }),
  blueprintOutro: v("raid.outro", "Queen check? Block with the bishop. Queen ran off? Grab the pawn she left!"),
  guidedPrompt: v("raid.guided", "Their queen comes out early! Block the check, then grab free pawns!"),
  recallPrompt: v("raid.recall", "No hints now. Show their queen who's the boss!"),
  // Long enough to reach the rook chase and the knight jump (the raid's eighth player move).
  stageMoves: { guided: 8, recall: 8 },
  opponentBranchBiases: [
    { at: "d4", bonusesCp: { e5: 220, e6: 170 } },
    { at: "d4 e5 dxe5", bonusesCp: { Nc6: 250 } },
    { at: "d4 e5 dxe5 Nc6 Nf3", bonusesCp: { Qe7: 300 } },
    { at: "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4", bonusesCp: { "Qb4+": 350 } },
    { at: "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2", bonusesCp: { Qxb2: 350 } },
    { at: "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3", bonusesCp: { Bb4: 300 } },
    { at: "d4 e6 Bf4", bonusesCp: { Qf6: 300, Qh4: 280 } },
  ],
  isThemeMove: isRaidMove,
  evaluateStructure: londonStructure(START_FEN, "no-material-lost"),
  praise: raidPraise,
  bossMoves: 12,
  reviewDrills: RAID_DRILLS.map(([pos]) => pos),
  guidedHintShapes: raidHints,
  bossPersonas: ["queen-rusher", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    RAID,
    "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qe7 Nc3",
    "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qc5 Nc3",
    "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Nb4 Nd4",
    "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Bb4 Rb1 Qxc3 Bxc3 Bxc3+ Nd2",
    "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Bb4 Rb1 Bxc3 Rxb2",
    "d4 e6 Bf4 Qf6 Bxc7 Nc6 Nf3",
    "d4 e6 Bf4 Qf6 Bxc7 Qe7 e3",
    "d4 e6 Bf4 Qf6 Bxc7 Qxd4 Qxd4",
    "d4 e6 Bf4 Qh4 Bxc7 Qxd4 Qxd4",
    ...drillLines(RAID_DRILLS),
  ],
  extraLines: RAID_LINES,
};

// --- 1.7–1.9: what now? -------------------------------------------------------
// Three lessons for after the setup (SPEC §12, round 5). Each starts from a position
// the earlier lessons reach, with the opponent to move, and teaches one plan. The
// real-games data ends before these positions, so the bot plays from the engine. Its
// shallow search spreads over many moves, so the branch bonuses are large: they keep it
// on replies the plan was engine-checked against (measured: about nine games in ten).

// --- 1.7 Step Back, Bishop ----------------------------------------------------
// Starts after 1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3, Black to move (…Bd6 is the most common
// reply in sub-1000 games, 29%). Engine findings:
//  • …Bd6: trading (1.2, 1.3), stepping back and Bd3 are all within a fifth of a pawn.
//    This lesson teaches stepping back, as a second good answer.
//  • …Bxg3: the rook's pawn takes back (+0.4); the pawn beside the king loses about a
//    pawn against it. With the pawn on g3, castling short was half a pawn worse than
//    the knight jump at depth 15, so this lesson has no castling step.
//  • After the setup the knight jump is best or close to it (against …b6 it wins).

const STEP_BACK_START = after("d4 d5 Bf4 Nf6 e3 e6 Nf3");
const STEP_BACK_DRILLS: Drill[] = [
  ["Bd6", "Bg3"],
  ["Bd6 Bg3 Bxg3", "hxg3"],
  ["Bd6 Bg3 O-O", "Nbd2"],
  ["Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5", "c3"],
  ["Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5 c3 Nc6", "Bd3"],
  ["Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5 c3 Nc6 Bd3 h6", "Ne5"],
  ["Bd6 Bg3 O-O Nbd2 c5 c3 Nc6 Bd3 Bxg3", "hxg3"],
];

const stepBack: OpeningNode = {
  id: "london-system.step-back",
  order: 7,
  title: "Step Back, Bishop",
  bookName: "…Bd6: Bg3 and hxg3",
  shortLabel: "Step back",
  kind: "concept",
  startingFen: STEP_BACK_START,
  blueprintSteps: blueprint(
    "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5 c3 Nc6 Bd3 h6 Ne5",
    {
      0: [v("step-back.bp.bd6", "Their bishop wants to trade with yours."), [{ orig: "d6", dest: "f4", brush: "crimson" }]],
      1: [LINES.stepBack, [{ orig: "f4", dest: "g3", brush: "gold" }]],
      3: [
        LINES.openRoad,
        [
          { orig: "h2", dest: "g3", brush: "gold" },
          { orig: "h1", dest: "h7", brush: "emerald" },
        ],
      ],
      5: [LINES.knightBehind, [{ orig: "b1", dest: "d2", brush: "emerald" }]],
      7: [
        LINES.pyramid,
        [
          { orig: "c3", brush: "gold" },
          { orig: "d4", brush: "gold" },
          { orig: "e3", brush: "gold" },
        ],
      ],
      11: [LINES.outpost, [{ orig: "f3", dest: "e5", brush: "gold" }]],
    },
    STEP_BACK_START,
  ),
  blueprintOutro: v("step-back.outro", "Step back, take toward the middle, then jump in with your knight!"),
  guidedPrompt: v("step-back.guided", "Their bishop offers a trade. This time, step back!"),
  recallPrompt: v("step-back.recall", "No hints now. Step back and keep building!"),
  stageMoves: { guided: 6, recall: 6 },
  opponentBranchBiases: [
    { at: "", bonusesCp: { Bd6: 1000 } },
    { at: "Bd6 Bg3", bonusesCp: { Bxg3: 600, "O-O": 400 } },
    { at: "Bd6 Bg3 Bxg3 hxg3", bonusesCp: { "O-O": 500, c5: 250 } },
    { at: "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2", bonusesCp: { c5: 500, Nbd7: 200, h6: 200 } },
    { at: "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5 c3", bonusesCp: { Nc6: 500 } },
    { at: "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5 c3 Nc6 Bd3", bonusesCp: { h6: 300, b6: 300 } },
    { at: "Bd6 Bg3 O-O Nbd2", bonusesCp: { c5: 500, b6: 250 } },
    { at: "Bd6 Bg3 O-O Nbd2 c5 c3", bonusesCp: { Nc6: 500 } },
    { at: "Bd6 Bg3 O-O Nbd2 c5 c3 Nc6 Bd3", bonusesCp: { Bxg3: 500, Qe7: 250 } },
  ],
  isThemeMove: isPlanMove(STEP_BACK_STEPS),
  evaluateStructure: planStructure(STEP_BACK_START, "step-back"),
  praise: planPraise(STEP_BACK_STEPS),
  bossMoves: 10,
  reviewDrills: STEP_BACK_DRILLS.map(([pos]) => pos),
  guidedHintShapes: planHints(STEP_BACK_STEPS),
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5 c3 Nc6 Bd3 h6 Ne5",
    "Bd6 Bg3 O-O Nbd2 c5 c3 Nc6 Bd3 Bxg3 hxg3 h6 Ne5",
    "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5 c3 Nc6 Bd3 b6 Ne5",
    "Bd6 Bg3 c5 c3 O-O Nbd2 Nc6 Bd3 b6 Ne5",
    "Bd6 Bg3 O-O Nbd2 c5 c3 Nc6 Bd3 Qe7 Ne5",
    "Bd6 Bg3 Ne4 Nbd2 Nxg3 hxg3",
    // The building moves in another order, and against other replies.
    "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 c5 Bd3",
    "Bd6 Bg3 Bxg3 hxg3 c5 Nbd2",
    "Bd6 Bg3 c5 Nbd2",
    "Bd6 Bg3 O-O Nbd2 b6 Bd3 Bb7 Ne5",
    "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 Nbd7 Bd3 c5 c3",
    "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 Nbd7 Bd3 c5 Ne5",
    "Bd6 Bg3 Bxg3 hxg3 O-O Nbd2 h6 Bd3 c5 Ne5",
    ...drillLines(STEP_BACK_DRILLS),
  ],
  extraLines: planLines(STEP_BACK_STEPS),
};

// --- 1.8 Knight in the Middle ---------------------------------------------------
// Starts from the finished setup (the recipe), Black to move. Engine findings:
//  • The knight jump is sound against every quiet reply tried (…Bb7, …Bd6, …a5, …a6, …h6,
//    …Bd7, …Re8): within a fifth of a pawn of the best move. Against …Ne8 it is only just
//    sound, so the bot is steered away from that. If they take the center pawn first,
//    taking back comes first (the steps stand down while we are behind in material).
//  • …Nxe5: the pawn takes back (+0.4, and it hits their other knight); the bishop
//    taking back gives the edge away. If the knight runs to the back or the side, the
//    queen to the fourth rank is best (+0.6), and once they answer her (king to the
//    corner, or the pawn up) the second knight follows.
//  • If their knight jumps forward instead (…Ne4) the queen swing is still best, but one
//    move later only a hard rook move holds the edge: no step there, and the bot is
//    steered away from it.
//  • If they ignore the queen, a bishop move wins material (+2); the lesson has no step
//    for it (the engine's clue shows it). If they answer with the f-pawn two steps, the
//    pawn takes it in passing (+2); the bot is steered away from that.
//  • With their queen beside the bishop (…Qc7) a queen step to the third rank loses a
//    piece, so there is no step for when they don't trade: any sound move is fine there.

const OUTPOST_START = after(RECIPE);
const OUTPOST_DRILLS: Drill[] = [
  ["Bb7", "Ne5"],
  ["Bd6", "Ne5"],
  ["h6", "Ne5"],
  ["Bb7 Ne5 Nxe5", "dxe5"],
  ["Bb7 Ne5 Nxe5 dxe5 Nd7", "Qg4"],
  ["Bb7 Ne5 Nxe5 dxe5 Ne8", "Qg4"],
  ["Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 Kh8", "Nf3"],
];

const knightOutpost: OpeningNode = {
  id: "london-system.knight-outpost",
  order: 8,
  title: "Knight in the Middle",
  bookName: "The e5 outpost: Ne5, then Qg4",
  shortLabel: "Outpost",
  kind: "concept",
  startingFen: OUTPOST_START,
  blueprintSteps: blueprint(
    "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 Kh8 Nf3",
    {
      1: [
        v("outpost.bp.ne5", "Knight jumps to the middle! Your pawn and bishop both guard it."),
        [
          { orig: "f3", dest: "e5", brush: "gold" },
          { orig: "d4", dest: "e5", brush: "emerald" },
          { orig: "f4", dest: "e5", brush: "emerald" },
        ],
      ],
      2: [v("outpost.bp.nxe5", "They trade knights."), [{ orig: "c6", dest: "e5", brush: "crimson" }]],
      3: [
        LINES.pawnKick,
        [
          { orig: "d4", dest: "e5", brush: "gold" },
          { orig: "e5", dest: "f6", brush: "sapphire" },
        ],
      ],
      5: [v("outpost.bp.qg4", "Their king lost a guard. Queen swings over to attack!"), [{ orig: "d1", dest: "g4", brush: "gold" }]],
      7: [LINES.joinAttack, [{ orig: "d2", dest: "f3", brush: "emerald" }]],
    },
    OUTPOST_START,
  ),
  blueprintOutro: v("outpost.outro", "Knight to the middle. If they trade, your pawn chases their knight!"),
  guidedPrompt: v("outpost.guided", "Your setup is built. Now jump a knight into the middle!"),
  recallPrompt: v("outpost.recall", "No hints now. Jump in and start the attack!"),
  stageMoves: { guided: 4, recall: 4 },
  opponentBranchBiases: [
    { at: "", bonusesCp: { Bb7: 700, Bd6: 350, h6: 350, Ne8: -400, cxd4: -200 } },
    { at: "Bb7 Ne5", bonusesCp: { Nxe5: 800, Qc7: -400 } },
    { at: "Bd6 Ne5", bonusesCp: { Bb7: 400, Qc7: -400 } },
    { at: "h6 Ne5", bonusesCp: { Nxe5: 500, Bb7: 400, Qc7: -400 } },
    { at: "Bb7 Ne5 Nxe5 dxe5", bonusesCp: { Nd7: 600, Ne8: 400, Ne4: -400 } },
    { at: "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4", bonusesCp: { Kh8: 500, g6: 500, f5: -800 } },
    { at: "Bb7 Ne5 Nxe5 dxe5 Ne8 Qg4", bonusesCp: { Kh8: 500, g6: 500, f5: -800 } },
  ],
  isThemeMove: isPlanMove(OUTPOST_STEPS),
  evaluateStructure: planStructure(OUTPOST_START, "outpost"),
  praise: planPraise(OUTPOST_STEPS),
  bossMoves: 10,
  reviewDrills: OUTPOST_DRILLS.map(([pos]) => pos),
  guidedHintShapes: planHints(OUTPOST_STEPS),
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 Kh8 Nf3",
    "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 g6 Nf3",
    "Bb7 Ne5 Nxe5 dxe5 Ne8 Qg4",
    "Bb7 Ne5 Nxe5 dxe5 Nd7 Qg4 c4 Bc2",
    "Bd6 Ne5",
    "a5 Ne5",
    "a6 Ne5",
    "Bd7 Ne5",
    "Re8 Ne5",
    "Ne8 Ne5",
    ...drillLines(OUTPOST_DRILLS),
  ],
  extraLines: planLines(OUTPOST_STEPS),
};

// --- 1.9 Open the Door --------------------------------------------------------
// Starts after the bishops were traded (1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Bd6 5.Bxd6 Qxd6,
// then the setup), Black to move. Engine findings:
//  • The rook behind the door pawn is the best move or within a fifth of a pawn against
//    every quiet reply tried (…b6, …h6, …Rd8, …Bd7, …a5, …a6, …g6, …Re8, …Qe7).
//  • The pawn push after it is best or close in all of them. If they take it, the knight
//    takes back; if they take the other pawn instead, the door pawn steps on and forks
//    queen and knight (+3).
//  • …e5 first (their own break, the engine's choice) makes the push a mistake, so the
//    steps don't apply then and the bot is steered away from it.

const DOOR_START = after("d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bxd6 Qxd6 Nbd2 O-O Bd3 c5 c3 Nc6 O-O");
const DOOR_DRILLS: Drill[] = [
  ["b6", "Re1"],
  ["h6", "Re1"],
  ["Rd8", "Re1"],
  ["b6 Re1 Bb7", "e4"],
  ["b6 Re1 Bb7 e4 dxe4", "Nxe4"],
  ["b6 Re1 Bb7 e4 cxd4", "e5"],
  ["b6 Re1 Bb7 e4 dxe4 Nxe4 Nxe4", "Bxe4"],
];

const openTheDoor: OpeningNode = {
  id: "london-system.open-the-door",
  order: 9,
  title: "Open the Door",
  bookName: "The e3–e4 pawn break",
  shortLabel: "Break",
  kind: "concept",
  startingFen: DOOR_START,
  blueprintSteps: blueprint(
    "b6 Re1 Bb7 e4 dxe4 Nxe4 Nxe4 Bxe4",
    {
      1: [
        LINES.rookBehind,
        [
          { orig: "f1", dest: "e1", brush: "gold" },
          { orig: "e3", brush: "emerald" },
        ],
      ],
      3: [v("door.bp.e4", "Remember the door you closed? Now push it open!"), [{ orig: "e3", dest: "e4", brush: "gold" }]],
      5: [LINES.knightBack, [{ orig: "d2", dest: "e4", brush: "emerald" }]],
      7: [
        v("door.bp.bxe4", "Now your bishop and rook have open roads!"),
        [
          { orig: "e4", dest: "h7", brush: "emerald" },
          { orig: "e1", dest: "e3", brush: "emerald" },
        ],
      ],
    },
    DOOR_START,
  ),
  blueprintOutro: v("door.outro", "All your pieces out? Rook behind the pawn, then open the door!"),
  guidedPrompt: v("door.guided", "Everything is out. Get ready to open the door!"),
  recallPrompt: v("door.recall", "No hints now. Rook behind the pawn, then push!"),
  stageMoves: { guided: 4, recall: 4 },
  opponentBranchBiases: [
    { at: "", bonusesCp: { b6: 700, h6: 400, Rd8: 400, e5: -800 } },
    { at: "b6 Re1", bonusesCp: { Bb7: 700, h6: 300, e5: -800 } },
    { at: "h6 Re1", bonusesCp: { b6: 500, Rd8: 300, e5: -800 } },
    { at: "Rd8 Re1", bonusesCp: { b6: 500, e5: -800 } },
    // Taking the other pawn walks into the fork (the engine sees it, about −3), so it needs
    // the biggest bonus to come up at all: about one game in three, the lesson's fun part.
    { at: "b6 Re1 Bb7 e4", bonusesCp: { dxe4: 600, cxd4: 950, Nxe4: 300 } },
    { at: "b6 Re1 Bb7 e4 dxe4 Nxe4", bonusesCp: { Nxe4: 600 } },
  ],
  isThemeMove: isPlanMove(DOOR_STEPS),
  evaluateStructure: planStructure(DOOR_START, "open-door"),
  praise: planPraise(DOOR_STEPS),
  bossMoves: 10,
  reviewDrills: DOOR_DRILLS.map(([pos]) => pos),
  guidedHintShapes: planHints(DOOR_STEPS),
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    "b6 Re1 Bb7 e4 dxe4 Nxe4 Nxe4 Bxe4",
    "b6 Re1 Bb7 e4 cxd4 e5",
    "b6 Re1 Bb7 e4 Nxe4 Bxe4",
    "Rd8 Re1 b6 e4",
    "h6 Re1 b6 e4",
    "h6 Re1 Rd8 e4",
    "Bd7 Re1 Rac8 e4",
    "b6 Re1 Rd8 e4",
    "a5 Re1 b6 e4",
    "g6 Re1",
    "Re8 Re1 b6 e4",
    "a6 Re1",
    "Qe7 Re1",
    "b6 Re1 Rb8 e4",
    "b6 Re1 h6 e4",
    ...drillLines(DOOR_DRILLS),
  ],
  extraLines: planLines(DOOR_STEPS),
};

const plugin: OpeningPlugin = {
  id: "london-system",
  order: 1,
  title: "London System",
  subtitle: "White",
  repertoireSlot: "white-main",
  playerColor: "w",
  accentTheme: "emerald",
  badgeAssetId: assets.badge.id,
  fallbackIcon: "castle",
  introVoice: v("intro", "Welcome to the London System! Let's build an army that never cracks."),
  explorer: "london-system",
  recipe: RECIPE,
  assets,
  nodes: [escapeTheGate, pawnPyramid, bishopHideoutCastle, chaosPunisher, londonBossArena, queenRaidMasters, stepBack, knightOutpost, openTheDoor],
};

/** Review drills with their answers, by node id (for tests). */
export const DRILLS: Record<string, Drill[]> = {
  [escapeTheGate.id]: GATE_DRILLS,
  [pawnPyramid.id]: PYRAMID_DRILLS,
  [bishopHideoutCastle.id]: HIDEOUT_DRILLS,
  [chaosPunisher.id]: CHAOS_DRILLS,
  [londonBossArena.id]: BOSS_DRILLS,
  [queenRaidMasters.id]: RAID_DRILLS,
  [stepBack.id]: STEP_BACK_DRILLS,
  [knightOutpost.id]: OUTPOST_DRILLS,
  [openTheDoor.id]: DOOR_DRILLS,
};

export default plugin;
