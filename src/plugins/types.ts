// The opening plugin contract. An opening is one folder under
// src/plugins/openings/<id>/ (index.ts, predicates.ts, assets.ts); core code
// never names an opening. See docs/ADDING_AN_OPENING_PLUGIN.md and SPEC.md §4.

import type { Chess, Square } from "chess.js";

export type PlayerColor = "w" | "b";

export type Brush = "emerald" | "gold" | "crimson" | "sapphire";

export interface DrawableShape {
  orig: Square;
  dest?: Square;
  brush: Brush;
}

/** Something the coach says. Every line is ≤ 14 words and has a recorded clip (SPEC §8). */
export interface VoiceLine {
  /** Stable, namespaced id, e.g. "london-system.gate.bishop-out". */
  voiceId: string;
  voiceText: string;
}

export interface HabitTrapMatch extends VoiceLine {
  trapId: string;
  /** 'nudge': a sound move that breaks our plan (gentle, never in boss games). 'undo': the engine agrees it's a mistake. */
  severity: "nudge" | "undo";
  shapes: DrawableShape[];
}

export interface MilestoneCheckResult {
  achieved: boolean;
  /** 0..1 */
  progressRatio: number;
  celebrationShapes?: DrawableShape[];
}

export type Persona = "club-starter" | "queen-rusher" | "pawn-grabber" | "tournament-challenger";

/** Nudges the bot toward the branches a node is about, in the opening only. */
export interface BranchBias {
  /** Moves from the node's starting position that reach the biased position, e.g. "d4". */
  at: string;
  /** SAN → bonus in centipawns, added before the bot's softmax. */
  bonusesCp: Record<string, number>;
}

export interface BlueprintStep {
  moveSan: string;
  /** Said while the move is shown. Opponent moves often have none. */
  voice?: VoiceLine;
  shapes: DrawableShape[];
}

export interface OpeningNode {
  /** Namespaced, e.g. "london-system.escape-the-gate". */
  id: string;
  order: number;
  title: string;
  shortLabel: string;
  kind: "concept" | "tactics" | "boss";
  /** Usually the standard start. */
  startingFen: string;
  /** For Black nodes: White's first move, animated before the kid plays. */
  leadInOpponentMoveSan?: string;
  blueprintSteps: BlueprintStep[];
  /** Said after the blueprint finishes, e.g. the three goals. */
  blueprintOutro?: VoiceLine;
  guidedPrompt: VoiceLine;
  recallPrompt: VoiceLine;
  /** How many kid moves each practice stage lasts. */
  stageMoves: { guided: number; recall: number };
  opponentBranchBiases?: BranchBias[];
  /** Does a sound move advance THIS node's plan? Absent = every sound move counts. */
  isThemeMove?: (before: Chess, after: Chess, moveSan: string) => boolean;
  /** Plan-breaking habits the engine barely notices (e.g. e3 before Bf4). */
  detectHabitTrap?: (before: Chess, after: Chess, moveSan: string) => HabitTrapMatch | null;
  /** The Star 2 goal, checked at move 8 of a boss game. */
  evaluateStructure: (chess: Chess, moveHistorySan: string[]) => MilestoneCheckResult;
  /** Gentle hint arrows in the Guided stage. */
  guidedHintShapes?: (chess: Chess) => DrawableShape[];
  bossPersonas: Persona[];
  /** Move lists from the node start that `npm run validate` checks with Stockfish (kid moves must be sound). */
  engineCheckedLines: string[];
  /** Extra lines this node's predicates can say (habit traps, etc.), so the voice build records them. */
  extraLines?: VoiceLine[];
}

/** One generated image. `prompt` is art direction only (the shared style primer is added by the asset builder). */
export interface ArtSpec {
  id: string;
  prompt: string;
}

/** A plugin's art (src/plugins/openings/<id>/assets.ts). Pure data. */
export interface PluginAssets {
  badge: ArtSpec;
  emblems: ArtSpec[];
}

export interface OpeningPlugin {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  repertoireSlot: "white-main" | "black-vs-e4" | "black-vs-d4" | "bonus";
  playerColor: PlayerColor;
  accentTheme: "emerald" | "amber" | "sapphire" | "crimson";
  badgeAssetId: string;
  /** Shown until the badge art exists. One of FALLBACK_ICONS in components/ui/icons. */
  fallbackIcon: "castle" | "shield" | "swords" | "crown" | "star";
  introVoice: VoiceLine;
  /** Baked Lichess sub-1200 move frequencies, public/data/explorer/<id>.json. */
  explorer?: string;
  assets: PluginAssets;
  nodes: OpeningNode[];
}
