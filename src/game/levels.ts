// Two levels per kid (SPEC §12, round 2). A parent picks the starting level in the
// parent area; the app steps up or eases off from boss results (adaptLevel).
export type Level = "starter" | "club";

export interface LevelConfig {
  /** Shown to parents only. */
  label: string;
  /** Extra kid moves added to a node's Guided stage. */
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
  /** Stuck help (SPEC §12, round 3): ms of no move before the first clue (the piece glows)… */
  clueIdleMs: number;
  /** …and ms more before the second (the whole move). */
  clueStepMs: number;
  /** Wrong tries at one position before a clue comes by itself. */
  clueAfterWrong: number;
  /** Boss games: clues come by themselves (else the clue button pulses and waits). */
  bossAutoClue: boolean;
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
    clueIdleMs: 15_000,
    clueStepMs: 10_000,
    clueAfterWrong: 2,
    bossAutoClue: true,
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
    clueIdleMs: 30_000,
    clueStepMs: 15_000,
    clueAfterWrong: 3,
    bossAutoClue: false,
  },
};

/** How many recent boss results adaptLevel looks at. */
export const ADAPT_WINDOW = 3;

/**
 * Step up after three strong boss games (each ≥ 2 stars, at least one 3); ease off
 * after three rough ones (each ≤ 1 star). `recent` is newest last.
 */
export function adaptLevel(level: Level, recent: number[]): { level: Level; changed: "up" | "down" | null } {
  const last = recent.slice(-ADAPT_WINDOW);
  if (last.length < ADAPT_WINDOW) return { level, changed: null };
  if (level === "starter" && last.every((s) => s >= 2) && last.some((s) => s === 3)) return { level: "club", changed: "up" };
  if (level === "club" && last.every((s) => s <= 1)) return { level: "starter", changed: "down" };
  return { level, changed: null };
}
