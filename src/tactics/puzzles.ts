// "Tactics": lessons on forks, pins and skewers (SPEC §12, round 13). Every puzzle is two
// moves long: play the trick, then take what it won. The positions come from the
// openings (scripts/gen-tactics.ts), so a player meets only the ones they play.

import { Chess, type Color, type Square } from "chess.js";
import { replay, sanList, START_FEN, uciOf } from "../chess/position.ts";
import data from "../generated/tactics.json";
import { TACTICS } from "../lines/tactics.ts";
import type { VoiceLine } from "../plugins/types.ts";
import { motifAt, type Found, type Motif } from "./motifs.ts";

export interface TacticPuzzle {
  opening: string;
  motif: Motif;
  /** From the start of the game; the last move is the opponent's mistake. */
  moves: string;
  /** The trick. */
  answer: string;
  /** The opponent's best try. */
  reply: string;
  /** The second moves that take what was won. */
  wins: string[];
}

export const TACTIC_PUZZLES = data.puzzles as TacticPuzzle[];

export interface TacticLesson {
  /** Progress is saved under this in Profile.nodes, next to the opening lessons. */
  id: string;
  title: string;
  kind: Motif | "boss";
}

export const TACTIC_WORLD = { id: "tactics", title: "Tactics", intro: TACTICS.title };

export const TACTIC_LESSONS: TacticLesson[] = [
  { id: "tactics.fork", title: "Forks", kind: "fork" },
  { id: "tactics.pin", title: "Pins", kind: "pin" },
  { id: "tactics.skewer", title: "Skewers", kind: "skewer" },
  { id: "tactics.boss", title: "Tactics Boss", kind: "boss" },
];

export const findTacticLesson = (id: string) => TACTIC_LESSONS.find((l) => l.id === id);

const MOTIFS: Motif[] = ["fork", "pin", "skewer"];
/** Puzzles in one lesson. */
export const PER_LESSON = 6;

export interface Step {
  fen: string;
  last: [Square, Square];
  /** Moves that are right here; the first is the one the clue shows. */
  right: string[];
}

export interface PuzzleSteps {
  me: Color;
  trick: Step;
  take: Step;
  /** The board right after the trick, and what the trick does there. */
  after: { fen: string; last: [Square, Square]; found: Found };
  /** The opponent answered by taking the piece that played the trick. */
  tookIt: boolean;
}

export function stepsOf(p: TacticPuzzle): PuzzleSteps {
  const last = replay(START_FEN, sanList(p.moves)).at(-1)!;
  const g = new Chess(last.after);
  const me = g.turn();
  const m = g.move(p.answer);
  const after = { fen: g.fen(), last: [m.from, m.to] as [Square, Square], found: motifAt(g, m.to)! };
  const r = g.move(p.reply);
  return {
    me,
    trick: { fen: last.after, last: [last.from, last.to], right: [uciOf(m)] },
    after,
    take: { fen: g.fen(), last: [r.from, r.to], right: p.wins.map((san) => uciOf(new Chess(g.fen()).move(san))) },
    tookIt: r.to === m.to,
  };
}

/** What the coach says when the last move takes something. */
export function wonLine(fen: string, uci: string): VoiceLine {
  const t = new Chess(fen).get(uci.slice(2, 4) as Square)?.type;
  return t === "q" ? TACTICS.won.q : t === "r" ? TACTICS.won.r : TACTICS.won.minor;
}

/** A clean example of its kind: the opponent runs, and the piece the coach talked about falls. */
function isExample(p: TacticPuzzle): boolean {
  const s = stepsOf(p);
  const to = s.take.right[0].slice(2, 4);
  if (s.tookIt) return false;
  return p.motif === "fork" ? s.after.found.targets.includes(to as Square) : to === s.after.found.targets[p.motif === "pin" ? 0 : 1];
}

/**
 * One kind of puzzle for the openings this player sees, in turn (one from each opening,
 * easiest first). Openings that are put away only help out when there are too few.
 */
function deck(motif: Motif, openings: string[]): { example: TacticPuzzle; rest: TacticPuzzle[] } {
  const all = TACTIC_PUZZLES.filter((p) => p.motif === motif);
  const inTurn = (ids: string[]) => {
    const piles = ids.map((id) => all.filter((p) => p.opening === id));
    const out: TacticPuzzle[] = [];
    for (let i = 0; piles.some((x) => x.length > i); i++) for (const x of piles) if (x[i]) out.push(x[i]);
    return out;
  };
  const mine = inTurn(openings);
  const list = mine.length > PER_LESSON ? mine : [...mine, ...inTurn([...new Set(all.map((p) => p.opening))].filter((id) => !openings.includes(id)))];
  const example = list.find(isExample) ?? list[0];
  return { example, rest: list.filter((p) => p !== example) };
}

const from = <T>(list: T[], start: number, n: number): T[] => Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(start + i) % list.length]);

/** The puzzles for one go at a lesson. `plays` is how often it was finished before, so each go brings new ones. */
export function planLesson(lesson: TacticLesson, openings: string[], plays: number, rng: () => number): { example: TacticPuzzle | null; puzzles: TacticPuzzle[] } {
  if (lesson.kind !== "boss") {
    const d = deck(lesson.kind, openings);
    return { example: d.example, puzzles: from(d.rest, plays * PER_LESSON, PER_LESSON) };
  }
  // The boss: two of each kind, from the hard end, in any order.
  const each = PER_LESSON / MOTIFS.length;
  const puzzles = MOTIFS.flatMap((m) => from(deck(m, openings).rest.reverse(), plays * each, each));
  return { example: null, puzzles: puzzles.map((p) => ({ p, k: rng() })).sort((a, b) => a.k - b.k).map((x) => x.p) };
}

/** Stars for `clean` puzzles solved first time with no clue. */
export const starsFor = (clean: number): 1 | 2 | 3 => (clean >= PER_LESSON - 1 ? 3 : clean >= PER_LESSON / 2 ? 2 : 1);
