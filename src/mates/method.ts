// How to mate a bare king, by the method the lessons teach. This is the one answer to
// "what should the player do here?" in the finish-the-game lessons: Watch plays it, the
// arrows and clues point at it, "Why?" explains it, and it is never corrected.
//
//   One piece (queen or rook): make the box around the king smaller, stop when it is small
//     enough, bring the king, mate. The moves come from a table (table.ts) in which each one
//     is nearer to mate than the last, whatever the reply.
//   Two pieces (rooks, or queen and rook): the ladder. One guards a row, the other checks on
//     the next, and a piece the king walks up to slides away along its row.

import { WHY } from "../lines/why.ts";
import { MATES } from "../lines/mates.ts";
import type { VoiceLine } from "../plugins/types.ts";
import { box, dist, F, inCheck, look, moves, play, R, replies, type Mv, type Pos } from "./board.ts";
import { tableMove } from "./table.ts";

/** Two pieces: how many ranks or files the bare king has left after its best reply. The ladder makes this smaller. */
export function strip(n: Pos): number {
  const lineOf = (axis: 0 | 1, s: number) => (axis ? R(s) : F(s));
  let worst = 0;
  for (const s of replies(n)) {
    let best = 9;
    for (const axis of [0, 1] as const) {
      const at = lineOf(axis, s);
      for (const m of n.men) {
        const c = lineOf(axis, m.sq);
        if (c === at) continue;
        // Our own king standing on the line, between the piece and theirs, breaks it.
        if (lineOf(axis, n.k) === c) {
          const o = (1 - axis) as 0 | 1, mine = lineOf(o, n.k), piece = lineOf(o, m.sq), his = lineOf(o, s);
          const reach = his >= piece ? Math.min(7, his + 1) : Math.max(0, his - 1);
          if (mine > Math.min(piece, reach) && mine <= Math.max(piece, reach) || mine < Math.max(piece, reach) && mine >= Math.min(piece, reach)) continue;
        }
        best = Math.min(best, c < at ? 7 - c : c);
      }
    }
    worst = Math.max(worst, best);
  }
  return worst;
}
/** The strip the ladder can reach on the move after, whatever the reply (0 = mate). */
function ahead(n: Pos): number {
  let worst = 0;
  for (const bk of replies(n)) {
    const q = { ...n, bk };
    let best = 9;
    for (const m of moves(q)) {
      if (m.from === q.k) continue;
      const z = play(q, m), l = look(z);
      if (l === "mate") { best = 0; break; }
      if (l === "fine") best = Math.min(best, strip(z));
    }
    worst = Math.max(worst, best);
  }
  return worst;
}

const inLine = (n: Pos) => Number(F(n.men[0].sq) === F(n.men[1].sq) || R(n.men[0].sq) === R(n.men[1].sq));

export const compare = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

export interface Option {
  m: Mv;
  mate: boolean;
}

/** Every move that is neither stalemate nor gives a piece away, the method's favourite first. */
export function options(p: Pos): Option[] {
  const out: (Option & { s: number[] })[] = [];
  for (const m of moves(p)) {
    const n = play(p, m);
    const l = look(n);
    if (l === "stalemate" || l === "hangs") continue;
    if (l === "mate") out.push({ m, mate: true, s: [-1] });
    else if (p.men.length > 1) {
      const away = n.men.map((x) => dist(x.sq, p.bk));
      out.push({ m, mate: false, s: [strip(n), ahead(n), Number(m.from === p.k), -Math.min(...away), inLine(n), -away.reduce((a, b) => a + b, 0), m.to] });
    } else {
      // A box of two squares is small enough: any smaller risks stalemate, so then the king comes.
      out.push({ m, mate: false, s: [Math.max(box(n), 2), Number(m.from !== p.k), dist(n.k, p.bk), Math.abs(F(n.k) - F(p.bk)) + Math.abs(R(n.k) - R(p.bk)), m.to] });
    }
  }
  return out.sort((a, b) => compare(a.s, b.s));
}

export const posKey = (p: Pos) => [p.k, p.bk, ...p.men.map((m) => m.sq)].join(",");

/** The method's move, or null if there is none. Needs loadTables() first when there is one piece. */
export function advise(p: Pos): Mv | null {
  if (p.men.length === 1) return tableMove(p);
  return options(p)[0]?.m ?? null;
}

/** Why the method plays `m` here: only what is true on this board, else null. */
export function reasonFor(p: Pos, m: Mv): VoiceLine | null {
  const n = play(p, m);
  if (look(n) === "mate") return WHY.mate;
  const king = m.from === p.k;
  if (p.men.length > 1) {
    if (king) return null;
    if (inCheck(n)) return strip(n) < strip(p) ? MATES.ladderCheck : null;
    if (dist(m.from, p.bk) === 1 && dist(m.to, p.bk) > 1) return MATES.ladderSlide;
    return strip(n) <= strip(p) ? MATES.ladderGuard : null;
  }
  const was = box(p);
  const now = box(n);
  if (king) return dist(n.k, p.bk) < dist(p.k, p.bk) ? (was <= 3 && p.men[0].t === "q" ? MATES.smallEnough : MATES.kingHelps) : null;
  if (now < was) return MATES.smaller;
  return now === was ? MATES.hold : null;
}
