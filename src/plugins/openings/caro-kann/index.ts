// The Caro-Kann Defense (Black; its badge art is "the Caro-Kann Shield"). SPEC §7.2. Every blueprint, branch and review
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
//   - Any other start (2.7; depth 14 / 18, cp lost against the best move):
//     · …d5 is sound against every first move but 1.c4 (41 / 59; …e5 is best). Against
//       1.c4, …c6 costs 34 / 35 too, so the door closes first: 1…e6 (19 / 10), then …d5
//       (0–6), then …Nf6 (0–9). With c4 + Nc3 (or b3) against our d5 pawn everything but
//       …d4 or …dxc4 costs 25–100, so the bot steers away from those.
//     · Move 2: the king's knight first (…Nf6 0–25 almost everywhere), because an early
//       …Bf5 costs 20–75 against slow flank starts (g3 + Nc3 72, h3 + g3 55, d3 + Bf4 38,
//       Ne2 62). The bishop may go first against a knight on f3 with the e-pawn home:
//       …Bf5 0–16 against Nc3, b3, d4, a3, h3; …Bg4 against Nf3 + g3 or d3 (16–29; …Bf5
//       runs into their e4 push later). Against e3 + Nf3 both bishops cost 20–36, …Nf6 0–4.
//     · 1.g3 d5 2.Bg2: every shield move costs 35–45 (…e5 is best), so the bot plays 2.Nf3.
//       Same for a later Bg2 with Nc3: …Bf5 costs 60–75. Against Nf3 + d4, …Bg4 costs 48–53.
//     · The bishop on g4 chased: h3 → …Bxf3 (0–15; …Bh5 costs 43 before …e6);
//       Ne5 → …Bf5 (0; …Bd7 costs 49). With c3 played, …e6 drops the g4 bishop to
//       Qa4+ (≈ −560), so the hint never leaves a piece open to a checking fork.
//     · Once the door is closed, the helper pawn before the knights (blueprint: 6–8 cp).
//     · Qb3 hitting b7: …Qb6 costs 0–25 in every case tried; …Qc7 0–54, …Qc8 12–72.
//     · c4 hitting d5 with the bishop out: …c6 (0–15), but with a White pawn on d4
//       too …c6 costs 44–84 and …e6 is best.
//     · c4 at move 2 against our d5 pawn (after b3, f4, g3, h3, a3, Nf3): only …d4 or
//       …dxc4 hold (every shield move costs 30–85), so the bot is steered off it.
//     · KIA push e4 against our d5 pawn: …dxe4 costs 17 / 37; keep developing (…O-O 14 / 9).

import { Chess, type Square } from "chess.js";
import type { BlueprintStep, DrawableShape, OpeningNode, OpeningPlugin, VoiceLine } from "../../types.ts";
import { START_FEN, after } from "../../../chess/position.ts";
import { piecesInDanger } from "../../../engine/threats.ts";
import { assets } from "./assets.ts";
import {
  anythingHints,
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
  type PraiseRule,
} from "./predicates.ts";
import { PLAN_LINES, POKE_STEPS, ROAD_STEPS, isPlanMove, planHints, planLines, planPraise, planStructure } from "./plans.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `caro-kann.${voiceId}`, voiceText });

/** Lines shared by several blueprints. */
const SHARED = {
  castle: v("castle", "Castle! Your king hides safely behind its pawns."),
  knightGuards: v("knight-guards", "Knight out! It guards your center pawn."),
  lastBishop: v("last-bishop", "The last bishop steps out. Now the king can castle."),
  fairTrade: v("fair-trade", "Bishops swap. That's a fair trade, three for three!"),
};

/** Blueprint step helpers: `k` = a player move with a voice line, `o` = an opponent move. */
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
  bookName: "Caro-Kann: 1.e4 c6 2.d4 d5",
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
  ne7: v("advance.bp.nh6", "Their pawn blocks this knight's square, so it hops to the side."),
  outro: v("advance.outro", "Bishop out first, then build the pyramid. If chased, hop back!"),
  guided: v("advance.guided", "Your turn! When their pawn pushes past, get your bishop out."),
  recall: v("advance.recall", "No hints now. Bishop out, then close the door!"),
};

