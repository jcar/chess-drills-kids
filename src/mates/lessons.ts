// "Finish the Game": lessons on winning when you are far ahead (SPEC §12, round 12).
// They are not openings, so they are not plugins: the pieces and starting squares are
// here, the method in method.ts, the coach's lines in src/lines/mates.ts.

import { MATES } from "../lines/mates.ts";
import type { VoiceLine } from "../plugins/types.ts";
import { box, dist, inCheck, KING, legalStart, look, moves, place, play, R, F, replies, type Heavy, type Pos } from "./board.ts";

export type Rng = () => number;

export interface MateLesson {
  /** Progress is saved under this in Profile.nodes, next to the opening lessons. */
  id: string;
  title: string;
  shortLabel: string;
  kind: "sort" | "mate" | "boss";
  /** The player's pieces: one ending to learn, or the boss's three in a row. */
  pieces: Heavy[][];
  /** Where Watch and Build start, so the player builds what they just saw. */
  start?: Pos;
  watch?: VoiceLine;
}

export const MATE_WORLD = { id: "finish", title: "Finish the Game", intro: MATES.title };

export const MATE_LESSONS: MateLesson[] = [
  { id: "finish.mate-or-stalemate", title: "Checkmate or Stalemate?", shortLabel: "Mate?", kind: "sort", pieces: [["q"], ["r"], ["r", "r"]] },
  { id: "finish.two-rooks", title: "The Rook Ladder", shortLabel: "2 Rooks", kind: "mate", pieces: [["r", "r"]], start: place("Kg1 Ra1 Rh2 ke6"), watch: MATES.watchRooks },
  { id: "finish.queen-rook", title: "Queen and Rook Ladder", shortLabel: "Q + R", kind: "mate", pieces: [["q", "r"]], start: place("Kg2 Qb1 Ra1 ke6"), watch: MATES.watchQueenRook },
  { id: "finish.queen", title: "The Queen's Box", shortLabel: "Queen", kind: "mate", pieces: [["q"]], start: place("Ke1 Qd1 ke5"), watch: MATES.watchQueen },
  { id: "finish.boss", title: "Checkmate Boss", shortLabel: "Boss", kind: "boss", pieces: [["r", "r"], ["q", "r"], ["q"]] },
  { id: "finish.rook", title: "The Rook's Box", shortLabel: "Rook", kind: "mate", pieces: [["r"]], start: place("Ke4 Ra2 kd6"), watch: MATES.watchRook },
];

export const findMateLesson = (id: string) => MATE_LESSONS.find((l) => l.id === id);

const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const anySquare = (rng: Rng) => Math.floor(rng() * 64);
const centre = (s: number) => Math.abs(F(s) - 3.5) + Math.abs(R(s) - 3.5);

/** A fresh ending: the player's pieces at home, the bare king out in the middle, nothing hanging. */
export function randomStart(men: readonly Heavy[], rng: Rng): Pos {
  for (;;) {
    const p: Pos = { k: Math.floor(rng() * 8), bk: 16 + Math.floor(rng() * 48), men: men.map((t) => ({ t, sq: Math.floor(rng() * 16) })) };
    if (centre(p.bk) > 4 || !legalStart(p) || p.men.some((m) => dist(m.sq, p.bk) < 2)) continue;
    // Not over at once.
    if (moves(p).some((m) => look(play(p, m)) === "mate")) continue;
    return p;
  }
}

/** The bare king's move: it walks up to a piece if it can, else heads for room and the middle. */
export function defend(p: Pos, rng: Rng): number {
  const near = (s: number) => Math.min(...p.men.map((m) => dist(m.sq, s)));
  const score = (s: number) => (near(s) === 1 ? -3 : 0) - box({ ...p, bk: s }) / 16 + centre(s) + rng() * 0.8;
  return replies(p)
    .map((s) => ({ s, v: score(s) }))
    .sort((a, b) => a.v - b.v)[0].s;
}

// --- checkmate, stalemate or just check? --------------------------------------

export type Verdict = "mate" | "stalemate" | "check";

export const verdictOf = (p: Pos): Verdict | null => (look(p) === "mate" ? "mate" : look(p) === "stalemate" ? "stalemate" : inCheck(p) && look(p) === "fine" ? "check" : null);

/** A position with the bare king to move that is exactly `want`. */
export function sortPuzzle(want: Verdict, men: readonly Heavy[], rng: Rng): Pos {
  const edge = [...Array(64).keys()].filter((s) => F(s) % 7 === 0 || R(s) % 7 === 0);
  for (;;) {
    // The check that isn't mate is on the edge too, so where the king stands gives nothing away.
    const p: Pos = { k: anySquare(rng), bk: pick(edge, rng), men: men.map((t) => ({ t, sq: anySquare(rng) })) };
    const all = [p.k, p.bk, ...p.men.map((m) => m.sq)];
    if (new Set(all).size === all.length && dist(p.k, p.bk) > 1 && verdictOf(p) === want) return p;
  }
}

/** A queen ending with a checkmate to find and a stalemate to fall into. */
export function trapPuzzle(rng: Rng): Pos {
  for (;;) {
    const p = sortPuzzle("check", ["q"], rng);
    // Take back the check: the queen comes from somewhere else, with the bare king standing still.
    const from = pick(moves(p).filter((m) => m.from === p.men[0].sq), rng).to;
    const q: Pos = { ...p, men: [{ t: "q", sq: from }] };
    if (!legalStart(q)) continue;
    const ends = moves(q).map((m) => look(play(q, m)));
    if (ends.includes("mate") && ends.filter((e) => e === "stalemate").length >= 1) return q;
  }
}

/** The eight positions of the sorting game: a fair mix in a mixed-up order, never the same answer three times running. */
export function sortRound(rng: Rng): { p: Pos; answer: Verdict }[] {
  for (;;) {
    const order: Verdict[] = ["mate", "mate", "mate", "stalemate", "stalemate", "stalemate", "check", "check"];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.some((v, i) => i > 1 && v === order[i - 1] && v === order[i - 2])) continue;
    // Stalemate is mostly the queen's doing, so she is the one to look out for.
    return order.map((answer) => ({ answer, p: sortPuzzle(answer, answer === "stalemate" ? ["q"] : pick([["q"], ["r"], ["r", "r"]] as Heavy[][], rng), rng) }));
  }
}

/** The squares around the bare king: guarded, or safe to step to. Off-limits only because of its own square is left out. */
export function around(p: Pos): { guarded: number[]; safe: number[] } {
  const free = new Set(replies(p));
  return { guarded: KING[p.bk].filter((s) => !free.has(s)), safe: [...free] };
}
