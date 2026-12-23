// Baked Lichess Opening Explorer trees (sub-1200 players, CC0 data), copied
// from OpeningLab (../chess-openings/public/data/explorer/). Keyed by EPD.
// The bot samples real low-rated moves from them in the opening.

import { epd } from "../chess/position.ts";
import { download } from "../net/download.ts";

/** [uci, games, whiteScorePct] (v2) or [uci, games, whiteWins, draws, blackWins] (v1). */
export type BakedMove = [string, number, number] | [string, number, number, number, number];

export interface ExplorerTree {
  v: number;
  root: string;
  nodes: Record<string, { n: number; m: BakedMove[] }>;
}

export interface ExplorerMove {
  uci: string;
  games: number;
  /** Share of games at this position that went this way (0..1). */
  freq: number;
}

/** Moves played at `fen`, most common first. Empty if the position isn't in the tree. */
export function explorerMoves(tree: ExplorerTree | null, fen: string): ExplorerMove[] {
  const node = tree?.nodes[epd(fen)];
  if (!node || !node.n) return [];
  return node.m.map((m) => ({ uci: m[0], games: m[1], freq: m[1] / node.n })).sort((a, b) => b.games - a.games);
}

const cache = new Map<string, Promise<ExplorerTree | null>>();

/** Browser loader. Missing file → null; the bot then uses the engine only. */
export function loadExplorer(id: string): Promise<ExplorerTree | null> {
  let p = cache.get(id);
  if (!p) {
    p = download(`${import.meta.env.BASE_URL}data/explorer/${id}.json`)
      .then(async (file) => (file ? (JSON.parse(await file.text()) as ExplorerTree) : null))
      .catch(() => null);
    cache.set(id, p);
  }
  return p;
}
