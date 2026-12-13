// Which full-screen session is open, if any: the daily "Play today" session or
// the parent-launched Tournament Warm-up. In memory only (a reload goes home).
// App.tsx renders the view; anything (the home button, the parent area) opens it.

import { useSyncExternalStore } from "react";
import type { WarmupId } from "../../warmups/schedule.ts";

export type SessionNav =
  | { view: "today"; warmup: WarmupId; startXp: number; startedAt: number }
  | { view: "tournament"; startedAt: number }
  | null;

let current: SessionNav = null;
const listeners = new Set<() => void>();
const set = (next: SessionNav) => {
  current = next;
  listeners.forEach((l) => l());
};

export function openDailySession(warmup: WarmupId, startXp: number) {
  set({ view: "today", warmup, startXp, startedAt: Date.now() });
}

/** For the parent area: a 3-minute mixed run before a tournament game. */
export function openTournamentWarmup() {
  set({ view: "tournament", startedAt: Date.now() });
}

export function closeSession() {
  set(null);
}

export function useSessionNav(): SessionNav {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
