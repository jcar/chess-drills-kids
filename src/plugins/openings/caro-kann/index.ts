// The Caro-Kann Shield (Black). SPEC §7.2. Every blueprint, branch and review
// answer below was run through Stockfish (depth 14–18) before it was written;
// `npm run validate` re-checks the engineCheckedLines.
//
// Engine findings that shaped the lessons:
//   - Exchange (2.3): with White's bishop on d3, …Bf5 just hangs (≈ −600); the bishop
//     goes to g4 instead. Against Qb3 with White's bishop on f4, …Qc7?? drops the queen
//     to Bxc7; …Qd7 is the guard. With Nc3 + Bf4, …Nc6? allows Nb5 (≈ −120).
//   - Taking back with the queen (…Qxd5) instead of the helper pawn costs 55–75 cp.
//   - Advance (2.2) and Classical (2.6): …e6 before …Bf5 costs 46 / 94 cp, so the habit
//     is an 'undo' there; elsewhere it is a gentle 'nudge'.
//   - Early queens (2.4): after 2.Bc4 d5 3.Bb3 dxe4 4.Qh5, …Nf6?? loses (Qxf7+); guard
//     the pawn by the king with …e6 or kick with …g6. After 2.Qh5 Nf6 3.Qe5, …d6! kicks
//     again; 3…d5? loses ≈ 65.
//   - 1.d4 (2.5): against an early c4, …Bf5 loses 70–90 cp (Qb3 hits b7), so the
//     bishop habit never fires with a White pawn on c4; …c6 (the helper pawn) comes first.

import type { Square } from "chess.js";
import type { BlueprintStep, DrawableShape, OpeningNode, OpeningPlugin, VoiceLine } from "../../types.ts";
import { START_FEN } from "../../../chess/position.ts";
import { assets } from "./assets.ts";
import {
  LINES,
  e6LocksBishop,
  guardsKingPawn,
  guardsPawn,
  hintsFrom,
  kickHint,
  kicksQueen,
  kingPawnHint,
  blocksCheckWithPiece,
  bishopEscapes,
  pokesChain,
  praiseFrom,
  praiseRules as P,
  queenTakesBack,
  shieldHints,
  shieldStructure,
  themeMoves,
  traps,
} from "./predicates.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `caro-kann.${voiceId}`, voiceText });

/** Lines shared by several blueprints. */
const SHARED = {
  castle: v("castle", "Castle! Your king hides safely behind its pawns."),
  knightGuards: v("knight-guards", "Knight out! It guards your center pawn."),
  lastBishop: v("last-bishop", "The last bishop steps out. Now the king can castle."),
  fairTrade: v("fair-trade", "Bishops swap. That's a fair trade, three for three!"),
};

/** Blueprint step helpers: `k` = a kid move with a voice line, `o` = an opponent move. */
const arrow = (orig: Square, dest: Square, brush: DrawableShape["brush"] = "emerald"): DrawableShape[] => [{ orig, dest, brush }];
const step = (moveSan: string, shapes: DrawableShape[] = [], voice?: VoiceLine): BlueprintStep => ({ moveSan, shapes, ...(voice ? { voice } : {}) });

// --- 2.1 Helper Pawn ------------------------------------------------------------

const HELPER = {
  exd5: v("helper.bp.exd5", "They take your center pawn. What now?"),
  cxd5: v("helper.bp.cxd5", "Take back with the helper pawn! Still a center pawn."),
  outro: v("helper.outro", "The helper pawn makes sure you always keep a center pawn!"),
  guided: v("helper.guided", "Your turn! Helper pawn first, then the center pawn."),
  recall: v("helper.recall", "No hints now. Show me the helper pawn plan!"),
};

