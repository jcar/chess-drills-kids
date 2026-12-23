// Forks, pins and skewers, read off the board. Used to find tactics puzzles
// (scripts/gen-tactics.ts), to draw them after a solve, and by the tests to check that
// every puzzle is what it says it is.

import { Chess, type Color, type Square } from "chess.js";
import { PIECE_VALUE } from "../engine/score.ts";

export type Motif = "fork" | "pin" | "skewer";

export interface Found {
  motif: Motif;
  /** Where the piece doing it stands. */
  by: Square;
  /** Fork: the pieces attacked. Pin and skewer: the piece in front, then the one behind. */
  targets: Square[];
}

const worth = (t: string) => (t === "k" ? 100 : PIECE_VALUE[t]);
const other = (c: Color): Color => (c === "w" ? "b" : "w");
const LINES = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
const DIRS: Record<string, number[][]> = { r: LINES.r, b: LINES.b, q: [...LINES.r, ...LINES.b] };

/** What `color` can win on `sq` by taking there, if both sides keep taking with the cheapest piece. */
export function winsOn(fen: string, sq: Square): number {
  const takes = new Chess(fen).moves({ verbose: true }).filter((m) => m.to === sq && m.captured);
  if (!takes.length) return 0;
  const m = takes.reduce((a, b) => (worth(b.piece) < worth(a.piece) ? b : a));
  return Math.max(0, worth(m.captured!) - winsOn(m.after, sq));
}

/** What the piece that just moved to `by` does, for the side that moved. Forks first, then skewers, then pins. */
export function motifAt(after: Chess, by: Square): Found | null {
  const p = after.get(by);
  if (!p) return null;
  const them = other(p.color);
  // It has to survive being there.
  if (winsOn(after.fen(), by) > 0) return null;

  const hit: Square[] = [];
  for (const row of after.board())
    for (const x of row) {
      if (!x || x.color !== them || x.type === "p" || !after.attackers(x.square, p.color).includes(by)) continue;
      if (x.type === "k" || worth(x.type) > worth(p.type) || !after.attackers(x.square, them).length) hit.push(x.square);
    }
  if (hit.length >= 2) return { motif: "fork", by, targets: hit.sort((a, b) => worth(after.get(b)!.type) - worth(after.get(a)!.type)) };

  const found: Found[] = [];
  for (const [df, dr] of DIRS[p.type] ?? []) {
    const line: { sq: Square; type: string }[] = [];
    for (let f = by.charCodeAt(0) - 97 + df, r = Number(by[1]) + dr; f >= 0 && f < 8 && r >= 1 && r <= 8 && line.length < 2; f += df, r += dr) {
      const sq = (String.fromCharCode(97 + f) + r) as Square;
      const x = after.get(sq);
      if (!x) continue;
      if (x.color !== them) break;
      line.push({ sq, type: x.type });
    }
    if (line.length < 2 || line.some((x) => x.type === "p")) continue;
    const [front, back] = line;
    const targets = [front.sq, back.sq];
    // In front is worth more: it has to move, and the one behind falls.
    if (worth(front.type) > worth(back.type) && worth(front.type) > worth(p.type)) found.push({ motif: "skewer", by, targets });
    // Behind is worth more: the one in front is stuck.
    else if (worth(back.type) > worth(front.type) && worth(back.type) > worth(p.type)) found.push({ motif: "pin", by, targets });
  }
  return found.find((x) => x.motif === "skewer") ?? found[0] ?? null;
}

/** The same position with the other side to move: what is threatened. Null if that is not a legal position. */
function passed(fen: string): string | null {
  const f = fen.split(" ");
  f[1] = f[1] === "w" ? "b" : "w";
  f[3] = "-";
  try {
    const g = new Chess(f.join(" "));
    // The side that would now wait must not be in check: a check cannot be passed.
    const king = g.board().flat().find((x) => x && x.type === "k" && x.color !== g.turn())!;
    return g.attackers(king.square, g.turn()).length ? null : g.fen();
  } catch {
    return null;
  }
}

/** Could the trick win something? A quick look without the engine: each target is worth taking, or is the king. */
export function threatens(after: Chess, f: Found): boolean {
  const fen = passed(after.fen());
  const king = f.targets.some((sq) => after.get(sq)!.type === "k");
  if (f.motif === "fork") return king || (!!fen && f.targets.filter((sq) => winsOn(fen, sq) >= 2).length >= 2);
  if (f.motif === "skewer") return king || (!!fen && winsOn(fen, f.targets[0]) >= 2);
  // A pin: the stuck piece can be won now.
  return king ? worth(after.get(f.targets[0])!.type) > worth(after.get(f.by)!.type) || !after.attackers(f.targets[0], after.turn()).length : !!fen && winsOn(fen, f.targets[0]) >= 2;
}
