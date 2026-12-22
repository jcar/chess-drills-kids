// The app updater as a small state machine. Pure: updater.ts feeds it what the service
// worker reports, the screens show what it says. Unit-tested.
//
// How an update travels: the browser fetches the new service worker ("checking"), which
// downloads the whole new app in the background ("downloading") and then waits ("ready").
// Nothing changes on screen until the player taps Update (or opens the app afresh), so an
// update never interrupts a lesson.

import type { BuildInfo } from "./version.ts";

export type UpdatePhase =
  /** No service worker here (a dev server, or a browser without one): nothing to update. */
  | "unsupported"
  /** Nothing going on. */
  | "idle"
  /** First visit: the app is being saved on the device so it works offline. */
  | "saving"
  /** Asking whether there is a newer version. */
  | "checking"
  /** A newer version is being downloaded in the background. */
  | "downloading"
  /** The newer version is downloaded and waiting. */
  | "ready"
  /** Switching to it now: the page reloads in a moment. */
  | "applying"
  /** The last check could not reach the internet. */
  | "offline"
  /** A check or a download failed. */
  | "error";

export interface UpdateState {
  phase: UpdatePhase;
  /** The whole app is saved on this device (it works with no connection). */
  savedOffline: boolean;
  /** When the last check finished (ms), whatever it found. */
  checkedAt: number | null;
  /** The version on its way or waiting, once known. */
  next: BuildInfo | null;
  /** The version this device ran before the one it runs now, if it just changed. */
  updatedFrom: number | null;
}

export type UpdateEvent =
  /** A service worker is registered. `controlled`: this page is already served by one. */
  | { type: "registered"; controlled: boolean }
  | { type: "unsupported" }
  | { type: "check" }
  /** The check found nothing newer. */
  | { type: "current"; at: number }
  /** A new worker started installing. `first`: there was none before (a first visit). */
  | { type: "found"; first: boolean; at: number }
  /** A new worker is installed and waiting. */
  | { type: "ready"; at: number }
  /** The first worker finished saving the app. */
  | { type: "saved" }
  | { type: "next"; build: BuildInfo }
  | { type: "apply" }
  | { type: "offline"; at: number }
  | { type: "error"; at: number }
  /** This device ran an older version last time. */
  | { type: "updated"; from: number }
  | { type: "dismiss-updated" };

export const INITIAL: UpdateState = { phase: "idle", savedOffline: false, checkedAt: null, next: null, updatedFrom: null };

/** Once an update is waiting (or being switched to), nothing but applying it moves the phase. */
const settled = (p: UpdatePhase) => p === "ready" || p === "applying";

export function reduce(s: UpdateState, e: UpdateEvent): UpdateState {
  switch (e.type) {
    case "unsupported":
      return { ...s, phase: "unsupported" };
    case "registered":
      // A page already served by a worker has the app saved.
      return { ...s, savedOffline: s.savedOffline || e.controlled };
    case "check":
      return settled(s.phase) || s.phase === "downloading" || s.phase === "saving" || s.phase === "unsupported" ? s : { ...s, phase: "checking" };
    case "current":
      return s.phase === "checking" ? { ...s, phase: "idle", checkedAt: e.at } : s;
    case "found":
      return settled(s.phase) ? s : { ...s, phase: e.first ? "saving" : "downloading", checkedAt: e.at };
    case "ready":
      return s.phase === "applying" ? s : { ...s, phase: "ready", savedOffline: true, checkedAt: s.checkedAt ?? e.at };
    case "saved":
      return { ...s, savedOffline: true, phase: s.phase === "saving" ? "idle" : s.phase };
    case "next":
      return { ...s, next: e.build };
    case "apply":
      return s.phase === "ready" ? { ...s, phase: "applying" } : s;
    case "offline":
      return s.phase === "checking" ? { ...s, phase: "offline", checkedAt: e.at } : s;
    case "error":
      return s.phase === "checking" || s.phase === "downloading" || s.phase === "saving" ? { ...s, phase: "error", checkedAt: e.at } : s;
    case "updated":
      return { ...s, updatedFrom: e.from };
    case "dismiss-updated":
      return { ...s, updatedFrom: null };
  }
}

/** A newer version than `current`, as far as the state knows. */
export const newerThan = (s: UpdateState, current: BuildInfo) => (s.next && s.next.n > current.n ? s.next : null);

/** One line for the settings screen. */
export function statusText(s: UpdateState, current: BuildInfo, now: number): string {
  const next = newerThan(s, current);
  const named = next ? `Version ${next.n}` : "A new version";
  switch (s.phase) {
    case "unsupported":
      return "Updates are off here: this copy is not installed from the web.";
    case "saving":
      return "Saving the app on this device so it works offline…";
    case "checking":
      return "Checking for a new version…";
    case "downloading":
      return `${named} is downloading. You can keep playing.`;
    case "ready":
      return `${named} is ready. Updating takes a second.`;
    case "applying":
      return "Updating…";
    case "offline":
      return "No connection, so it couldn't check. The app works fine offline.";
    case "error":
      return "The check didn't finish. It will try again by itself.";
    case "idle":
      return s.checkedAt === null ? "You have the latest version this device knows about." : `Up to date. Checked ${ago(now - s.checkedAt)}.`;
  }
}

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago". */
export function ago(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"} ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