const helperPawn: OpeningNode = {
  id: "caro-kann.helper-pawn",
  order: 1,
  title: "The Helper Pawn",
  shortLabel: "Helper",
  kind: "concept",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "e4",
  blueprintSteps: [
    step("e4"),
    step("c6", arrow("c7", "c6", "gold"), LINES.helperPawn),
    step("d4"),
    step("d5", [...arrow("d7", "d5"), { orig: "c6", brush: "gold" }], LINES.centerPawn),
    step("exd5", arrow("e4", "d5", "crimson"), HELPER.exd5),
    step("cxd5", arrow("c6", "d5", "gold"), HELPER.cxd5),
    step("Nf3"),
    step("Nf6", [...arrow("g8", "f6"), { orig: "d5", brush: "gold" }], SHARED.knightGuards),
    step("Bd3"),
    step("Nc6", arrow("b8", "c6")),
    step("O-O"),
    step("Bg4", arrow("c8", "g4", "gold"), LINES.bishopFirst),
    step("c3"),
    step("e6", arrow("e7", "e6")),
    step("Re1"),
    step("Bd6", arrow("f8", "d6")),
    step("Nbd2"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: HELPER.outro,
  guidedPrompt: HELPER.guided,
  recallPrompt: HELPER.recall,
  stageMoves: { guided: 3, recall: 4 },
  opponentBranchBiases: [
    { at: "e4 c6", bonusesCp: { d4: 80, Nf3: 40, Nc3: 40 } },
    { at: "e4 c6 d4 d5", bonusesCp: { exd5: 220, e5: -60 } },
    { at: "e4 c6 Nf3 d5", bonusesCp: { exd5: 150 } },
    { at: "e4 c6 Nc3 d5", bonusesCp: { exd5: 150 } },
  ],
  isThemeMove: themeMoves(["c6", "d5", "Nf6", "Nc6", "Bg4", "Bf5", "e6", "Bd6", "Be7", "Nd7", "Nbd7", "dxe4"], [kicksQueen, guardsKingPawn]),
  detectHabitTrap: traps(queenTakesBack, e6LocksBishop),
  evaluateStructure: shieldStructure(),
  praise: praiseFrom(P.helperPawn, P.centerPawn, P.takeBackHelper, P.bishopFirst, P.closeDoor, P.kickQueen, P.blockCheck),
  bossMoves: 12,
  reviewDrills: ["e4 c6 d4", "e4 c6 Nf3", "e4 c6 d4 d5 exd5", "e4 c6 Nf3 d5 exd5", "e4 c6 Nc3 d5 exd5", "e4 c6 Qf3 d5 exd5"],
  guidedHintShapes: shieldHints,
  bossPersonas: ["club-starter", "scholastic"],
  engineCheckedLines: [
    "e4 c6 d4 d5 exd5 cxd5 Nf3 Nf6 Bd3 Nc6 O-O Bg4 c3 e6 Re1 Bd6 Nbd2 O-O",
    "e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 Bd3 Bg4",
    "e4 c6 Nc3 d5 exd5 cxd5 d4 Nf6",
    "e4 c6 Qf3 d5 exd5 cxd5",
    "e4 c6 d4 d5 e5 Bf5",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5",
  ],
  extraLines: [LINES.queenTakesBack, LINES.e6LocksBishop, LINES.helperPawn, LINES.centerPawn, LINES.takeBackHelper, LINES.bishopFirst, LINES.closeDoor, LINES.doorAfterBishop, LINES.kickQueen, LINES.blockCheck],
};

// --- 2.2 Advance Escape -----------------------------------------------------------

const ADVANCE = {
  e5: v("advance.bp.e5", "Their pawn pushes past. Quick, get your bishop out!"),
  ne7: v("advance.bp.ne7", "Knights tiptoe out behind your pawn wall."),
  outro: v("advance.outro", "Bishop out first, then build the pyramid. If chased, hop back!"),
  guided: v("advance.guided", "Your turn! When their pawn pushes past, get your bishop out."),
  recall: v("advance.recall", "No hints now. Bishop out, then close the door!"),
};

const advanceEscape: OpeningNode = {
  id: "caro-kann.advance-escape",
  order: 2,
  title: "The Great Escape",
  shortLabel: "Escape",
  kind: "concept",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "e4",
  blueprintSteps: [
    step("e4"),
    step("c6", arrow("c7", "c6")),
    step("d4"),
    step("d5", arrow("d7", "d5")),
    step("e5", arrow("e4", "e5", "crimson"), ADVANCE.e5),
    step("Bf5", arrow("c8", "f5", "gold"), LINES.bishopFirst),
    step("Nf3"),
    step("e6", [...arrow("e7", "e6"), { orig: "c6", brush: "gold" }, { orig: "d5", brush: "gold" }], LINES.closeDoor),
    step("Be2"),
    step("Nd7", arrow("b8", "d7")),
    step("O-O"),
    step("Ne7", arrow("g8", "e7"), ADVANCE.ne7),
    step("Nbd2"),
    step("Ng6", arrow("e7", "g6")),
    step("Nb3"),
    step("Be7", arrow("f8", "e7"), SHARED.lastBishop),
    step("Re1"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: ADVANCE.outro,
  guidedPrompt: ADVANCE.guided,
  recallPrompt: ADVANCE.recall,
  stageMoves: { guided: 3, recall: 4 },
  opponentBranchBiases: [
    { at: "e4 c6", bonusesCp: { d4: 200 } },
    { at: "e4 c6 d4 d5", bonusesCp: { e5: 250 } },
    { at: "e4 c6 d4 d5 e5 Bf5", bonusesCp: { g4: 220, h4: 200, Nc3: 60 } },
    { at: "e4 c6 d4 d5 e5 Bf5 Nc3 e6", bonusesCp: { g4: 300 } },
  ],
  isThemeMove: themeMoves(["c6", "d5", "Bf5", "e6", "Bg6", "Be4", "Bh7", "h5", "h6", "c5", "Nd7", "Ne7", "Ng6", "Nf5", "Nc6", "Be7", "Qb6", "Qa5+", "Nf6", "dxe4"], [pokesChain, bishopEscapes]),
  detectHabitTrap: traps(e6LocksBishop, queenTakesBack),
  evaluateStructure: shieldStructure({ bishopFirst: true, pyramid: true }),
  praise: praiseFrom(P.bishopFirst, P.closeDoor, P.bishopEscape, P.pokeChain, P.centerPawn, P.takeBackHelper, P.blockCheck),
  bossMoves: 12,
  reviewDrills: [
    "e4 c6 d4 d5 e5",
    "e4 c6 d4 d5 e5 Bf5 Nf3",
    "e4 c6 d4 d5 e5 Bf5 Nc3 e6 g4",
    "e4 c6 d4 d5 e5 Bf5 g4",
    "e4 c6 d4 d5 e5 Bf5 Bd3",
    "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2",
  ],
  guidedHintShapes: shieldHints,
  bossPersonas: ["club-starter", "tournament-challenger"],
  engineCheckedLines: [
    "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 Nd7 O-O Ne7 Nbd2 Ng6 Nb3 Be7 Re1 O-O",
    "e4 c6 d4 d5 e5 Bf5 Nc3 e6 g4 Bg6 Nge2 c5",
    "e4 c6 d4 d5 e5 Bf5 g4 Be4 f3 Bg6 h4 h5",
    "e4 c6 d4 d5 e5 Bf5 h4 h5 c4 e6",
    "e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nf3 c5",
    "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5",
    "e4 c6 d4 d5 e5 Bf5 c3 e6 Nf3 c5",
  ],
  extraLines: [LINES.e6LocksBishop, LINES.queenTakesBack, LINES.bishopFirst, LINES.closeDoor, LINES.doorAfterBishop, LINES.bishopEscape, LINES.pokeChain, LINES.centerPawn, LINES.takeBackHelper, LINES.blockCheck],
};

// --- 2.3 Exchange: wake up the army ----------------------------------------------

const EXCHANGE = {
  exd5: v("exchange.bp.exd5", "They swap pawns in the middle. Take back!"),
  nc6: v("exchange.bp.nc6", "Knight out, toward the middle."),
  bd6: v("exchange.bp.bd6", "Bishop out. If they swap, take back!"),
  qxd6: v("exchange.bp.qxd6", "They took, so take back with your queen!"),
  outro: v("exchange.outro", "Take back, knights out, bishop out first, then castle!"),
  guided: v("exchange.guided", "Your turn! If they take, take back. Then bring pieces out."),
  recall: v("exchange.recall", "No hints now. Take back, then wake up your army!"),
};

const exchangeActivate: OpeningNode = {
  id: "caro-kann.exchange-activate",
  order: 3,
  title: "Take Back and Wake Up",
  shortLabel: "Swap",
  kind: "concept",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "e4",
  blueprintSteps: [
    step("e4"),
    step("c6", arrow("c7", "c6")),
    step("d4"),
    step("d5", arrow("d7", "d5")),
    step("exd5", arrow("e4", "d5", "crimson"), EXCHANGE.exd5),
    step("cxd5", arrow("c6", "d5", "gold"), LINES.takeBackHelper),
    step("Bd3"),
    step("Nc6", arrow("b8", "c6"), EXCHANGE.nc6),
    step("c3"),
    step("Nf6", [...arrow("g8", "f6"), { orig: "d5", brush: "gold" }], SHARED.knightGuards),
    step("Bf4"),
    step("Bg4", arrow("c8", "g4", "gold"), LINES.bishopFirst),
    step("Nf3"),
    step("e6", arrow("e7", "e6"), LINES.doorAfterBishop),
    step("Nbd2"),
    step("Bd6", arrow("f8", "d6"), EXCHANGE.bd6),
    step("Bxd6", arrow("f4", "d6", "crimson")),
    step("Qxd6", arrow("d8", "d6", "gold"), EXCHANGE.qxd6),
    step("O-O"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: EXCHANGE.outro,
  guidedPrompt: EXCHANGE.guided,
  recallPrompt: EXCHANGE.recall,
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [
    { at: "e4 c6", bonusesCp: { d4: 200 } },
    { at: "e4 c6 d4 d5", bonusesCp: { exd5: 300 } },
    { at: "e4 c6 d4 d5 exd5 cxd5", bonusesCp: { Bd3: 250, Nf3: 60, "Bb5+": 60, Nc3: -40 } },
    { at: "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6", bonusesCp: { c3: 100 } },
    { at: "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6", bonusesCp: { Bf4: 120 } },
    { at: "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4", bonusesCp: { Qb3: 200 } },
  ],
  isThemeMove: themeMoves(["c6", "d5", "Nc6", "Nf6", "Bg4", "Bf5", "e6", "Bd6", "Be7", "Bd7", "Qd7", "Qc8", "Na5", "Bh5", "a6", "Rc8", "Nd7", "Nbd7"], [blocksCheckWithPiece, guardsPawn, kicksQueen]),
  detectHabitTrap: traps(queenTakesBack, e6LocksBishop),
  evaluateStructure: shieldStructure({ bishopFirst: true }),
  praise: praiseFrom(P.takeBackHelper, P.bishopFirst, P.closeDoor, P.blockCheck, P.guardPawn, P.kickQueen, P.centerPawn),
  bossMoves: 12,
  reviewDrills: [
    "e4 c6 d4 d5 exd5",
    "e4 c6 d4 d5 exd5 cxd5 Bd3",
    "e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Bd3",
    "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4",
    "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3",
    "e4 c6 d4 d5 exd5 cxd5 Bb5+",
    "e4 c6 d4 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+",
  ],
  guidedHintShapes: shieldHints,
  bossPersonas: ["club-starter", "pawn-grabber"],
  engineCheckedLines: [
    "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Nf3 e6 Nbd2 Bd6 Bxd6 Qxd6 O-O O-O",
    "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7",
    "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Na5",
    "e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Bd3 Bg4 c3 e6",
    "e4 c6 d4 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+ Nxd7",
    "e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 Nc6 Nf3 Bg4",
    "e4 c6 d4 d5 exd5 cxd5 Nc3 Nf6 Nf3 Nc6 Bb5 Bg4",
    "e4 c6 d4 d5 exd5 cxd5 Nc3 Nc6 Nf3 Bg4",
  ],
  extraLines: [LINES.queenTakesBack, LINES.e6LocksBishop, LINES.takeBackHelper, LINES.bishopFirst, LINES.closeDoor, LINES.doorAfterBishop, LINES.blockCheck, LINES.guardPawn, LINES.kickQueen, LINES.centerPawn],
};

// --- 2.4 Kick the Queen ------------------------------------------------------------

const QUEEN = {
  bc4: v("queen.bp.bc4", "Their bishop aims at the pawn next to your king."),
  d5: v("queen.bp.d5", "Center pawn up! It pokes their bishop and grabs the middle."),
  qf3: v("queen.bp.qf3", "Here comes their queen, early. Time to kick her!"),
  bd6: v("queen.bp.bd6", "Kick her again! Every kick brings out a new piece."),
  outro: v("queen.outro", "Early queen? Guard the pawn by your king, then kick her with new pieces!"),
  guided: v("queen.guided", "Your turn! Watch their queen, and kick her with your pieces."),
  recall: v("queen.recall", "No hints now. Guard the pawn by your king, and kick that queen!"),
};

const kickTheQueen: OpeningNode = {
  id: "caro-kann.kick-the-queen",
  order: 4,
  title: "Kick the Queen",
  shortLabel: "Kick",
  kind: "tactics",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "e4",
  blueprintSteps: [
    step("e4"),
    step("c6", arrow("c7", "c6")),
    step("Bc4", arrow("c4", "f7", "crimson"), QUEEN.bc4),
    step("d5", arrow("d7", "d5", "gold"), QUEEN.d5),
    step("exd5"),
    step("cxd5", arrow("c6", "d5", "gold"), LINES.takeBackHelper),
    step("Bb3"),
    step("Nf6", [...arrow("g8", "f6"), { orig: "d5", brush: "gold" }], SHARED.knightGuards),
    step("Qf3", [{ orig: "f3", brush: "crimson" }], QUEEN.qf3),
    step("Bg4", [...arrow("c8", "g4", "gold"), ...arrow("g4", "f3", "crimson")], LINES.kickQueen),
    step("Qg3"),
    step("Nc6", arrow("b8", "c6")),
    step("Nc3"),
    step("e6", arrow("e7", "e6"), LINES.doorAfterBishop),
    step("d3"),
    step("Bd6", [...arrow("f8", "d6", "gold"), ...arrow("d6", "g3", "crimson")], QUEEN.bd6),
    step("Qh4"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: QUEEN.outro,
  guidedPrompt: QUEEN.guided,
  recallPrompt: QUEEN.recall,
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [
    { at: "e4 c6", bonusesCp: { Bc4: 200, Qh5: 250, Qf3: 250 } },
    { at: "e4 c6 Bc4 d5", bonusesCp: { Bb3: 250 } },
    { at: "e4 c6 Bc4 d5 Bb3 dxe4", bonusesCp: { Qh5: 450 } },
    { at: "e4 c6 Bc4 d5 exd5 cxd5", bonusesCp: { Bb3: 120 } },
    { at: "e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6", bonusesCp: { Qf3: 450 } },
    { at: "e4 c6 Qh5 Nf6", bonusesCp: { Qe5: 150 } },
    { at: "e4 c6 Qf3 d5", bonusesCp: { exd5: 120 } },
  ],
  isThemeMove: themeMoves(["c6", "d5", "Nf6", "Nc6", "Bg4", "Bf5", "e6", "g6", "d6", "e5", "c5", "Bd6", "Be7", "Bd7", "Nd7", "Nbd7", "Bg7"], [kicksQueen, guardsKingPawn, blocksCheckWithPiece]),
  detectHabitTrap: queenTakesBack,
  evaluateStructure: shieldStructure({ kingPawn: true }),
  praise: praiseFrom(P.guardKingPawn, P.kickQueen, P.takeBackHelper, P.blockCheck, P.helperPawn, P.centerPawn, P.bishopFirst),
  bossMoves: 12,
  reviewDrills: [
    "e4 c6 Bc4",
    "e4 c6 Bc4 d5 Bb3 dxe4 Qh5",
    "e4 c6 Qh5",
    "e4 c6 Qh5 Nf6 Qe5",
    "e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 Qf3",
    "e4 c6 Bc4 d5 exd5 cxd5 Qf3",
    "e4 c6 Qh5 Nf6 Qe5 d6 Qg3",
    "e4 c6 Qf3 d5 exd5",
  ],
  // The pawn by the king first (…Nf6?? there walks into Qxf7+), then a kick, then the plan.
  guidedHintShapes: hintsFrom(kingPawnHint, kickHint, shieldHints),
  bossPersonas: ["queen-rusher", "scholastic"],
  engineCheckedLines: [
    "e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 Qf3 Bg4 Qg3 Nc6 Nc3 e6 d3 Bd6 Qh4 O-O",
    "e4 c6 Bc4 d5 Bb3 dxe4 Qh5 e6 Nc3 Nf6",
    "e4 c6 Bc4 d5 Bb3 dxe4 Qh5 g6 Qe5 Nf6 Nc3 Nbd7",
    "e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+ Nxd7",
    "e4 c6 Bc4 d5 exd5 cxd5 Qf3 dxc4",
    "e4 c6 Qh5 Nf6 Qe5 d6 Qg3 Nxe4",
    "e4 c6 Qh5 Nf6 Qe2 e5",
    "e4 c6 Qh5 d5 exd5 Nf6 Qf3 cxd5",
    "e4 c6 Qf3 d5 exd5 cxd5",
    "e4 c6 Qf3 d5 e5 c5",
  ],
  extraLines: [LINES.queenTakesBack, LINES.guardKingPawn, LINES.kickQueen, LINES.takeBackHelper, LINES.blockCheck, LINES.helperPawn, LINES.centerPawn, LINES.bishopFirst],
};

// --- 2.5 Same Shield vs 1.d4 -------------------------------------------------------

const D4 = {
  d4: v("d4.bp.d4", "A different start! The same shield works here too."),
  d5: v("d4.bp.d5", "Center pawn up two, right in front of theirs."),
  c6: v("d4.bp.c6", "Helper pawn in. Your pawn pyramid is built!"),
  outro: v("d4.outro", "Same shield: center pawn, bishop out first, pyramid, then castle!"),
  guided: v("d4.guided", "Your turn! Center pawn first, then bishop out before the door closes."),
  recall: v("d4.recall", "No hints now. Build the same shield!"),
};

const sameShieldVsD4: OpeningNode = {
  id: "caro-kann.same-shield-vs-d4",
  order: 5,
  title: "Same Shield, New Start",
  shortLabel: "Vs d-pawn",
  kind: "concept",
  startingFen: START_FEN,
  // The world's tree only knows 1.e4; the Slav tree covers White's real sub-1200 replies after 1.d4 d5.
  explorer: "slav-defence",
  leadInOpponentMoveSan: "d4",
  blueprintSteps: [
    step("d4", arrow("d2", "d4", "crimson"), D4.d4),
    step("d5", arrow("d7", "d5"), D4.d5),
    step("Bf4"),
    step("Bf5", arrow("c8", "f5", "gold"), LINES.bishopFirst),
    step("e3"),
    step("e6", arrow("e7", "e6"), LINES.doorAfterBishop),
    step("Nf3"),
    step("Nf6", [...arrow("g8", "f6"), { orig: "d5", brush: "gold" }], SHARED.knightGuards),
    step("Bd3"),
    step("Bxd3", arrow("f5", "d3", "gold"), SHARED.fairTrade),
    step("Qxd3"),
    step("c6", [...arrow("c7", "c6"), { orig: "d5", brush: "gold" }, { orig: "e6", brush: "gold" }], D4.c6),
    step("O-O"),
    step("Be7", arrow("f8", "e7"), SHARED.lastBishop),
    step("Nbd2"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: D4.outro,
  guidedPrompt: D4.guided,
  recallPrompt: D4.recall,
  stageMoves: { guided: 3, recall: 4 },
  opponentBranchBiases: [
    { at: "d4 d5", bonusesCp: { Bf4: 120, Nf3: 60, e3: 60, Nc3: 40, c4: -80 } },
    { at: "d4 d5 Bf4 Bf5", bonusesCp: { e3: 60 } },
    { at: "d4 d5 Bf4 Bf5 e3 e6", bonusesCp: { Nf3: 60 } },
    { at: "d4 d5 Bf4 Bf5 e3 e6 Nf3 Nf6", bonusesCp: { Bd3: 100 } },
  ],
  isThemeMove: themeMoves(["d5", "Bf5", "e6", "Nf6", "c6", "Nbd7", "Nd7", "Be7", "Bd6", "Bxd3", "Bg6", "Qc8", "Qb6", "Qc7", "Nc6", "h6", "dxc4", "dxe4"], [guardsPawn, bishopEscapes, kicksQueen]),
  detectHabitTrap: traps(e6LocksBishop, queenTakesBack),
  evaluateStructure: shieldStructure({ bishopFirst: true, pyramid: true }),
  praise: praiseFrom(P.bishopFirst, P.closeDoor, P.bishopEscape, P.guardPawn, P.takeBackHelper, P.kickQueen, P.blockCheck),
  bossMoves: 12,
  reviewDrills: [
    "d4",
    "d4 d5 Bf4",
    "d4 d5 Bf4 Bf5 e3",
    "d4 d5 Nf3 Bf5 e3",
    "d4 d5 Bf4 Bf5 e3 e6 Nf3 Nf6 Bd3",
    "d4 d5 Bf4 Bf5 e3 e6 c4 c6 Nc3 Nf6 Qb3",
    "d4 d5 c4",
  ],
  guidedHintShapes: shieldHints,
  bossPersonas: ["club-starter", "scholastic"],
  engineCheckedLines: [
    "d4 d5 Bf4 Bf5 e3 e6 Nf3 Nf6 Bd3 Bxd3 Qxd3 c6 O-O Be7 Nbd2 O-O",
    "d4 d5 Bf4 Bf5 e3 e6 Nf3 Nf6 Bd3 Bg6",
    "d4 d5 Nf3 Bf5 e3 e6 Bd3 Bxd3 Qxd3 c6 O-O Nf6 c4 Be7",
    "d4 d5 e3 Bf5 Bd3 Bxd3 Qxd3 c6 Nf3 e6 O-O Nf6",
    "d4 d5 Nc3 Bf5 Nf3 e6 Bf4 Nf6 e3 c6",
    "d4 d5 Nc3 Nf6 Bf4 Bf5 e3 e6 Nf3 c6",
    "d4 d5 Bf4 Bf5 e3 e6 c4 c6 Nc3 Nf6 Qb3 Qc8",
    "d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6",
    "d4 d5 c4 c6 Nc3 Nf6 e3 Bf5 Nf3 e6",
    "d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 Nc6",
    "d4 d5 Nc3 Bf5 f3 Nf6 e4 dxe4",
    "d4 d5 e4 dxe4 Nc3 Nf6",
  ],
  extraLines: [LINES.e6LocksBishop, LINES.queenTakesBack, LINES.bishopFirst, LINES.closeDoor, LINES.doorAfterBishop, LINES.bishopEscape, LINES.guardPawn, LINES.takeBackHelper, LINES.kickQueen, LINES.blockCheck],
};

// --- 2.6 Boss Arena -----------------------------------------------------------------

const ARENA = {
  dxe4: v("arena.bp.dxe4", "Swap center pawns. Their knight will take back."),
  bf5: v("arena.bp.bf5", "Bishop out first, and it pokes their knight!"),
  outro: v("arena.outro", "Use everything: center, bishop first, pieces out, castle!"),
  guided: v("arena.guided", "Your turn! Build your whole shield, step by step."),
  recall: v("arena.recall", "No hints now. Show the boss your shield!"),
};

const caroBossArena: OpeningNode = {
  id: "caro-kann.caro-boss-arena",
  order: 6,
  title: "Shield Boss Arena",
  shortLabel: "Boss",
  kind: "boss",
  startingFen: START_FEN,
  leadInOpponentMoveSan: "e4",
  blueprintSteps: [
    step("e4"),
    step("c6", arrow("c7", "c6")),
    step("d4"),
    step("d5", arrow("d7", "d5")),
    step("Nc3"),
    step("dxe4", arrow("d5", "e4", "gold"), ARENA.dxe4),
    step("Nxe4"),
    step("Bf5", [...arrow("c8", "f5", "gold"), ...arrow("f5", "e4", "crimson")], ARENA.bf5),
    step("Ng3", arrow("g3", "f5", "crimson")),
    step("Bg6", arrow("f5", "g6", "gold"), LINES.bishopEscape),
    step("Nf3"),
    step("Nd7", arrow("b8", "d7")),
    step("Bd3"),
    step("Bxd3", arrow("g6", "d3", "gold"), SHARED.fairTrade),
    step("Qxd3"),
    step("e6", arrow("e7", "e6"), LINES.doorAfterBishop),
    step("O-O"),
    step("Ngf6", arrow("g8", "f6")),
    step("c4"),
    step("Be7", arrow("f8", "e7"), SHARED.lastBishop),
    step("Re1"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: ARENA.outro,
  guidedPrompt: ARENA.guided,
  recallPrompt: ARENA.recall,
  stageMoves: { guided: 4, recall: 5 },
  opponentBranchBiases: [
    { at: "e4 c6", bonusesCp: { d4: 100 } },
    { at: "e4 c6 d4 d5", bonusesCp: { Nc3: 220, Nd2: 60 } },
    { at: "e4 c6 d4 d5 Nc3 dxe4", bonusesCp: { Nxe4: 300 } },
    { at: "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5", bonusesCp: { Ng3: 200 } },
  ],
  isThemeMove: themeMoves(
    ["c6", "d5", "dxe4", "Bf5", "Bg6", "Bh7", "Be4", "Bg4", "h6", "h5", "Nd7", "Nbd7", "Ngf6", "Nf6", "Nc6", "Ne7", "e6", "c5", "Bxd3", "Be7", "Bd6", "Qc7", "Qd7", "Qc8", "g6", "d6", "e5"],
    [kicksQueen, guardsKingPawn, blocksCheckWithPiece, guardsPawn, pokesChain, bishopEscapes],
  ),
  detectHabitTrap: traps(e6LocksBishop, queenTakesBack),
  evaluateStructure: shieldStructure({ bishopFirst: true }),
  praise: praiseFrom(P.bishopFirst, P.bishopEscape, P.littleHouse, P.closeDoor, P.takeBackHelper, P.guardKingPawn, P.kickQueen, P.pokeChain, P.blockCheck, P.guardPawn, P.helperPawn, P.centerPawn),
  bossMoves: 14,
  reviewDrills: [
    "e4 c6 d4 d5 Nc3",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Bd3",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+",
  ],
  guidedHintShapes: hintsFrom(kingPawnHint, shieldHints),
  bossPersonas: ["club-starter", "queen-rusher", "pawn-grabber", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 Nd7 Bd3 Bxd3 Qxd3 e6 O-O Ngf6 c4 Be7 Re1 O-O",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Bd3 Qxd4",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Qf3 e6",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ exf6",
    "e4 c6 d4 d5 Nd2 dxe4 Nxe4 Bf5 Ng3 Bg6",
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 Nd7 Bc4 e6 O-O Ngf6",
    "e4 c6 d4 d5 f3 e6",
    "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5",
    "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7",
    "e4 c6 Bc4 d5 Bb3 dxe4 Qh5 e6 Nc3 Nf6",
    "e4 c6 Qh5 Nf6 Qe5 d6 Qg3 Nxe4",
  ],
  extraLines: [
    LINES.e6LocksBishop,
    LINES.queenTakesBack,
    LINES.bishopFirst,
    LINES.bishopEscape,
    LINES.closeDoor,
    LINES.doorAfterBishop,
    LINES.takeBackHelper,
    LINES.guardKingPawn,
    LINES.kickQueen,
    LINES.pokeChain,
    LINES.blockCheck,
    LINES.guardPawn,
    LINES.helperPawn,
    LINES.centerPawn,
    LINES.littleHouse,
  ],
};

const plugin: OpeningPlugin = {
  id: "caro-kann",
  order: 2,
  title: "Caro-Kann Shield",
  subtitle: "Black",
  repertoireSlot: "black-vs-e4",
  playerColor: "b",
  accentTheme: "amber",
  badgeAssetId: assets.badge.id,
  fallbackIcon: "shield",
  introVoice: v("intro", "Welcome to the Caro-Kann Shield! Build a pawn wall they can't crack."),
  explorer: "caro-kann",
  // The dream setup: helper pawn, center pawn, bishop outside the pyramid, knights out, castled.
  recipe: "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 Nd7 O-O Ne7 Nbd2 Ng6 Nb3 Be7 Re1 O-O",
  assets,
  nodes: [helperPawn, advanceEscape, exchangeActivate, kickTheQueen, sameShieldVsD4, caroBossArena],
};

export default plugin;
