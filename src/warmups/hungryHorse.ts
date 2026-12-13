// Hungry Horse: a knight eats snacks that never move, in as few jumps as it can.
// Each level adds snacks or spreads them out. The fewest jumps is found exactly:
// knight distances by breadth-first search, then every eating order (≤ 5 snacks).

import type { Square } from "chess.js";

const FILES = "abcdefgh";
const JUMPS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

export const ALL_SQUARES: Square[] = [...FILES].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${f}${r}` as Square));

export function knightJumps(from: Square): Square[] {
  const f = FILES.indexOf(from[0]);
  const r = Number(from[1]);
  return JUMPS.map(([df, dr]) => [f + df, r + dr]).filter(([x, y]) => x >= 0 && x < 8 && y >= 1 && y <= 8).map(([x, y]) => `${FILES[x]}${y}` as Square);
}

/** Fewest knight jumps from `from` to every square. */
export function jumpDistances(from: Square): Map<Square, number> {
  const dist = new Map<Square, number>([[from, 0]]);
  const queue: Square[] = [from];
  while (queue.length) {
    const s = queue.shift()!;
    for (const n of knightJumps(s)) {
      if (dist.has(n)) continue;
      dist.set(n, dist.get(s)! + 1);
      queue.push(n);
    }
  }
  return dist;
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

/** Fewest jumps to eat every target (landing on a target eats it). */
export function fewestJumps(start: Square, targets: Square[]): number {
  if (!targets.length) return 0;
  const dist = new Map<Square, Map<Square, number>>();
  const d = (a: Square, b: Square) => {
    if (!dist.has(a)) dist.set(a, jumpDistances(a));
    return dist.get(a)!.get(b)!;
  };
  let best = Infinity;
  for (const order of permutations(targets)) {
    let total = 0;
    let at = start;
    for (const t of order) {
      total += d(at, t);
      at = t;
      if (total >= best) break;
    }
    best = Math.min(best, total);
  }
  return best;
}

/** A first jump toward the nearest snack on some shortest path (for the hint arrow and tests). */
export function nextJumpToward(from: Square, targets: Square[]): Square | null {
  if (!targets.length) return null;
  const best = fewestJumps(from, targets);
  for (const n of knightJumps(from)) {
    const left = targets.filter((t) => t !== n);
    if (1 + fewestJumps(n, left) === best) return n;
  }
  return null;
}

export interface HorseLevelSpec {
  snacks: number;
  /** Fewest jumps allowed for the layout, inclusive. */
  minJumps: number;
  maxJumps: number;
}

/** Levels get harder: more snacks, longer paths. Past the end the last level repeats. */
export const HORSE_LEVELS: HorseLevelSpec[] = [
  { snacks: 1, minJumps: 1, maxJumps: 1 },
  { snacks: 1, minJumps: 2, maxJumps: 2 },
  { snacks: 2, minJumps: 2, maxJumps: 3 },
  { snacks: 2, minJumps: 3, maxJumps: 4 },
  { snacks: 3, minJumps: 4, maxJumps: 5 },
  { snacks: 3, minJumps: 5, maxJumps: 7 },
  { snacks: 4, minJumps: 6, maxJumps: 8 },
  { snacks: 5, minJumps: 7, maxJumps: 10 },
];

export interface HorseLayout {
  level: number;
  knight: Square;
  snacks: Square[];
  best: number;
}

/** A random layout for `level` (0-based) that matches its spec. */
export function makeHorseLayout(level: number, rng: () => number = Math.random): HorseLayout {
  const spec = HORSE_LEVELS[Math.min(level, HORSE_LEVELS.length - 1)];
  const pickSq = () => ALL_SQUARES[Math.floor(rng() * 64)];
  // Snacks are drawn as pawns, so keep them off the first and last rows.
  const snackSquares = ALL_SQUARES.filter((s) => s[1] !== "1" && s[1] !== "8");
  const pickSnack = () => snackSquares[Math.floor(rng() * snackSquares.length)];
  let fallback: HorseLayout | null = null;
  for (let tries = 0; tries < 2000; tries++) {
    const knight = pickSq();
    const snacks = new Set<Square>();
    while (snacks.size < spec.snacks) {
      const s = pickSnack();
      if (s !== knight) snacks.add(s);
    }
    const list = [...snacks];
    const best = fewestJumps(knight, list);
    const layout = { level, knight, snacks: list, best };
    if (best >= spec.minJumps && best <= spec.maxJumps) return layout;
    fallback ??= layout;
  }
  return fallback!;
}

/** 3 stars for the fewest jumps, 2 for up to two extra, else 1. */
export function horseStars(jumps: number, best: number): 1 | 2 | 3 {
  if (jumps <= best) return 3;
  return jumps <= best + 2 ? 2 : 1;
}

/** Drawable FEN: a white knight and black pawns as snacks. */
export function horseFen(knight: Square, snacks: Square[]): string {
  const rows: string[] = [];
  for (let r = 8; r >= 1; r--) {
    let row = "";
    let empty = 0;
    for (const f of FILES) {
      const s = `${f}${r}` as Square;
      const piece = s === knight ? "N" : snacks.includes(s) ? "p" : null;
      if (!piece) {
        empty++;
        continue;
      }
      if (empty) row += empty;
      empty = 0;
      row += piece;
    }
    rows.push(row + (empty ? empty : ""));
  }
  return `${rows.join("/")} w - - 0 1`;
}
