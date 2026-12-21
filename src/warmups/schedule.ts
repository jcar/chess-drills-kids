// Which warm-up today? A fixed rotation per level, so the players get variety and
// the right mix: Starter leans on Free-Piece Hunt and Hungry Horse (the #1 skill
// at K–1 is taking what's left hanging), Club adds more Mate in One. Advanced gets
// the two puzzle hunts only (the mini-games teach how the pieces move).

import type { Level } from "../game/levels.ts";

export type WarmupId = "free-piece" | "hungry-horse" | "pawn-game" | "mate-in-one";

export const WARMUP_IDS: WarmupId[] = ["free-piece", "hungry-horse", "pawn-game", "mate-in-one"];

/** Each warm-up lasts two minutes. */
export const WARMUP_MS = 120_000;
/** The parent-launched Tournament Warm-up lasts three. */
export const TOURNAMENT_MS = 180_000;

export const ROTATION: Record<Level, WarmupId[]> = {
  starter: ["free-piece", "hungry-horse", "free-piece", "pawn-game", "hungry-horse", "free-piece", "mate-in-one", "hungry-horse"],
  club: ["free-piece", "mate-in-one", "pawn-game", "free-piece", "hungry-horse", "mate-in-one"],
  advanced: ["free-piece", "mate-in-one"],
};

/** The warm-up for a player's Nth daily session (0-based). */
export function pickWarmup(level: Level, sessionsPlayed: number): WarmupId {
  const r = ROTATION[level];
  return r[((sessionsPlayed % r.length) + r.length) % r.length];
}

/** Stars at the end of a two-minute warm-up, from how many things the player solved or won. */
export function warmupStars(id: WarmupId, score: number): 0 | 1 | 2 | 3 {
  const [one, two, three] = id === "pawn-game" ? [1, 2, 3] : id === "hungry-horse" ? [1, 3, 5] : [1, 3, 6];
  return score >= three ? 3 : score >= two ? 2 : score >= one ? 1 : 0;
}
