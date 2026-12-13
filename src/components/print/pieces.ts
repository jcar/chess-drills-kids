// chessground's cburnett piece set (the same pictures as the lesson board), as
// data URIs for <image> in our SVG boards. SVG images print reliably; CSS
// background images (how chessground draws pieces) are dropped by many printers.

import css from "@lichess-org/chessground/assets/chessground.cburnett.css?raw";
import type { PieceSymbol } from "chess.js";

const ROLE: Record<string, PieceSymbol> = { pawn: "p", knight: "n", bishop: "b", rook: "r", queen: "q", king: "k" };

/** Reads chessground's piece CSS into "wp", "bk", ... → data URI. */
export function parsePieceImages(text: string): Record<string, string> {
  return Object.fromEntries(
    [...text.matchAll(/piece\.(\w+)\.(white|black)\s*\{\s*background-image:\s*url\('([^']+)'\)/g)].map(([, role, color, uri]) => [`${color[0]}${ROLE[role]}`, uri]),
  );
}

export const PIECE_IMAGES: Record<string, string> = parsePieceImages(css);

/** The brown board's two square colours. */
export const LIGHT_SQUARE = "#f0d9b5";
export const DARK_SQUARE = "#b58863";

/** Arrow colours on look-only boards (darker than the lesson brushes, for paper). */
export const ARROW_COLORS = { emerald: "#059669", gold: "#d97706", crimson: "#e11d48", sapphire: "#2563eb" } as const;
