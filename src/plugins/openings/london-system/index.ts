// The London Fortress (White). SPEC §7.1. Milestone 1 ships node 1.1; nodes
// 1.2–1.5 arrive in Milestone 2.

import type { OpeningNode, OpeningPlugin, VoiceLine } from "../../types.ts";
import { START_FEN } from "../../../chess/position.ts";
import { assets } from "./assets.ts";
import { LINES, e3BeforeBishop, gateHints, gateStructure, isLondonMove } from "./predicates.ts";

const v = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `london-system.${voiceId}`, voiceText });

const escapeTheGate: OpeningNode = {
  id: "london-system.escape-the-gate",
  order: 1,
  title: "Escape the Gate",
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
  evaluateStructure: gateStructure(START_FEN),
  guidedHintShapes: gateHints,
  bossPersonas: ["club-starter", "queen-rusher"],
  engineCheckedLines: ["d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 O-O O-O", "d4 Nf6 Bf4 d5 e3 e6 Nf3", "d4 e6 Bf4 d5 e3 Nf6 Nf3"],
  extraLines: [LINES.e3TrapsBishop],
};

const plugin: OpeningPlugin = {
  id: "london-system",
  order: 1,
  title: "London Fortress",
  subtitle: "White",
  repertoireSlot: "white-main",
  playerColor: "w",
  accentTheme: "emerald",
  badgeAssetId: assets.badge.id,
  fallbackIcon: "castle",
  introVoice: v("intro", "Welcome to the London Fortress! Let's build an army that never cracks."),
  explorer: "london-system",
  assets,
  nodes: [escapeTheGate],
};

export default plugin;
