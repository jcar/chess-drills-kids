// A rough, fast look for forks, pins and skewers on a plain array of 64 squares ("wn", "bq",
// null). It throws out most positions before the exact checks (src/tactics/motifs.ts) and
// the engine, which are far slower. It may miss a trick; it never has the last word.

type Board = (string | null)[];
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const DIRS: Record<string, number[][]> = { r: ROOK, b: BISHOP, q: [...ROOK, ...BISHOP], k: [...ROOK, ...BISHOP], n: KNIGHT };

const at = (f: number, r: number) => (f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f);
const name = (x: number) => String.fromCharCode(97 + (x % 8)) + ((x >> 3) + 1);

export function boardOf(fen: string): Board {
  const b: Board = Array(64).fill(null);
  fen.split(" ")[0].split("/").forEach((row, i) => {
    let f = 0;
    for (const c of row) {
      if (/\d/.test(c)) f += Number(c);
      else b[(7 - i) * 8 + f++] = (c === c.toUpperCase() ? "w" : "b") + c.toLowerCase();
    }
  });
  return b;
}

function attacks(b: Board, sq: number, piece: string): number[] {
  const f = sq % 8;
  const r = sq >> 3;
  const t = piece[1];
  if (t === "p") {
    const d = piece[0] === "w" ? 1 : -1;
    return [at(f - 1, r + d), at(f + 1, r + d)].filter((x) => x >= 0);
  }
  const out: number[] = [];
  for (const [df, dr] of DIRS[t])
    for (let k = 1; k < (t === "n" || t === "k" ? 2 : 8); k++) {
      const x = at(f + df * k, r + dr * k);
      if (x < 0) break;
      out.push(x);
      if (b[x]) break;
    }
  return out;
}

/** For each square, the cheapest piece of `color` attacking it (Infinity = none). */
function cheapest(b: Board, color: string): number[] {
  const m: number[] = Array(64).fill(Infinity);
  b.forEach((p, i) => {
    if (p?.[0] === color) for (const x of attacks(b, i, p)) m[x] = Math.min(m[x], VALUE[p[1]]);
  });
  return m;
}

/** "free": something is simply hanging. Otherwise the moves (from + to) that may be a trick. */
export function rough(b: Board, me: string, linesOnly = false): "free" | string[] {
  const them = me === "w" ? "b" : "w";
  const mine = cheapest(b, me);
  const theirs = cheapest(b, them);
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p?.[0] !== them || p[1] === "p" || p[1] === "k" || mine[i] === Infinity) continue;
    if ((theirs[i] === Infinity && mine[i] < 100) || VALUE[p[1]] - mine[i] >= 2) return "free";
  }
  const out: string[] = [];
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p?.[0] !== me || p[1] === "k") continue;
    const t = p[1];
    let to: number[];
    if (t === "p") {
      const d = me === "w" ? 8 : -8;
      to = attacks(b, i, p).filter((x) => b[x] === them + "p");
      if (!b[i + d]) {
        to.push(i + d);
        if (i >> 3 === (me === "w" ? 1 : 6) && !b[i + 2 * d]) to.push(i + 2 * d);
      }
    } else to = attacks(b, i, p).filter((x) => !b[x] || b[x] === them + "p");
    for (const x of to) {
      if (theirs[x] < VALUE[t]) continue;
      const keep = b[x];
      b[i] = null;
      b[x] = p;
      const fork =
        !linesOnly &&
        attacks(b, x, p).filter((y) => {
          const e = b[y];
          return e?.[0] === them && e[1] !== "p" && (e[1] === "k" || VALUE[e[1]] > VALUE[t] || theirs[y] === Infinity);
        }).length >= 2;
      if (fork || onLine(b, x, t, them)) out.push(name(i) + name(x));
      b[i] = p;
      b[x] = keep;
    }
  }
  return out;
}

/** Does a piece of type `t` on `x` look through one enemy piece at another, one of them worth more than it? */
function onLine(b: Board, x: number, t: string, them: string): boolean {
  if (t === "n" || t === "p") return false;
  return DIRS[t].some(([df, dr]) => {
    const seen: number[] = [];
    for (let k = 1; k < 8 && seen.length < 2; k++) {
      const y = at((x % 8) + df * k, (x >> 3) + dr * k);
      if (y < 0) break;
      const e = b[y];
      if (!e) continue;
      if (e[0] !== them || e[1] === "p") break;
      seen.push(VALUE[e[1]]);
    }
    return seen.length === 2 && seen[0] !== seen[1] && Math.max(...seen) > VALUE[t];
  });
}
