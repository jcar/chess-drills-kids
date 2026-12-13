// The grown-up screens are addressed by the URL hash (#parent, #print), so the
// home screen's grown-ups button needs no props threaded through the map.
// Leaving them clears the hash; the parent gate is asked again next time.

import { useSyncExternalStore } from "react";

export type ParentRoute = "parent" | "print" | null;

function current(): ParentRoute {
  const h = window.location.hash.replace(/^#/, "");
  return h === "parent" || h === "print" ? h : null;
}

function subscribe(l: () => void) {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
}

export function useParentRoute(): ParentRoute {
  return useSyncExternalStore(subscribe, current, () => null);
}

export function goParentRoute(route: ParentRoute) {
  if (route) window.location.hash = route;
  else history.replaceState(null, "", window.location.pathname + window.location.search);
  // replaceState doesn't fire hashchange; tell subscribers ourselves.
  if (!route) window.dispatchEvent(new HashChangeEvent("hashchange"));
}
