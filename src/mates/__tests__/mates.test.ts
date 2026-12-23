// Finish the Game: the method always mates, never draws, and its reasons are true.

import { beforeAll, describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { seededRng } from "../../game/rng.ts";
import { MATES, MATE_LINES } from "../../lines/mates.ts";
import { box, dist, inCheck, legalStart, look, moves, place, play, replies, sqName, toFen, type Heavy, type Pos } from "../board.ts";
import { around, defend, MATE_LESSONS, randomStart, sortRound, trapPuzzle, verdictOf } from "../lessons.ts";
import { advise, posKey, reasonFor } from "../method.ts";
import tables from "../../generated/mateTables.json";
import { CORNER, setTables } from "../table.ts";

beforeAll(() => setTables(tables));

/** The longest a defence can last against the method from p; Infinity if it can go round in circles. */
function lasts(p: Pos, memo: Map<string, number>, open = new Set<string>()): number {
  const key = posKey(p);
  const had = memo.get(key);
  if (had !== undefined) return had;
  if (open.has(key)) return Infinity;
  const m = advise(p);
  if (!m) return Infinity;
  const n = play(p, m);
  const l = look(n);
  if (l !== "fine") return l === "mate" ? 1 : Infinity;
  open.add(key);
  const worst = Math.max(...replies(n).map((bk) => lasts({ ...n, bk }, memo, open)));
  open.delete(key);
  memo.set(key, worst + 1);
  return worst + 1;
}

describe("the small board agrees with chess.js", () => {
  it("legal moves, check, checkmate and stalemate", () => {
    const rng = seededRng(3);
    for (const men of [["q"], ["r"], ["r", "r"], ["q", "r"]] as Heavy[][]) {
      for (let i = 0; i < 60; i++) {
        const sq = () => Math.floor(rng() * 64);
        const p: Pos = { k: sq(), bk: sq(), men: men.map((t) => ({ t, sq: sq() })) };
        if (!legalStart(p)) continue;
        const g = new Chess(toFen(p, "w"));
        expect(moves(p).map((m) => sqName(m.from) + sqName(m.to)).sort()).toEqual(g.moves({ verbose: true }).map((m) => m.from + m.to).sort());
        for (const m of moves(p)) {
          const n = play(p, m);
          const h = new Chess(toFen(n, "b"));
          expect(replies(n).map(sqName).sort()).toEqual(h.moves({ verbose: true }).map((x) => x.to).sort());
          expect(inCheck(n)).toBe(h.inCheck());
          expect(look(n) === "mate").toBe(h.isCheckmate());
          expect(look(n) === "stalemate").toBe(h.isStalemate());
        }
      }
    }
  });
});

describe("the method", () => {
  it.each(["q", "r"] as Heavy[])("king and %s: mates from every position, whatever the defence", (t) => {
    const memo = new Map<string, number>();
    let n = 0;
    let longest = 0;
    for (const bk of CORNER)
      for (let k = 0; k < 64; k++)
        for (let sq = 0; sq < 64; sq++) {
          const p: Pos = { k, bk, men: [{ t, sq }] };
          if (!legalStart(p)) continue;
          n++;
          longest = Math.max(longest, lasts(p, memo));
        }
    expect(n).toBeGreaterThan(15_000);
    // Far inside the fifty moves a player gets.
    expect(longest).toBeLessThanOrEqual(35);
  }, 60_000);

  it("two pieces: every lesson start and a spread of random ones", () => {
    const rng = seededRng(12);
    for (const men of [["r", "r"], ["q", "r"]] as Heavy[][]) {
      const memo = new Map<string, number>();
      const lesson = MATE_LESSONS.find((l) => l.kind === "mate" && l.pieces[0].join() === men.join())!;
      for (const p of [lesson.start!, ...Array.from({ length: 12 }, () => randomStart(men, rng))]) expect(lasts(p, memo), posKey(p)).toBeLessThanOrEqual(15);
    }
  }, 60_000);

  it("its reasons are true, and it is never told the box got bigger", () => {
    const rng = seededRng(5);
    const said = new Set<string>();
    for (const l of MATE_LESSONS.filter((x) => x.kind === "mate")) {
      for (let game = 0; game < 6; game++) {
        let p = game ? randomStart(l.pieces[0], rng) : l.start!;
        for (let i = 0; i < 40; i++) {
          const m = advise(p)!;
          const n = play(p, m);
          const why = reasonFor(p, m);
          if (why) said.add(why.voiceId);
          if (why === MATES.smaller) expect(box(n)).toBeLessThan(box(p));
          if (why === MATES.kingHelps || why === MATES.smallEnough) expect(dist(n.k, p.bk)).toBeLessThan(dist(p.k, p.bk));
          if (why === MATES.ladderCheck) expect(inCheck(n)).toBe(true);
          if (look(n) === "mate") break;
          p = { ...n, bk: defend(n, rng) };
        }
      }
    }
    for (const w of [MATES.smaller, MATES.kingHelps, MATES.smallEnough, MATES.ladderCheck, MATES.ladderGuard, MATES.hold]) expect([...said]).toContain(w.voiceId);
  }, 60_000);
});

describe("the ladder", () => {
  it("slides a piece away when the king walks up to it", () => {
    // The king has come next to the checking rook, which nothing guards.
    const p = place("Kg1 Rd1 Re2 kf3");
    const m = advise(p)!;
    expect(sqName(m.from)).toBe("e2");
    expect(dist(m.to, p.bk)).toBeGreaterThan(3);
    expect(reasonFor(p, m)).toBe(MATES.ladderSlide);
  });
});

describe("positions", () => {
  it("lesson starts are legal and never over in one move", () => {
    for (const l of MATE_LESSONS) if (l.start) {
      expect(legalStart(l.start), l.id).toBe(true);
      expect(moves(l.start).some((m) => look(play(l.start!, m)) === "mate"), l.id).toBe(false);
    }
    expect(place("Kg1 Ra1 Rb2 ke5").men).toHaveLength(2);
  });
  it("the sorting game is a fair mix, and each picture is what the answer says", () => {
    const rng = seededRng(8);
    for (let i = 0; i < 10; i++) {
      const round = sortRound(rng);
      expect(round).toHaveLength(8);
      for (const { p, answer } of round) {
        expect(verdictOf(p)).toBe(answer);
        expect(around(p).safe.length > 0).toBe(answer === "check");
      }
    }
  });
  it("a trap puzzle has both a checkmate and a stalemate in it", () => {
    const rng = seededRng(9);
    for (let i = 0; i < 20; i++) {
      const p = trapPuzzle(rng);
      const ends = moves(p).map((m) => look(play(p, m)));
      expect(ends).toContain("mate");
      expect(ends).toContain("stalemate");
      expect(look(play(p, advise(p)!))).toBe("mate");
    }
  });
  it("lines are short, with no notation", () => {
    for (const l of MATE_LINES) {
      expect(l.voiceText.split(/\s+/).length, l.voiceText).toBeLessThanOrEqual(14);
      expect(l.voiceText).not.toMatch(/\b[a-h][1-8]\b/);
    }
  });
});
