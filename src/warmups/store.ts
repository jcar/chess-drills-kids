// Per-kid warm-up progress on this device: which warm-up comes next, the Hungry
// Horse level, and where each puzzle list is up to (so puzzles don't repeat
// until the list runs out). Keyed by profile id; no names here.

import { createLocalStore } from "../store/localStore.ts";

export interface KidWarmups {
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
  kids: Record<string, KidWarmups>;
}

export const NEW_KID: KidWarmups = { sessions: 0, horseLevel: 0, free: 0, mate: 0 };

export const warmupStore = createLocalStore<WarmupsState>("oq:warmups", { kids: {} });

export function kidWarmups(state: WarmupsState, profileId: string): KidWarmups {
  return { ...NEW_KID, ...state.kids[profileId] };
}

export function updateKidWarmups(profileId: string, fn: (k: KidWarmups) => KidWarmups) {
  warmupStore.update((s) => ({ ...s, kids: { ...s.kids, [profileId]: fn(kidWarmups(s, profileId)) } }));
}
