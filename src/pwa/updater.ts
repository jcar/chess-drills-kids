// Wires the service worker to the update state (updateState.ts) and holds that state for
// the screens. The only network use is the app's own hosting: the browser's check for a
// newer service worker, and version.json beside it. Nothing about the player is sent.
//
// An update never interrupts play: the new version downloads in the background and waits
// until someone taps Update, or until the app is opened afresh (then it is switched to at
// once, before anything has started).

import { useSyncExternalStore } from "react";
import { registerSW } from "virtual:pwa-register";
import { createLocalStore } from "../store/localStore.ts";
import { INITIAL, reduce, type UpdateEvent, type UpdateState } from "./updateState.ts";
import { BUILD, parseBuildInfo } from "./version.ts";

let state: UpdateState = INITIAL;
const listeners = new Set<() => void>();
function dispatch(e: UpdateEvent) {
  const next = reduce(state, e);
  if (next === state) return;
  state = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useUpdateState = () => useSyncExternalStore(subscribe, () => state, () => state);

/** The version this device last ran, to notice "you were just updated". */
const seenStore = createLocalStore<{ build: number }>("oq:app", { build: 0 });

let registration: ServiceWorkerRegistration | undefined;
/** Resolves once the service worker is registered (a moment after the app opens). */
let onRegistered: (r: ServiceWorkerRegistration) => void = () => {};
const registered = new Promise<ServiceWorkerRegistration>((resolve) => (onRegistered = resolve));
let skipWaiting: (() => Promise<void>) | undefined;
let started = false;
const startedAt = Date.now();
/** Checks made by the app itself (not by a tap) are at least this far apart. */
const QUIET_GAP_MS = 60 * 60_000;
/** An update that was already waiting when the app opened is switched to at once, if that is noticed this soon: nothing has started yet. */
const FRESH_OPEN_MS = 4000;
/** A new version was downloaded and waiting before this page registered. */
let waitingAtOpen = false;
const AUTO_KEY = "oq:auto-update";
let lastCheck = 0;

const now = () => Date.now();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Call once, at startup. */
export function startUpdater() {
  if (started || typeof window === "undefined") return;
  started = true;

  const seen = seenStore.getSnapshot().build;
  if (BUILD.n > 0) {
    if (seen > 0 && seen < BUILD.n) dispatch({ type: "updated", from: seen });
    if (seen !== BUILD.n) seenStore.set({ build: BUILD.n });
  }

  // The dev server has no service worker (see vite.config.ts), and some browsers have none at all.
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) {
    dispatch({ type: "unsupported" });
    return;
  }

  skipWaiting = registerSW({
    immediate: true,
    onNeedRefresh: () => {
      dispatch({ type: "ready", at: now() });
      void learnNext();
      maybeApplyOnFreshOpen();
    },
    onOfflineReady: () => dispatch({ type: "saved" }),
    onRegisteredSW: (_url, r) => {
      if (!r) return;
      registration = r;
      onRegistered(r);
      dispatch({ type: "registered", controlled: !!navigator.serviceWorker.controller });
      if (r.waiting && navigator.serviceWorker.controller) {
        waitingAtOpen = true;
        dispatch({ type: "ready", at: now() });
        void learnNext();
        maybeApplyOnFreshOpen();
      }
      const watch = (sw: ServiceWorker | null) => {
        if (!sw) return;
        dispatch({ type: "found", first: !navigator.serviceWorker.controller, at: now() });
        void learnNext();
        sw.addEventListener("statechange", () => {
          if (sw.state === "redundant") dispatch({ type: "error", at: now() });
        });
      };
      watch(r.installing);
      r.addEventListener("updatefound", () => watch(r.installing));
    },
    onRegisterError: () => dispatch({ type: "error", at: now() }),
  });

  // An iPad app can stay open for days: look again when it comes back to the front.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && now() - lastCheck > QUIET_GAP_MS) void checkForUpdate(false);
  });
}

/** Ask whether there is a newer version. `byHand`: a tap, so the screen shows the asking. */
export async function checkForUpdate(byHand = true) {
  if (state.phase === "unsupported") return;
  lastCheck = now();
  if (!navigator.onLine) {
    if (byHand) {
      dispatch({ type: "check" });
      dispatch({ type: "offline", at: now() });
    }
    return;
  }
  if (byHand) dispatch({ type: "check" });
  try {
    // A tap in the first moment after opening waits for the registration instead of doing nothing.
    const r = registration ?? (await Promise.race([registered, wait(8000).then(() => null)]));
    if (!r) throw new Error("not registered");
    // Long enough to see that it looked.
    await Promise.all([r.update(), byHand ? wait(700) : null]);
    if (r.waiting && navigator.serviceWorker.controller) dispatch({ type: "ready", at: now() });
    else if (!r.installing) dispatch({ type: "current", at: now() });
  } catch {
    dispatch({ type: "offline", at: now() });
  }
}

/** Switch to the downloaded version: the page reloads once it is in charge. */
export async function applyUpdate() {
  if (state.phase !== "ready") return;
  dispatch({ type: "apply" });
  await skipWaiting?.();
  // The reload normally follows by itself; if the browser never reports the change, do it anyway.
  setTimeout(() => window.location.reload(), 4000);
}

export const dismissUpdated = () => dispatch({ type: "dismiss-updated" });

/** The number of the version on its way: version.json is never cached, so this is the newest. */
async function learnNext() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: "no-store" });
    const build = res.ok ? parseBuildInfo(await res.json()) : null;
    if (build) dispatch({ type: "next", build });
  } catch {
    /* offline or missing: the update is simply not named */
  }
}

/**
 * The app was just opened and an update was already waiting: switch now, before a lesson
 * can have started. At most once per visit, so a switch that fails cannot loop.
 */
function maybeApplyOnFreshOpen() {
  // Not one that finished downloading just now: by then a lesson may be starting.
  if (!waitingAtOpen || state.phase !== "ready" || now() - startedAt > FRESH_OPEN_MS) return;
  try {
    if (window.sessionStorage.getItem(AUTO_KEY)) return;
    window.sessionStorage.setItem(AUTO_KEY, "1");
  } catch {
    return;
  }
  void applyUpdate();
}
