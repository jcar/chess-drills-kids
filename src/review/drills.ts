// Review positions outside the FSRS queue: the Tournament Warm-up mixes drills
// from every world (both colours) with Free-Piece Hunts.

import type { Color } from "chess.js";
import type { OpeningPlugin } from "../plugins/types.ts";
import { nodeDrills } from "../store/review.ts";

export interface DrillPosition {
  id: string;
  fen: string;
  playerColor: Color;
  nodeId: string;
}

/** Every review drill of every node. With `completed`, only nodes the player has finished (falls back to all if none). */
export function drillPool(plugins: OpeningPlugin[], completed?: (nodeId: string) => boolean): DrillPosition[] {
  const all = plugins.flatMap((p) => p.nodes.flatMap((n) => nodeDrills(p, n.id).map((d) => ({ ...d, playerColor: p.playerColor, nodeId: n.id }))));
  if (!completed) return all;
  const done = all.filter((d) => completed(d.nodeId));
  return done.length ? done : all;
}

/** Interleave two lists: a, b, a, b… then whatever is left. */
export function interleave<A, B>(a: A[], b: B[]): (A | B)[] {
  const out: (A | B)[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

/** Fisher–Yates with a given random source. */
export function shuffled<T>(xs: T[], rng: () => number = Math.random): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
