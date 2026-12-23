// Is there one fork, pin or skewer here that wins something in two moves? The engine has the
// last word: the trick must be clearly best, and taking what it won must be best too.

import { Chess, type Square } from "chess.js";
import { materialBalance } from "../../src/engine/material.ts";
import type { UciEngine } from "../../src/engine/uci.ts";
import { motifAt, threatens, winsOn, type Motif } from "../../src/tactics/motifs.ts";

export interface Tactic {
  opening: string;
  motif: Motif;
  moves: string;
  answer: string;
  reply: string;
  /** Every second move that takes what the trick won (all as good as the best, within 60 cp). */
  wins: string[];
  /** Pawns' worth won after both moves. */
  gain: number;
}

/** The trick leaves the player clearly better, and beats the next-best move by this much. */
const MIN_AFTER_CP = 120;
const GAP = { usual: 150, pin: 100 };
const SAME_CP = 60;
/** A few wild positions would search for minutes at a fixed depth. */
export const MAX_MS = 5000;
const MIN_GAIN = 2;

export const isTrick = (m: { after: string; to: Square }, linesOnly = false) => {
  const g = new Chess(m.after);
  const f = motifAt(g, m.to);
  return !!f && !(linesOnly && f.motif === "fork") && threatens(g, f);
};

/** Something worth two pawns or more can simply be taken. */
export const somethingFree = (g: Chess) => g.moves({ verbose: true }).some((m) => m.captured && m.captured !== "p" && winsOn(g.fen(), m.to) >= MIN_GAIN);

export async function judge(engine: UciEngine, g: Chess, depth: number, linesOnly = false): Promise<Omit<Tactic, "opening" | "moves"> | null> {
  const me = g.turn();
  if (g.inCheck() || somethingFree(g)) return null;
  const tricks = g.moves({ verbose: true }).filter((m) => (!m.captured || m.captured === "p") && !m.promotion && !m.san.startsWith("O") && !m.san.endsWith("#") && isTrick(m, linesOnly));
  if (!tricks.length) return null;
  const [best, second] = (await engine.analyze(g.fen(), { depth, movetime: MAX_MS, multiPV: 2 })).lines;
  if (!best || !second || best.mate !== null || second.mate !== null || best.cp < MIN_AFTER_CP) return null;
  const m = tricks.find((x) => x.lan === best.uci);
  if (!m) return null;
  const f = motifAt(new Chess(m.after), m.to)!;
  if (best.cp - second.cp < (f.motif === "pin" ? GAP.pin : GAP.usual)) return null;

  const h = new Chess(m.after);
  if (h.isGameOver()) return null;
  const answer = (await engine.analyze(h.fen(), { depth, movetime: MAX_MS, multiPV: 1 })).lines[0];
  if (!answer) return null;
  const r = h.move({ from: answer.uci.slice(0, 2), to: answer.uci.slice(2, 4), promotion: answer.uci[4] });
  if (h.isGameOver()) return null;

  const lines = (await engine.analyze(h.fen(), { depth, movetime: MAX_MS, multiPV: 5 })).lines;
  if (!lines[0] || lines[0].mate !== null) return null;
  const before = materialBalance(g, me);
  const wins: string[] = [];
  let gain = 0;
  for (const l of lines) {
    const w = h.moves({ verbose: true }).find((x) => x.lan === l.uci);
    if (!w?.captured || lines[0].cp - l.cp > SAME_CP) continue;
    // It has to be the trick that wins: the attacked piece falls, or it took the attacker and is taken back.
    const back = r.to === f.by && f.targets.includes(r.from) && w.to === f.by;
    const falls = f.motif === "pin" ? w.to === f.targets[0] : w.from === f.by && w.captured !== "p" && (f.motif === "fork" || f.targets.includes(w.to));
    const net = materialBalance(new Chess(w.after), me) - winsOn(w.after, w.to) - before;
    if ((!back && !falls) || net < MIN_GAIN) continue;
    wins.push(w.san);
    gain = Math.max(gain, net);
  }
  const top = h.moves({ verbose: true }).find((x) => x.lan === lines[0].uci)?.san;
  if (!top || !wins.includes(top)) return null;
  return { motif: f.motif, answer: m.san, reply: r.san, wins, gain };
}
