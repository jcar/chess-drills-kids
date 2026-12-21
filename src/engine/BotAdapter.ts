// Opponents at a learner's strength (SPEC §5). Stockfish can't play below ~1320 Elo with
// UCI_Elo, so it is never used. Instead:
//   1. In the opening: sample real sub-1200 Lichess moves (explorer frequencies),
//      sharpened or loosened per persona, plus the node's branch biases.
//   2. After that: shallow Stockfish MultiPV, softmax over cp + persona bias.
// Personas also like moves that attack a loose player piece, which feeds the
// Threat Check.

import { Chess, type Move } from "chess.js";
import type { OpeningNode, Persona } from "../plugins/types.ts";
import { after, epd } from "../chess/position.ts";
import { explorerMoves, type ExplorerTree } from "./explorer.ts";
import { newDangers } from "./threats.ts";
import type { EngineLike } from "./uci.ts";

export interface PersonaConfig {
  label: string;
  depth: number;
  multiPV: number;
  /** Softmax temperature over engine cp. Higher = wilder. */
  tempCp: number;
  /** Temperature over explorer frequencies (1 = as played, >1 = more variety). */
  explorerTau: number;
  /** Ignore explorer moves rarer than this. */
  minFreq: number;
  /** Style bonus in cp for a candidate move. `cp` is the engine score, or null in the explorer phase. */
  bias: (move: Move, game: Chess, cp: number | null) => number;
  /**
   * Chance per move of leaving a piece hanging when such a move exists. Real K–1
   * opponents do this all the time, and the players need practice taking free pieces.
   */
  hangRate: number;
}

const DEVELOPING = (m: Move) =>
  ((m.piece === "n" || m.piece === "b") && (m.from[1] === "1" || m.from[1] === "8")) || m.san.startsWith("O-O") || (m.piece === "p" && "de".includes(m.from[0]));
const EARLY_SORTIE = (m: Move) => m.piece === "q" || (m.piece === "b" && ["c4", "b5", "b4", "c5", "g5", "g4"].includes(m.to));
/** Scholar's Mate tries: queen to the f7/f2 diagonal squares, bishop to the c4/c5 diagonal. */
const SCHOLAR = (m: Move) => (m.piece === "q" && ["h5", "f3", "h4", "f6"].includes(m.to)) || (m.piece === "b" && ["c4", "c5"].includes(m.to)) || (m.piece === "q" && m.captured === "p" && ["f7", "f2"].includes(m.to));
const FLANK_PUSH = (m: Move) => m.piece === "p" && "abgh".includes(m.from[0]);
/** Does this move newly attack a loose or under-protected enemy piece? */
const ATTACKS_LOOSE = (m: Move, game: Chess) => {
  const g = new Chess(game.fen());
  g.move(m.san);
  return newDangers(game.fen(), g.fen(), m.color === "w" ? "b" : "w").length > 0;
};

export const PERSONAS: Record<Persona, PersonaConfig> = {
  "club-starter": {
    label: "Club Starter",
    depth: 3,
    multiPV: 8,
    tempCp: 90,
    explorerTau: 1,
    minFreq: 0.02,
    bias: (m) => (DEVELOPING(m) ? 35 : 0),
    hangRate: 0.06,
  },
  "queen-rusher": {
    label: "The Queen Rusher",
    depth: 3,
    multiPV: 10,
    tempCp: 70,
    explorerTau: 1.2,
    minFreq: 0.005,
    bias: (m, game, cp) => {
      let b = 0;
      if (game.moveNumber() <= 8 && EARLY_SORTIE(m) && (cp === null || cp > -250)) b += 115;
      if (ATTACKS_LOOSE(m, game)) b += 40;
      return b;
    },
    hangRate: 0.1,
  },
  "pawn-grabber": {
    label: "The Pawn Grabber",
    depth: 2,
    multiPV: 12,
    tempCp: 140,
    explorerTau: 1.4,
    minFreq: 0.003,
    bias: (m, game) => (m.captured ? 50 : 0) + (FLANK_PUSH(m) ? 50 : 0) + (ATTACKS_LOOSE(m, game) ? 40 : 0),
    hangRate: 0.12,
  },
  scholastic: {
    label: "Scholastic Rival",
    depth: 2,
    multiPV: 12,
    tempCp: 120,
    explorerTau: 1.3,
    minFreq: 0.004,
    bias: (m, game, cp) => {
      let b = 0;
      if (game.moveNumber() <= 6 && SCHOLAR(m) && (cp === null || cp > -300)) b += 140;
      if (m.captured) b += 40;
      if (ATTACKS_LOOSE(m, game)) b += 30;
      return b;
    },
    hangRate: 0.22,
  },
  "tournament-challenger": {
    label: "Tournament Challenger",
    depth: 5,
    multiPV: 4,
    tempCp: 40,
    explorerTau: 0.6,
    minFreq: 0.03,
    bias: () => 0,
    hangRate: 0,
  },
};

/** Value of the bot piece a move leaves newly hanging (0 if none). Kings and mates never count. */
export function hangValue(game: Chess, m: Move): number {
  const g = new Chess(game.fen());
  g.move(m.san);
  if (g.isGameOver()) return 0;
  const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const mine = m.color;
  return Math.max(0, ...newDangers(game.fen(), g.fen(), mine).map((d) => VALUE[d.piece] ?? 0));
}

