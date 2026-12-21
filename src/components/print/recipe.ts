// A world's "recipe": the player's moves in order to reach the dream setup, for the
// printable picture card. Uses the plugin's `recipe` move list (from the standard
// start), or else the first node's lead-in + blueprint moves.

import { Chess, type PieceSymbol, type Square } from "chess.js";
import { sanList, START_FEN } from "../../chess/position.ts";
import type { OpeningPlugin, PlayerColor } from "../../plugins/types.ts";

export interface RecipeStep {
  /** 1-based, the player's own move count. */
  n: number;
  san: string;
  piece: PieceSymbol;
  from: Square;
  to: Square;
  /** For castling: the rook's hop, drawn as a second arrow. */
  rook?: { from: Square; to: Square };
  /** The position right after this move. */
  fen: string;
}

/** One small board on the card: a few moves, with only their arrows. */
export interface RecipeStage {
  /** The position after the stage's last move. */
  fen: string;
  steps: RecipeStep[];
  castle: boolean;
}

export interface Recipe {
  /** The final setup. */
  fen: string;
  color: PlayerColor;
  steps: RecipeStep[];
}

export function recipeMoves(plugin: OpeningPlugin): { startFen: string; moves: string[] } {
  if (plugin.recipe) return { startFen: START_FEN, moves: sanList(plugin.recipe) };
  const node = plugin.nodes[0];
  if (!node) return { startFen: START_FEN, moves: [] };
  const lead = plugin.playerColor === "b" && node.leadInOpponentMoveSan ? [node.leadInOpponentMoveSan] : [];
  return { startFen: node.startingFen, moves: [...lead, ...node.blueprintSteps.map((s) => s.moveSan)] };
}

const ROOK_HOP: Record<string, { from: Square; to: Square }> = {
  g1: { from: "h1", to: "f1" },
  c1: { from: "a1", to: "d1" },
  g8: { from: "h8", to: "f8" },
  c8: { from: "a8", to: "d8" },
};

/** Plays the recipe; throws on an illegal move (the contract tests catch it). */
export function buildRecipe(plugin: OpeningPlugin): Recipe {
  const { startFen, moves } = recipeMoves(plugin);
  const game = new Chess(startFen);
  const steps: RecipeStep[] = [];
  for (const san of moves) {
    const m = game.move(san);
    if (m.color !== plugin.playerColor) continue;
    const castle = m.isKingsideCastle() || m.isQueensideCastle();
    steps.push({ n: steps.length + 1, san: m.san, piece: m.piece, from: m.from, to: m.to, fen: game.fen(), ...(castle ? { rook: ROOK_HOP[m.to] } : {}) });
  }
  return { fen: game.fen(), color: plugin.playerColor, steps };
}

/**
 * Split the recipe into small boards so no board gets busy: the first `firstSize`
 * moves, then the rest in chunks of `restSize`, and castling always on its own board.
 */
export function recipeStages(r: Recipe, firstSize = 5, restSize = 5): RecipeStage[] {
  const stages: RecipeStage[] = [];
  let chunk: RecipeStep[] = [];
  const flush = () => {
    if (chunk.length) stages.push({ fen: chunk[chunk.length - 1].fen, steps: chunk, castle: false });
    chunk = [];
  };
  for (const s of r.steps) {
    if (s.rook) {
      flush();
      stages.push({ fen: s.fen, steps: [s], castle: true });
      continue;
    }
    chunk.push(s);
    if (chunk.length >= (stages.length === 0 ? firstSize : restSize)) flush();
  }
  flush();
  return stages;
}
