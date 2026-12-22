// The opening plugin contract. An opening is one folder under
// src/plugins/openings/<id>/ (index.ts, predicates.ts, assets.ts); core code
// never names an opening. See docs/ADDING_AN_OPENING_PLUGIN.md and SPEC.md §4.

import type { Chess, Square } from "chess.js";

export type PlayerColor = "w" | "b";

/** "ghost" is a faded crimson, for an old mistake shown next to the new answer. */
export type Brush = "emerald" | "gold" | "crimson" | "sapphire" | "ghost";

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

/**
 * Bot styles (engine/BotAdapter.ts). "scholastic" plays like a real K–1 tournament
 * opponent: early queen raids, Scholar's Mate tries, and pieces left hanging.
 */
export type Persona = "club-starter" | "queen-rusher" | "pawn-grabber" | "scholastic" | "tournament-challenger";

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
  /**
   * What chess books call this, e.g. "Advance Variation: 3.e5 Bf5". On-screen text
   * only (never spoken), shown beside the title at levels with notation.
   */
  bookName?: string;
  shortLabel: string;
  kind: "concept" | "tactics" | "boss";
  /** Usually the standard start. */
  startingFen: string;
  /** Explorer data for this node's bot, if not the plugin's (e.g. a 1.d4 node in a 1.e4 world). */
  explorer?: string;
  /** For Black nodes: White's first move, animated before the player plays. */
  leadInOpponentMoveSan?: string;
  blueprintSteps: BlueprintStep[];
  /** Said after the blueprint finishes, e.g. the three goals. */
  blueprintOutro?: VoiceLine;
  guidedPrompt: VoiceLine;
  recallPrompt: VoiceLine;
  /** How many player moves each practice stage lasts. */
  stageMoves: { guided: number; recall: number };
  opponentBranchBiases?: BranchBias[];
  /** Does a sound move advance THIS node's plan? Absent = every sound move counts. */
  isThemeMove?: (before: Chess, after: Chess, moveSan: string) => boolean;
  /** Plan-breaking habits the engine barely notices (e.g. e3 before Bf4). */
  detectHabitTrap?: (before: Chess, after: Chess, moveSan: string) => HabitTrapMatch | null;
  /** The Star 2 goal. Checked after every player move of a boss game; reaching it once counts. */
  evaluateStructure: (chess: Chess, moveHistorySan: string[]) => MilestoneCheckResult;
  /**
   * Specific praise for a move that does this node's job ("Bishop out first!").
   * Return null for routine moves: they get a chime, not a voice line.
   */
  praise?: (before: Chess, after: Chess, moveSan: string) => VoiceLine | null;
  /** Player moves in a boss game (default 12). The boss also ends once the plan is built and the player has made 8 moves. */
  bossMoves?: number;
  /**
   * Review positions for the daily Shield Check: move lists from `startingFen` that end
   * with the player to move. The player must find a sound plan move (engine + isThemeMove).
   */
  reviewDrills?: string[];
  /** Gentle hint arrows in the Guided stage. */
  guidedHintShapes?: (chess: Chess) => DrawableShape[];
  bossPersonas: Persona[];
  /** Move lists from the node start that `npm run validate` checks with Stockfish (player moves must be sound). */
  engineCheckedLines: string[];
  /**
   * A calm choice: the plan's usual move in a position where the engine's first choice is a
   * line the opening deliberately does not teach (a pawn grab that takes only-moves to hold).
   * The coach grades such a move as a good one unless it is a blunder-sized loss or leaves the
   * player below THRESHOLDS.calmFloor; `npm run validate` holds the taught lines to less than a
   * slip and the same floor.
   * An exception to "within 45 of the best move": keep it narrow, and say why in the plugin.
   */
  isCalmChoice?: (before: Chess, moveSan: string) => boolean;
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
  /** The opening's real name, as chess books have it: "London System", "Caro-Kann Defense". */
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
  /**
   * The world's dream setup as a move list from the start (both sides' moves). Drawn on
   * the printable recipe card and shown for "Now set it up on your real board!".
   */
  recipe?: string;
  assets: PluginAssets;
  nodes: OpeningNode[];
}