const advanceEscape: OpeningNode = {
  id: "caro-kann.advance-escape",
  order: 2,
  title: "The Great Escape",
  bookName: "Advance Variation: 3.e5 Bf5",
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
    step("Be7", arrow("f8", "e7"), SHARED.lastBishop),
    step("c3"),
    step("Nh6", arrow("g8", "h6"), ADVANCE.ne7),
    step("Nbd2"),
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
  isThemeMove: themeMoves(["c6", "d5", "Bf5", "e6", "Bg6", "Be4", "Bh7", "h5", "h6", "c5", "Nd7", "Ne7", "Ng6", "Nh6", "Nf5", "Nc6", "Be7", "Qb6", "Qa5+", "Nf6", "dxe4"], [pokesChain, bishopEscapes]),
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
    "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 Nd7 O-O Be7 c3 Nh6 Nbd2 O-O",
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
  bookName: "Exchange Variation: 3.exd5 cxd5",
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
  bookName: "2.Bc4 and early queen attacks",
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
  bookName: "A Slav-style setup against 1.d4",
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
  bookName: "Classical Variation: 3.Nc3 dxe4 4.Nxe4 Bf5",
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

// --- 2.7 Shield vs Anything --------------------------------------------------------
// After the boss, like London 1.6: White opens with neither e4 nor d4. Real sub-1000
// first moves: e3 3%, Nf3 3%, c4 2%, g3 1%, Nc3 1%, d3 1%, b3 1%, f4 under 1%. No
// lead-in: the bot picks White's first move (Réti explorer data, steered off e4/d4).

const ANY = {
  first: v("anything.bp.first", "A brand new start! Don't worry, the same shield works here too."),
  d5: v("anything.bp.d5", "Center pawn first. It grabs the middle of the board!"),
  bg4: v("anything.bp.bg4", "Bishop out first! It stares right at their knight."),
  outro: v("anything.outro", "Any start, same shield: center pawn, bishop out, pyramid, then castle!"),
  guided: v("anything.guided", "Your turn! Whatever they start with, build the same shield."),
  recall: v("anything.recall", "No hints now. Show them your shield against any start!"),
  swapKnight: v("anything.praise.swap-knight", "Chased? Swap your bishop for their knight. That's a fair trade!"),
  doorFirst: v("anything.praise.door-first", "Their side pawn came out, so close the door first!"),
};

/** Local praise for 2.7: the chased bishop swaps itself for the f3 knight. */
const swapForKnight: PraiseRule = (before, _a, san) =>
  san.replace(/[+#]$/, "") === "Bxf3" && before.get("g4")?.type === "b" && piecesInDanger(before.fen(), "b").some((d) => d.square === "g4") ? ANY.swapKnight : null;
/** …e6 against an early c4 pawn, with the bishop still at home (it must guard the b-pawn). */
const doorFirst: PraiseRule = (before, _a, san) =>
  san === "e6" && before.get("c4")?.type === "p" && before.get("c4")?.color === "w" && before.get("d7")?.type === "p" && before.get("c8")?.type === "b" ? ANY.doorFirst : null;
/** The helper pawn finishes the pyramid (the door is already closed). */
const pyramidDone: PraiseRule = (before, _a, san) =>
  san === "c6" && before.get("c7")?.type === "p" && before.get("d5")?.type === "p" && before.get("d5")?.color === "b" && before.get("e6")?.type === "p" && before.get("e6")?.color === "b" ? D4.c6 : null;

const shieldVsAnything: OpeningNode = {
  id: "caro-kann.shield-vs-anything",
  order: 7,
  title: "Shield vs Anything",
  bookName: "Against the Réti, the English and flank openings",
  shortLabel: "Any start",
  kind: "concept",
  startingFen: START_FEN,
  explorer: "reti",
  blueprintSteps: [
    step("Nf3", arrow("g1", "f3", "crimson"), ANY.first),
    step("d5", arrow("d7", "d5"), ANY.d5),
    step("g3"),
    step("Bg4", [...arrow("c8", "g4", "gold"), ...arrow("g4", "f3", "crimson")], ANY.bg4),
    step("Bg2"),
    step("e6", arrow("e7", "e6"), LINES.doorAfterBishop),
    step("O-O"),
    step("c6", [...arrow("c7", "c6"), { orig: "d5", brush: "gold" }, { orig: "e6", brush: "gold" }], D4.c6),
    step("d3"),
    step("Nf6", [...arrow("g8", "f6"), { orig: "d5", brush: "gold" }], SHARED.knightGuards),
    step("Nbd2"),
    step("Nbd7", arrow("b8", "d7")),
    step("Re1"),
    step("Bd6", arrow("f8", "d6"), SHARED.lastBishop),
    step("e4"),
    step("O-O", arrow("e8", "g8", "gold"), SHARED.castle),
  ],
  blueprintOutro: ANY.outro,
  guidedPrompt: ANY.guided,
  recallPrompt: ANY.recall,
  stageMoves: { guided: 4, recall: 5 },
  // Never 1.e4 or 1.d4 (the other lessons); a spread over the real other starts, then
  // away from the few replies where the shield's moves cost more than 30 cp (notes above).
  opponentBranchBiases: [
    { at: "", bonusesCp: { e4: -3000, d4: -3000, Nf3: 130, e3: 60, c4: 80, g3: 70, b3: 60, Nc3: 50, f4: 60, d3: 0, a3: -150, h3: -150, g4: -200, c3: -400 } },
    { at: "Nf3 d5", bonusesCp: { g3: 150, b3: 60, d4: 30, Nc3: 40, c4: -400, e3: -150, e4: -200, d3: -100, c3: -300 } },
    { at: "Nf3 d5 g3 Bg4", bonusesCp: { Bg2: 150, c4: -200, c3: -300 } },
    { at: "Nf3 d5 g3 Bg4 Bg2 e6", bonusesCp: { "O-O": 100, c3: -300 } },
    { at: "Nf3 d5 g3 Bg4 Bg2 e6 O-O c6", bonusesCp: { d3: 100, c3: -200 } },
    { at: "e3 d5", bonusesCp: { d4: 150, Nf3: -150, b3: -150, Bd3: -200, c4: -150, c3: -300 } },
    { at: "c4 e6", bonusesCp: { Nf3: 100, d4: 60, e3: 60, g3: 60, Nc3: -300, b3: -300, e4: -300 } },
    { at: "c4 e6 Nf3 d5", bonusesCp: { cxd5: 120, d4: 80, e3: 60, g3: 40, Nc3: -400, b3: -400 } },
    { at: "c4 e6 g3 d5", bonusesCp: { Bg2: 100, Nc3: -300 } },
    { at: "c4 e6 e3 d5", bonusesCp: { Nf3: 100, b3: -300 } },
    { at: "g3 d5", bonusesCp: { Nf3: 200, Bg2: -300, Nc3: -300, f4: -300, c4: -400 } },
    { at: "h3 d5", bonusesCp: { Nf3: 100, b3: -300, f4: -300, c4: -400 } },
    { at: "a3 d5", bonusesCp: { Nf3: 100, c4: -400 } },
    { at: "b3 d5", bonusesCp: { Bb2: 150, c4: -400 } },
    { at: "Nc3 d5", bonusesCp: { Nf3: 120, e3: 60, d4: 40, e4: -400, g3: -300 } },
    { at: "f4 d5", bonusesCp: { e3: 100, Nf3: 60, g3: -300, c4: -400 } },
    { at: "d3 d5", bonusesCp: { Nf3: 100, e4: -300, c4: -400 } },
  ],
  isThemeMove: themeMoves(
    ["d5", "e6", "c6", "Bf5", "Bg4", "Bh5", "Bg6", "Nf6", "Nbd7", "Nd7", "Nc6", "Be7", "Bd6", "Qb6", "Qc7", "Qd7", "Qc8", "h6", "Qd8"],
    [kicksQueen, guardsPawn, bishopEscapes, blocksCheckWithPiece, guardsKingPawn],
  ),
  detectHabitTrap: traps(e6LocksBishop, queenTakesBack),
  // The three goals only: against an early c4 the bishop stays home and the door closes first.
  evaluateStructure: shieldStructure(),
  praise: praiseFrom(
    P.helperPawn,
    P.centerPawn,
    P.takeBackHelper,
    P.bishopFirst,
    doorFirst,
    P.closeDoor,
    pyramidDone,
    swapForKnight,
    P.bishopEscape,
    P.kickQueen,
    P.guardPawn,
    P.blockCheck,
    P.guardKingPawn,
  ),
  bossMoves: 12,
  reviewDrills: [
    "Nf3",
    "c4",
    "Nf3 d5 g3",
    "Nf3 d5 b3",
    "Nc3 d5 e3",
    "Nf3 d5 g3 Bg4 Bg2",
    "Nf3 d5 g3 Bg4 Bg2 e6 h3",
    "Nf3 d5 g3 Bg4 Bg2 e6 O-O",
  ],
  guidedHintShapes: anythingHints,
  bossPersonas: ["club-starter", "scholastic", "pawn-grabber"],
  engineCheckedLines: [
    "Nf3 d5 g3 Bg4 Bg2 e6 O-O c6 d3 Nf6 Nbd2 Nbd7 Re1 Bd6 e4 O-O",
    "Nf3 d5 g3 Bg4 Bg2 e6 h3 Bxf3 Bxf3 c6 O-O Nf6",
    "Nf3 d5 g3 Bg4 Bg2 e6 O-O c6 h3 Bxf3 Bxf3 Nf6",
    "Nf3 d5 g3 Bg4 Bg2 e6 c4 c6 O-O Nf6",
    "Nf3 d5 g3 Bg4 Bg2 e6 d3 c6 O-O Nf6",
    "Nf3 d5 g3 Bg4 Ne5 Bf5",
    "Nf3 d5 b3 Bf5 Bb2 e6 e3 c6",
    "Nf3 d5 Nc3 Bf5 e3 e6 d4 c6",
    "Nf3 d5 d4 Bf5 e3 e6 Bd3 Bxd3 Qxd3 c6 O-O Nf6",
    "g3 d5 Nf3 Bg4 Bg2 e6",
    "b3 d5 Bb2 Nf6 e3 Bf5 Nf3 e6",
    "e3 d5 d4 Nf6 Nf3 Bf5 c4 e6",
    "Nc3 d5 e3 Nf6 Nf3 Bf5",
    "c4 e6 Nf3 d5 d4 Nf6",
    "c4 e6 Nf3 d5 cxd5 exd5 d4 Nf6",
    "c4 e6 g3 d5 Bg2 Nf6",
    "c4 e6 e3 d5 Nf3 Nf6",
    "f4 d5 e3 Nf6 Nf3 Bf5",
    "f4 d5 Nf3 Bf5 e3 e6",
    "Nc3 d5 Nf3 Bf5 d4 e6",
  ],
  extraLines: [
    LINES.e6LocksBishop,
    LINES.queenTakesBack,
    LINES.helperPawn,
    LINES.centerPawn,
    LINES.takeBackHelper,
    LINES.bishopFirst,
    LINES.closeDoor,
    LINES.doorAfterBishop,
    LINES.bishopEscape,
    LINES.kickQueen,
    LINES.guardPawn,
    LINES.blockCheck,
    LINES.guardKingPawn,
    D4.c6,
    ANY.swapKnight,
    ANY.doorFirst,
  ],
};

// --- 2.8–2.9: what now? -------------------------------------------------------------
// Two lessons for after the shield is built (SPEC §12). Each starts from a position an
// earlier lesson reaches, with White to move, and teaches one plan (the steps are in
// plans.ts). The real-games data ends a move or two in, so the bot mostly plays from the
// engine. Its shallow search spreads over many moves, so the branch bonuses are large:
// they keep it on replies the plan was engine-checked against.

/** Blueprint steps from a move list; `say` maps a move's index to its line and arrows. */
function blueprint(moves: string, say: Record<number, [VoiceLine, DrawableShape[]?]>, from: string): BlueprintStep[] {
  const sans = moves.split(/\s+/);
  after(moves, from); // throws on a typo
  return sans.map((moveSan, i) => ({ moveSan, voice: say[i]?.[0], shapes: say[i]?.[1] ?? [] }));
}

/** A review drill: a position (moves from the node start, Black to move) and the plan move the hint shows. */
type Drill = [position: string, answer: string];
const drillLines = (drills: Drill[]) => drills.map(([pos, answer]) => `${pos} ${answer}`);

/** Bonuses for one position; entries for the same position are merged (the bot reads the first match). */
type Bias = NonNullable<OpeningNode["opponentBranchBiases"]>[number];
function steer(from: string, ...entries: [at: string, bonusesCp: Record<string, number>][]): Bias[] {
  const byPosition = new Map<string, Bias>();
  for (const [at, bonusesCp] of entries) {
    const key = after(at, from).split(" ").slice(0, 4).join(" ");
    const seen = byPosition.get(key);
    if (seen) Object.assign(seen.bonusesCp, bonusesCp);
    else byPosition.set(key, { at, bonusesCp: { ...bonusesCp } });
  }
  return [...byPosition.values()];
}

/** The tree a plan node's bot is steered through: bonuses for each of White's turns, and lines through every position. */
interface Fan {
  biases: [at: string, bonusesCp: Record<string, number>][];
  lines: string[];
}

/**
 * White's calm building moves in every order, between the moves of Black's plan.
 * `script` is the plan in order; a [white, black] pair is a forced reply (a trade). At
 * each of White's turns the `good` moves not yet played get `bonus`, so the bot stays on
 * positions the plan was checked in (a move's number is the first step of the script it
 * may be played at); `lines` passes through every one of those positions, for the engine
 * check. A position reached by two orders is walked once.
 */
function fan(from: string, prefix: string, script: (string | [string, string])[], good: Record<string, number>, bonus: number): Fan {
  const out: Fan = { biases: [], lines: [] };
  const seen = new Set<string>();
  const walk = (fen: string, line: string, i: number): boolean => {
    if (i >= script.length) {
      out.lines.push(line);
      return true;
    }
    const key = fen.split(" ").slice(0, 4).join(" ");
    if (seen.has(key)) return false;
    seen.add(key);
    const step = script[i];
    const pairs: [string, string][] =
      typeof step === "string"
        ? Object.entries(good)
            .filter(([, first]) => first <= i)
            .map(([w]) => [w, step])
        : [step];
    const next = pairs.flatMap(([w, b]) => {
      const g = new Chess(fen);
      try {
        g.move(w);
        g.move(b);
      } catch {
        return [];
      }
      return [{ w, fen: g.fen(), line: `${line} ${w} ${b}`.trim() }];
    });
    if (next.length) out.biases.push([line, Object.fromEntries(next.map((n) => [n.w, bonus]))]);
    let through = false;
    for (const n of next) through = walk(n.fen, n.line, i + 1) || through;
    // Every way on was walked before: this position's own line still has to be checked.
    if (!through) out.lines.push(line);
    return true;
  };
  walk(after(prefix, from), prefix, 0);
  return out;
}

// --- 2.8 Poke the Chain ---------------------------------------------------------------
// Starts after 1.e4 c6 2.d4 d5 3.e5 Bf5 4.Bd3 Bxd3 5.Qxd3 e6 (lesson 2.2 reaches it; the
// bishop trade is what sub-1000 players choose most against the bishop), White to move.
// In the real games White plays 6.Nf3 (66%), and 6…c5 is Black's most common move (40%)
// and the engine's first choice; White answers 7.c3 (30%), 7.dxc5 (17%) or castles (16%).
// Engine findings (depth 14–16):
//  • Swap on d4 at once (0–21). Knight out first and then the swap costs 21–31; that
//    order still counts as the plan, but the arrow shows the swap.
//  • After the swap, …Nc6, …Nge7 and …Nf5 were each within 27 of the best move against
//    every order of White's usual building moves (O-O, Nc3, Be3, a3, h3, Rd1), and …Be7
//    after them. Against slower moves (b3, g3, Bd2, Nbd2 before castling) the queen can
//    win the bottom pawn at once (…Qb6): beyond this lesson, so the bot is steered to
//    the building moves.
//  • …Qb6 as a plan step loses 40 against c3 + O-O, so it is not one.
//  • The knight on f5 chased by g4 swaps itself on h4 (0–26); the corner loses 60–110.
//  • 7.dxc5: the bishop takes back (0). 7.Qb5+: the queen blocks and offers a trade (best).

const POKE_START = after("e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6");
const POKE = {
  start: v("poke.bp.start", "Your shield is built. So what now?"),
  outro: v("poke.outro", "Poke the chain, swap pawns, then aim both knights at their pawn!"),
  guided: v("poke.guided", "Your turn! Start by poking their pawn chain."),
  recall: v("poke.recall", "No hints now. Poke the chain, then bring your knights!"),
};
const POKE_DRILLS: Drill[] = [
  ["Nf3", "c5"],
  ["Nf3 c5 c3", "cxd4"],
  ["Nf3 c5 c3 cxd4 cxd4", "Nc6"],
  ["Nf3 c5 c3 cxd4 cxd4 Nc6 O-O", "Nge7"],
  ["Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3", "Nf5"],
  ["Nf3 c5 dxc5", "Bxc5"],
  ["Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3 Nf5 g4", "Nh4"],
];
/** After the swap: White's building moves in every order, against the two knights and the last bishop. */
const POKE_FAN = fan(POKE_START, "Nf3 c5 c3 cxd4 cxd4 Nc6", ["Nge7", "Nf5", "Be7"], { "O-O": 0, Nc3: 0, Be3: 0, a3: 0 }, 800);

const pokeTheChain: OpeningNode = {
  id: "caro-kann.poke-the-chain",
  order: 8,
  title: "Poke the Chain",
  bookName: "Advance Variation: the …c5 break",
  shortLabel: "Poke",
  kind: "concept",
  startingFen: POKE_START,
  blueprintSteps: blueprint(
    "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3 Nf5 Be3 Be7 Rac1 O-O Rfd1 Rc8",
    {
      0: [
        POKE.start,
        [
          { orig: "c6", brush: "gold" },
          { orig: "d5", brush: "gold" },
          { orig: "e6", brush: "gold" },
        ],
      ],
      1: [
        LINES.pokeChain,
        [
          { orig: "c6", dest: "c5", brush: "gold" },
          { orig: "d4", brush: "crimson" },
        ],
      ],
      3: [PLAN_LINES.swapBottom, [{ orig: "c5", dest: "d4", brush: "gold" }]],
      5: [
        PLAN_LINES.knightPushes,
        [
          { orig: "b8", dest: "c6", brush: "emerald" },
          { orig: "c6", dest: "d4", brush: "crimson" },
        ],
      ],
      7: [
        PLAN_LINES.knightAround,
        [
          { orig: "g8", dest: "e7", brush: "emerald" },
          { orig: "e7", dest: "f5", brush: "ghost" },
        ],
      ],
      9: [
        PLAN_LINES.secondKnight,
        [
          { orig: "f5", dest: "d4", brush: "crimson" },
          { orig: "c6", dest: "d4", brush: "crimson" },
        ],
      ],
      11: [SHARED.lastBishop, [{ orig: "f8", dest: "e7", brush: "emerald" }]],
      13: [SHARED.castle, [{ orig: "e8", dest: "g8", brush: "gold" }]],
      15: [
        PLAN_LINES.rookRoad,
        [
          { orig: "a8", dest: "c8", brush: "gold" },
          { orig: "c8", dest: "c3", brush: "ghost" },
        ],
      ],
    },
    POKE_START,
  ),
  blueprintOutro: POKE.outro,
  guidedPrompt: POKE.guided,
  recallPrompt: POKE.recall,
  stageMoves: { guided: 6, recall: 6 },
  opponentBranchBiases: steer(
    POKE_START,
    ["", { Nf3: 900 }],
    ["Nf3 c5", { c3: 900 }],
    ["Nf3 c5 c3 cxd4", { cxd4: 1000 }],
    ...POKE_FAN.biases,
  ),
  isThemeMove: isPlanMove(POKE_STEPS),
  evaluateStructure: planStructure(POKE_START, "poke"),
  praise: planPraise(POKE_STEPS),
  bossMoves: 10,
  reviewDrills: POKE_DRILLS.map(([pos]) => pos),
  guidedHintShapes: planHints(POKE_STEPS),
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3 Nf5 Be3 Be7 Rac1 O-O Rfd1 Rc8",
    // White's building moves in every order, and two slower ones.
    ...POKE_FAN.lines,
    "Nf3 c5 c3 cxd4 cxd4 Nc6 h3 Nge7 O-O Nf5 Nc3 Be7",
    "Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Rd1 Nf5 Nc3 Be7",
    // They castle or take instead of holding the chain up.
    "Nf3 c5 O-O cxd4 Nxd4 Nc6",
    "Nf3 c5 dxc5 Bxc5 O-O Nc6",
    ...drillLines(POKE_DRILLS),
  ],
  extraLines: planLines(POKE_STEPS),
};

// --- 2.9 The Open Road ----------------------------------------------------------------
// Starts where lesson 2.3's blueprint ends (bishops traded on d6, both sides castled),
// White to move. The real-games data ends before it. Engine findings (depth 14–16):
//  • The pawn march on the queen's side (…Rab8, …b5, …b4) is the book plan, but …b5 loses
//    49–113 against Qe2 or a4, and …b4 loses 31–380 once their knight is on e5. Too sharp:
//    not taught.
//  • The bishop walk …Bh5, …Bg6 trades the bishop that aims at our king: 0–25 against
//    Re1, h3, a3 and Rc1 in every order (31–56 once their queen is on e2 or a knight on
//    b3, so the bot keeps those for after the trade). The walk comes before the rook
//    move: rook first, the walk costs up to 40.
//  • If they take on g6, the rook's pawn takes back toward the middle (best in every case).
//  • Then …Rac8, …Rc7, …Rfc8: 0–16 each against the same moves and Qe2.
//  • Their queen on c2 with our rooks on the road: a knight sacrifice on d4 wins a pawn
//    whenever their knight leaves f3. Beyond this lesson; the bot keeps its queen off c2.
//  • …Bf5 at once is as good where only their bishop hits f5, but loses a pawn to Qc2.
//  • Their knight on e5: taking it with a rook on e1 loses a piece to the pawn fork, and
//    wins a pawn without one. No step takes it; the engine grades it either way.
//  • Qb3 hitting the side pawn: …Rab8 (0–2); …b6 loses the thread (Ba6, Bb5).

const ROAD_START = after("e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Nf3 e6 Nbd2 Bd6 Bxd6 Qxd6 O-O O-O");
const ROAD = {
  start: v("road.bp.start", "Everyone is out, and both kings are safe. So what now?"),
  theirBest: v("road.bp.their-best", "Look! Their best bishop aims at your king."),
  outro: v("road.outro", "Swap their best bishop, then put your rooks on the open road!"),
  guided: v("road.guided", "Your turn! Walk your bishop around to swap their best bishop."),
  recall: v("road.recall", "No hints now. Swap their best bishop, then rooks to the road!"),
};
const ROAD_DRILLS: Drill[] = [
  ["Re1", "Bh5"],
  ["Re1 Bh5 h3", "Bg6"],
  ["Re1 Bh5 h3 Bg6 Bxg6", "hxg6"],
  ["Re1 Bh5 h3 Bg6 Bxg6 hxg6 Rc1", "Rac8"],
  ["Re1 Bh5 h3 Bg6 Bxg6 hxg6 Rc1 Rac8 a3", "Rc7"],
  ["Re1 Bh5 h3 Bg6 Bxg6 hxg6 Rc1 Rac8 a3 Rc7 Qe2", "Rfc8"],
  ["Re1 Bh5 Nf1 Bg6 Ng3", "Bxd3"],
  ["Qb3", "Rab8"],
];
/**
 * White's calm moves in every order, with the bishop trade in the middle. The queen move
 * only after the trade: before it, the bishop walk costs 31–35 against it.
 */
const ROAD_FAN = fan(ROAD_START, "", ["Bh5", "Bg6", ["Bxg6", "hxg6"], "Rac8", "Rc7", "Rfc8"], { Re1: 0, h3: 0, a3: 0, Rc1: 0, Qe2: 3, Rfe1: 3, Rac1: 3 }, 800);

const theOpenRoad: OpeningNode = {
  id: "caro-kann.the-open-road",
  order: 9,
  title: "The Open Road",
  bookName: "Exchange Variation: …Bh5–g6 and the c-file",
  shortLabel: "Road",
  kind: "concept",
  startingFen: ROAD_START,
  blueprintSteps: blueprint(
    "Re1 Bh5 h3 Bg6 Bxg6 hxg6 Rc1 Rac8 a3 Rc7 Qe2 Rfc8",
    {
      0: [ROAD.start],
      1: [
        ROAD.theirBest,
        [
          { orig: "d3", dest: "h7", brush: "crimson" },
          { orig: "g4", dest: "h5", brush: "emerald" },
        ],
      ],
      3: [
        PLAN_LINES.offerSwap,
        [
          { orig: "h5", dest: "g6", brush: "gold" },
          { orig: "d3", dest: "g6", brush: "crimson" },
        ],
      ],
      5: [PLAN_LINES.towardMiddle, [{ orig: "h7", dest: "g6", brush: "gold" }]],
      7: [
        PLAN_LINES.rookRoad,
        [
          { orig: "a8", dest: "c8", brush: "gold" },
          { orig: "c8", dest: "c3", brush: "ghost" },
        ],
      ],
      9: [PLAN_LINES.makeRoom, [{ orig: "c8", dest: "c7", brush: "emerald" }]],
      11: [
        PLAN_LINES.twoRooks,
        [
          { orig: "f8", dest: "c8", brush: "gold" },
          { orig: "c8", dest: "c3", brush: "ghost" },
        ],
      ],
    },
    ROAD_START,
  ),
  blueprintOutro: ROAD.outro,
  guidedPrompt: ROAD.guided,
  recallPrompt: ROAD.recall,
  stageMoves: { guided: 6, recall: 6 },
  opponentBranchBiases: steer(ROAD_START, ...ROAD_FAN.biases),
  isThemeMove: isPlanMove(ROAD_STEPS),
  evaluateStructure: planStructure(ROAD_START, "road"),
  praise: planPraise(ROAD_STEPS),
  bossMoves: 10,
  reviewDrills: ROAD_DRILLS.map(([pos]) => pos),
  guidedHintShapes: planHints(ROAD_STEPS),
  bossPersonas: ["club-starter", "scholastic", "tournament-challenger"],
  engineCheckedLines: [
    // White's calm moves in every order (the blueprint is one of them).
    ...ROAD_FAN.lines,
    // They keep their bishop, bring the queen out early, or jump in with the knight.
    "Re1 Bh5 Nf1 Bg6 Ng3 Bxd3 Qxd3 Rac8",
    "Qe2 Bh5 Rfe1 Bg6 Ne5 Bxd3 Qxd3 Rac8",
    "Qc2 Bh5 Rfe1 Bg6 Bxg6 hxg6",
    "h3 Bh5 Re1 Bg6 Bxg6 hxg6 Ne5 Rac8",
    "Qb3 Rab8 Rfe1 Bh5",
    ...drillLines(ROAD_DRILLS),
  ],
  extraLines: planLines(ROAD_STEPS),
};

const plugin: OpeningPlugin = {
  id: "caro-kann",
  order: 2,
  title: "Caro-Kann Defense",
  subtitle: "Black",
  repertoireSlot: "black-vs-e4",
  playerColor: "b",
  accentTheme: "amber",
  badgeAssetId: assets.badge.id,
  fallbackIcon: "shield",
  introVoice: v("intro", "Welcome to the Caro-Kann Defense! Build a pawn wall they can't crack."),
  explorer: "caro-kann",
  // The dream setup: helper pawn, center pawn, bishop outside the pyramid, knights out, castled.
  recipe: "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 Nd7 O-O Be7 c3 Nh6 Nbd2 O-O",
  assets,
  nodes: [helperPawn, advanceEscape, exchangeActivate, kickTheQueen, sameShieldVsD4, caroBossArena, shieldVsAnything, pokeTheChain, theOpenRoad],
};

export default plugin;
