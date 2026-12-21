// Three levels per player, picked in the settings area (SPEC §12).
//   Starter, Club: for young players who don't read yet. Everything is spoken and
//     shown with arrows; the app steps up or eases off between these two from boss
//     results (adaptLevel).
//   Advanced: for players who read. The same lessons, plus the coach's words as
//     text, notation and book names, a tougher bot, and no clue unless asked for.
//     Only ever set by hand: the app never moves a player into or out of it.
export type Level = "starter" | "club" | "advanced";

export interface LevelConfig {
  /** Shown in the settings area only. */
  label: string;
  /** Extra player moves added to a node's Guided stage. */
  guidedExtra: number;
  /** Threat Check is always on until this many first-try spots in a row… */
  threatAlwaysUntil: number;
  /** …then shows with this chance (first value until 8 in a row, second after). */
  threatLaterChance: [number, number];
  /** "Something's free! Find it!" / "You can checkmate!" prompts also in free play after the boss. */
  huntsInFreePlay: boolean;
  /** Take-backs allowed in one boss game. */
  takeBacks: number;
  /** Boss games use touch-move (a touched piece must move, like a tournament). */
  touchMove: boolean;
  /** Bot softmax temperature is multiplied by this (higher = wilder, weaker). */
  botTempScale: number;
  /** Added to every persona's chance of leaving a piece hanging. */
  botHangBonus: number;
  /** That chance is then multiplied by this (below 1 = the bot hangs fewer pieces). */
  botHangScale: number;
  /** Added to every persona's search depth (higher = stronger). */
  botDepthBonus: number;
  /** Stuck help (SPEC §12, round 3): ms of no move before the first clue (the piece glows)… */
  clueIdleMs: number;
  /** …and ms more before the second (the whole move). */
  clueStepMs: number;
  /** Wrong tries at one position before a clue comes by itself. */
  clueAfterWrong: number;
  /**
   * When clues come by themselves: "always", "practice" (lessons and reviews, but not
   * boss games), or "never". Where they don't, the clue button pulses and waits for a tap.
   */
  autoClue: "always" | "practice" | "never";
  /** The coach's words are also shown as text. */
  captions: boolean;
  /** Board coordinates, the moves played so far, and each opening's book name are shown. */
  notation: boolean;
}

export const LEVELS: Record<Level, LevelConfig> = {
  starter: {
    label: "Starter",
    guidedExtra: 2,
    threatAlwaysUntil: 5,
    threatLaterChance: [0.5, 0.25],
    huntsInFreePlay: true,
    takeBacks: 3,
    touchMove: false,
    botTempScale: 1.4,
    botHangBonus: 0.08,
    botHangScale: 1,
    botDepthBonus: 0,
    clueIdleMs: 15_000,
    clueStepMs: 10_000,
    clueAfterWrong: 2,
    autoClue: "always",
    captions: false,
    notation: false,
  },
  club: {
    label: "Club",
    guidedExtra: 0,
    threatAlwaysUntil: 3,
    threatLaterChance: [0.35, 0.15],
    huntsInFreePlay: false,
    takeBacks: 1,
    touchMove: true,
    botTempScale: 1,
    botHangBonus: 0,
    botHangScale: 1,
    botDepthBonus: 0,
    clueIdleMs: 30_000,
    clueStepMs: 15_000,
    clueAfterWrong: 3,
    autoClue: "practice",
    captions: false,
    notation: false,
  },
  advanced: {
    label: "Advanced",
    guidedExtra: 0,
    // The "what are they attacking?" pause is rare: a reminder, not a routine.
    threatAlwaysUntil: 0,
    threatLaterChance: [0.2, 0.1],
    huntsInFreePlay: false,
    takeBacks: 1,
    touchMove: true,
    // First settings, to be tuned by playing: the bot searches deeper, strays from its
    // best moves less, and rarely leaves a piece hanging.
    botTempScale: 0.75,
    botHangBonus: 0,
    botHangScale: 0.25,
    botDepthBonus: 2,
    clueIdleMs: 30_000,
    clueStepMs: 15_000,
    clueAfterWrong: 3,
    autoClue: "never",
    captions: true,
    notation: true,
  },
};

/** How many recent boss results adaptLevel looks at. */
export const ADAPT_WINDOW = 3;

/**
 * Step up after three strong boss games (each ≥ 2 stars, at least one 3); ease off
 * after three rough ones (each ≤ 1 star). `recent` is newest last. Only between
 * Starter and Club: Advanced is a choice, so it never changes here.
 */
export function adaptLevel(level: Level, recent: number[]): { level: Level; changed: "up" | "down" | null } {
  const last = recent.slice(-ADAPT_WINDOW);
  if (last.length < ADAPT_WINDOW) return { level, changed: null };
  if (level === "starter" && last.every((s) => s >= 2) && last.some((s) => s === 3)) return { level: "club", changed: "up" };
  if (level === "club" && last.every((s) => s <= 1)) return { level: "starter", changed: "down" };
  return { level, changed: null };
}