export interface BotChoice {
  uci: string;
  san: string;
  source: "explorer" | "engine" | "random";
}

export interface ChooseArgs {
  fen: string;
  persona: Persona;
  engine?: EngineLike;
  explorer?: ExplorerTree | null;
  node?: OpeningNode;
  rng?: () => number;
  /** From the player's level: softmax temperature multiplier (higher = weaker). */
  tempScale?: number;
  /** From the player's level: added to the persona's hang rate. */
  hangBonus?: number;
  /** From the player's level: the hang rate is then multiplied by this. */
  hangScale?: number;
  /** From the player's level: added to the persona's search depth. */
  depthBonus?: number;
}

/** Minimum games at a position before the explorer is trusted. */
const MIN_GAMES = 50;

/** Index into `weights` chosen with probability proportional to weight. */
export function sampleIndex(weights: number[], rand: number): number {
  const total = weights.reduce((s, w) => s + w, 0);
  if (!(total > 0)) return 0;
  let r = rand * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** SAN → bonus cp at this exact position, from the node's branch biases. */
export function branchBonuses(node: OpeningNode | undefined, fen: string): Record<string, number> {
  const key = epd(fen);
  for (const b of node?.opponentBranchBiases ?? []) {
    if (epd(after(b.at, node!.startingFen)) === key) return b.bonusesCp;
  }
  return {};
}

export async function chooseBotMove({ fen, persona, engine, explorer, node, rng = Math.random, tempScale = 1, hangBonus = 0, hangScale = 1, depthBonus = 0 }: ChooseArgs): Promise<BotChoice | null> {
  const game = new Chess(fen);
  if (game.isGameOver()) return null;
  const base = PERSONAS[persona];
  const cfg = { ...base, tempCp: base.tempCp * tempScale, depth: base.depth + depthBonus };
  const legal = game.moves({ verbose: true });
  // 0) Sometimes leave a piece hanging, like a real young opponent. Prefer minor pieces
  // (the classic free knight or bishop), and never in the first two moves.
  const hangRate = base.hangRate > 0 ? (base.hangRate + hangBonus) * hangScale : 0;
  if (hangRate > 0 && game.moveNumber() > 2 && rng() < hangRate) {
    const hangs = legal.map((m) => ({ m, v: hangValue(game, m) })).filter((h) => h.v >= 3 && h.v <= 5);
    if (hangs.length) {
      const pick = hangs[Math.floor(rng() * hangs.length)].m;
      return { uci: pick.lan, san: pick.san, source: "random" };
    }
  }
  const bySan = new Map(legal.map((m) => [m.san, m]));
  const byUci = new Map(legal.map((m) => [m.lan, m]));
  const branch = branchBonuses(node, fen);

  // 1) Real low-rated moves from the explorer.
  const book = explorerMoves(explorer ?? null, fen);
  const total = book.reduce((n, m) => n + m.games, 0);
  if (total >= MIN_GAMES) {
    const cands = book.filter((m) => m.freq >= cfg.minFreq && byUci.has(m.uci)).map((m) => ({ move: byUci.get(m.uci)!, freq: m.freq }));
    // A node's branch must be reachable even if sub-1200 players rarely choose it.
    for (const san of Object.keys(branch)) {
      const mv = bySan.get(san);
      if (mv && !cands.some((c) => c.move.san === san)) cands.push({ move: mv, freq: 0.05 });
    }
    if (cands.length) {
      const weights = cands.map((c) => Math.pow(c.freq, 1 / cfg.explorerTau) * Math.exp(((branch[c.move.san] ?? 0) + cfg.bias(c.move, game, null)) / cfg.tempCp));
      const pick = cands[sampleIndex(weights, rng())].move;
      return { uci: pick.lan, san: pick.san, source: "explorer" };
    }
  }

  // 2) Shallow engine candidates, softmax with style.
  if (engine) {
    const a = await engine.analyze(fen, { depth: cfg.depth, multiPV: cfg.multiPV, priority: "move" });
    const cands = a.lines.filter((l) => byUci.has(l.uci)).map((l) => ({ move: byUci.get(l.uci)!, cp: l.cp }));
    // A node's branch must stay reachable even when the shallow search drops it from the list.
    for (const san of Object.keys(branch)) {
      const mv = bySan.get(san);
      if (!mv || cands.some((c) => c.move.san === san)) continue;
      const b = await engine.analyze(fen, { depth: cfg.depth, multiPV: 1, searchMoves: [mv.lan], priority: "move" });
      if (b.lines[0]) cands.push({ move: mv, cp: b.lines[0].cp });
    }
    if (cands.length) {
      const adj = cands.map((c) => c.cp + (branch[c.move.san] ?? 0) + cfg.bias(c.move, game, c.cp));
      const top = Math.max(...adj);
      const weights = adj.map((v) => Math.exp((v - top) / cfg.tempCp));
      const pick = cands[sampleIndex(weights, rng())].move;
      return { uci: pick.lan, san: pick.san, source: "engine" };
    }
  }

  // 3) Never stuck.
  const mv = legal[Math.floor(rng() * legal.length)];
  return { uci: mv.lan, san: mv.san, source: "random" };
}
