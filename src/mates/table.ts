// The method's move for every position with one queen or one rook, worked out ahead of time
// by `npm run mates:build` (scripts/gen-mates.ts) because it takes a computer seconds and an
// iPad longer. The board is turned and flipped so the bare king is always in one eighth of
// it, which leaves 40,960 positions a table, one byte each: 0 = no such position, else
// 1 + the square moved to, + 64 if it is the king that moves.

import { F, R, type Heavy, type Mv, type Pos } from "./board.ts";

/** The ten squares a turned board can have the bare king on (a1–d1–d4 triangle). */
export const CORNER = [0, 1, 2, 3, 9, 10, 11, 18, 19, 27];
export const SIZE = CORNER.length * 64 * 64;

const flipFile = (s: number) => s ^ 7;
const flipRank = (s: number) => s ^ 56;
const swap = (s: number) => F(s) * 8 + R(s);

export interface Turned {
  k: number;
  bk: number;
  sq: number;
  /** Turns a square of the turned board back. */
  back: (s: number) => number;
}

/** The same position with the bare king in the corner triangle. */
export function turn(p: Pos): Turned {
  let at = [p.k, p.bk, p.men[0].sq];
  const undo: ((s: number) => number)[] = [];
  const by = (f: (s: number) => number) => {
    at = at.map(f);
    undo.unshift(f);
  };
  if (F(at[1]) > 3) by(flipFile);
  if (R(at[1]) > 3) by(flipRank);
  const s = at.map(swap);
  // On the long diagonal both ways up are the same: take the one whose other pieces come first.
  if (R(at[1]) > F(at[1]) || (R(at[1]) === F(at[1]) && (s[0] < at[0] || (s[0] === at[0] && s[2] < at[2])))) by(swap);
  return { k: at[0], bk: at[1], sq: at[2], back: (x) => undo.reduce((v, f) => f(v), x) };
}

export const indexOf = (t: Pick<Turned, "k" | "bk" | "sq">) => (CORNER.indexOf(t.bk) * 64 + t.k) * 64 + t.sq;

let tables: Record<Heavy, Uint8Array> | null = null;
let loading: Promise<void> | null = null;

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Load the tables (part of the app's own files, so this works offline). */
export function loadTables(): Promise<void> {
  loading ??= import("../generated/mateTables.json").then((m) => {
    tables = { q: bytes(m.default.q), r: bytes(m.default.r) };
  });
  return loading;
}

export function tableMove(p: Pos): Mv | null {
  if (!tables) throw new Error("loadTables() first");
  const t = turn(p);
  const v = tables[p.men[0].t][indexOf(t)];
  if (!v) return null;
  const king = v > 64;
  return { from: king ? p.k : p.men[0].sq, to: t.back((v - 1) & 63) };
}
