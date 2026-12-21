// Per-player warm-up progress on this device: which warm-up comes next, the Hungry
// Horse level, and where each puzzle list is up to (so puzzles don't repeat
// until the list runs out). Keyed by profile id; no names here.

import { createLocalStore } from "../store/localStore.ts";

export interface PlayerWarmups {
  /** Daily sessions started (drives the rotation). */
  sessions: number;
  /** Hungry Horse level, 0-based. */
  horseLevel: number;
  /** Next Free-Piece Hunt puzzle index. */
  free: number;
  /** Next Mate in One puzzle index. */
  mate: number;
}

export interface WarmupsState {
  players: Record<string, PlayerWarmups>;
}

export const NEW_PLAYER: PlayerWarmups = { sessions: 0, horseLevel: 0, free: 0, mate: 0 };

/** Saved data used to keep this under `kids`; read either, write `players`. */
export function migrateWarmups(raw: unknown): WarmupsState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { players?: WarmupsState["players"]; kids?: WarmupsState["players"] };
  return { players: { ...r.kids, ...r.players } };
}

export const warmupStore = createLocalStore<WarmupsState>("oq:warmups", { players: {} }, migrateWarmups);

export function playerWarmups(state: WarmupsState, profileId: string): PlayerWarmups {
  return { ...NEW_PLAYER, ...state.players[profileId] };
}

export function updatePlayerWarmups(profileId: string, fn: (k: PlayerWarmups) => PlayerWarmups) {
  warmupStore.update((s) => ({ ...s, players: { ...s.players, [profileId]: fn(playerWarmups(s, profileId)) } }));
}
