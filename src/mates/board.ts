// A tiny board for "finish the game": the player's king and one or two heavy pieces
// against a bare king. Squares are 0..63 (a1 = 0). The player is always White. Small and
// quick on purpose: the method (method.ts) looks at thousands of positions.

import type { Square } from "chess.js";

export type Heavy = "q" | "r";
export interface Pos {
  /** The player's king. */
  k: number;
  /** The bare king. */
  bk: number;
  men: { t: Heavy; sq: number }[];
}
export interface Mv {
  from: number;
  to: number;
}

export const F = (s: number) => s & 7;
export const R = (s: number) => s >> 3;
export const dist = (a: number, b: number) => Math.max(Math.abs(F(a) - F(b)), Math.abs(R(a) - R(b)));
export const sqName = (s: number) => ("abcdefgh"[F(s)] + (R(s) + 1)) as Square;
export const sqOf = (n: string) => (Number(n[1]) - 1) * 8 + "abcdefgh".indexOf(n[0]);
export const uciOf = (m: Mv) => sqName(m.from) + sqName(m.to);

const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const QUEEN = [...ROOK, [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** The squares a king on each square could step to. */
export const KING: number[][] = Array.from({ length: 64 }, (_, s) => Array.from({ length: 64 }, (_, t) => t).filter((t) => t !== s && dist(s, t) === 1));

function rays(t: Heavy, sq: number, block: (s: number) => boolean, visit: (s: number) => void) {
  for (const [df, dr] of t === "q" ? QUEEN : ROOK) {
    for (let f = F(sq) + df, r = R(sq) + dr; f >= 0 && f < 8 && r >= 0 && r < 8; f += df, r += dr) {
      const s = r * 8 + f;
      visit(s);
      if (block(s)) break;
    }
  }
}

/** Squares the player attacks. The bare king never blocks a line: it can't hide behind itself. */
export function guarded(p: Pos): Uint8Array {
  const g = new Uint8Array(64);
  for (const s of KING[p.k]) g[s] = 1;
  const own = (s: number) => s === p.k || p.men.some((m) => m.sq === s);
  for (const m of p.men) rays(m.t, m.sq, own, (s) => (g[s] = 1));
  return g;
}

export const inCheck = (p: Pos) => guarded(p)[p.bk] === 1;
/** Where the bare king can go (taking an unguarded piece included). */
export function replies(p: Pos): number[] {
  const g = guarded(p);
  return KING[p.bk].filter((s) => !g[s]);
}

/** The box: every square the bare king could walk to if the player's pieces stood still. */
export function box(p: Pos): number {
  const g = guarded(p);
  const seen = new Uint8Array(64);
  seen[p.bk] = 1;
  const queue = [p.bk];
  let n = 1;
  while (queue.length) {
    for (const s of KING[queue.pop()!]) {
      if (seen[s] || g[s]) continue;
      seen[s] = 1;
      n++;
      queue.push(s);
    }
  }
  return n;
}

/** The player's legal moves (a bare king can't give check, so nothing else limits them). */
export function moves(p: Pos): Mv[] {
  const out: Mv[] = [];
  const man = (s: number) => p.men.some((m) => m.sq === s);
  for (const s of KING[p.k]) if (dist(s, p.bk) > 1 && !man(s)) out.push({ from: p.k, to: s });
  const occ = (s: number) => s === p.k || s === p.bk || man(s);
  for (const m of p.men) rays(m.t, m.sq, occ, (s) => void (occ(s) || out.push({ from: m.sq, to: s })));
  return out;
}

export const play = (p: Pos, m: Mv): Pos => ({ k: m.from === p.k ? m.to : p.k, bk: p.bk, men: p.men.map((x) => (x.sq === m.from ? { t: x.t, sq: m.to } : x)) });

export type Look = "mate" | "stalemate" | "hangs" | "fine";
/** What the player's move led to, with the bare king to move. */
export function look(p: Pos): Look {
  const r = replies(p);
  if (!r.length) return inCheck(p) ? "mate" : "stalemate";
  return r.some((s) => p.men.some((m) => m.sq === s)) ? "hangs" : "fine";
}

/** Legal with the player to move: kings apart, nothing on top of anything, the bare king not in check. */
export function legalStart(p: Pos): boolean {
  const all = [p.k, p.bk, ...p.men.map((m) => m.sq)];
  return new Set(all).size === all.length && dist(p.k, p.bk) > 1 && !inCheck(p);
}

/** "Kg1 Ra1 Rb1 kd5": capitals are the player's, the small k is the bare king. */
export function place(text: string): Pos {
  const p: Pos = { k: -1, bk: -1, men: [] };
  for (const w of text.split(" ")) {
    const s = sqOf(w.slice(1));
    if (w[0] === "K") p.k = s;
    else if (w[0] === "k") p.bk = s;
    else p.men.push({ t: w[0].toLowerCase() as Heavy, sq: s });
  }
  return p;
}

export function toFen(p: Pos, turn: "w" | "b"): string {
  const at = new Map<number, string>([[p.k, "K"], [p.bk, "k"], ...p.men.map((m) => [m.sq, m.t.toUpperCase()] as [number, string])]);
  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let row = "";
    let gap = 0;
    for (let f = 0; f < 8; f++) {
      const c = at.get(r * 8 + f);
      if (!c) gap++;
      else {
        row += (gap || "") + c;
        gap = 0;
      }
    }
    rows.push(row + (gap || ""));
  }
  return `${rows.join("/")} ${turn} - - 0 1`;
}
