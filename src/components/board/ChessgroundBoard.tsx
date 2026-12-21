// The touch board: @lichess-org/chessground with tap-then-tap AND drag, legal
// destinations from chess.js, our four teaching brushes, and an optional
// "tap a square" mode for the Threat Check (a big invisible grid over the board).

import { Chessground } from "@lichess-org/chessground";
import type { Api } from "@lichess-org/chessground/api";
import type { Config } from "@lichess-org/chessground/config";
import type { DrawShape } from "@lichess-org/chessground/draw";
import type { Key } from "@lichess-org/chessground/types";
import "@lichess-org/chessground/assets/chessground.base.css";
import "@lichess-org/chessground/assets/chessground.brown.css";
import "@lichess-org/chessground/assets/chessground.cburnett.css";
import type { Square } from "chess.js";
import { useEffect, useRef } from "react";
import type { DrawableShape, PlayerColor } from "../../plugins/types.ts";
import { useLevelConfig } from "../../store/useProfileStore.ts";

const BRUSH_COLORS = { emerald: "#10b981", gold: "#f59e0b", crimson: "#e11d48", sapphire: "#3b82f6", ghost: "#e11d48" } as const;

const BRUSHES = Object.fromEntries(
  Object.entries(BRUSH_COLORS).map(([name, color]) => [name, { key: name.slice(0, 2), color, opacity: name === "ghost" ? 0.35 : 0.9, lineWidth: 12 }]),
);

export interface ChessgroundBoardProps {
  fen: string;
  orientation: PlayerColor;
  turnColor: PlayerColor;
  /** Which side the player may move now, or null to lock the board. */
  movableColor: PlayerColor | null;
  dests: Map<Square, Square[]>;
  lastMove?: [Square, Square];
  check?: boolean;
  shapes?: DrawableShape[];
  onMove?: (from: Square, to: Square) => void;
  /** A square was selected (tap or start of a drag). Used for touch-move. */
  onSelect?: (sq: Square) => void;
  /** When set, the board takes square taps instead of moves (Threat Check). */
  onSquareTap?: (sq: Square) => void;
}

const toCg = (c: PlayerColor) => (c === "w" ? "white" : "black");

export function ChessgroundBoard(props: ChessgroundBoardProps) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  // Files and ranks along the edges, for levels with notation (Advanced).
  const coordinates = useLevelConfig().notation;
  const onMove = useRef(props.onMove);
  const onSelect = useRef(props.onSelect);
  useEffect(() => {
    onMove.current = props.onMove;
    onSelect.current = props.onSelect;
  });

  useEffect(() => {
    if (!el.current) return;
    api.current = Chessground(el.current, {
      coordinates,
      animation: { enabled: true, duration: 220 },
      highlight: { lastMove: true, check: true },
      movable: { free: false, showDests: true, events: { after: (o, d) => onMove.current?.(o as Square, d as Square) } },
      premovable: { enabled: false },
      draggable: { enabled: true, showGhost: true },
      selectable: { enabled: true },
      drawable: { enabled: false, visible: true, brushes: BRUSHES as never },
      events: { select: (key) => onSelect.current?.(key as Square) },
    });
    return () => api.current?.destroy();
    // The board is rebuilt if the setting changes; the effects below then fill it in again.
  }, [coordinates]);

  useEffect(() => {
    const cfg: Config = {
      fen: props.fen,
      orientation: toCg(props.orientation),
      turnColor: toCg(props.turnColor),
      lastMove: props.lastMove as Key[] | undefined,
      check: props.check,
      movable: {
        color: props.movableColor && !props.onSquareTap ? toCg(props.movableColor) : undefined,
        dests: props.dests as Map<Key, Key[]>,
      },
    };
    api.current?.set(cfg);
  }, [props.fen, props.orientation, props.turnColor, props.movableColor, props.dests, props.lastMove, props.check, props.onSquareTap, coordinates]);

  useEffect(() => {
    const shapes: DrawShape[] = (props.shapes ?? []).map((s) => ({ orig: s.orig as Key, dest: s.dest as Key | undefined, brush: s.brush }));
    api.current?.setAutoShapes(shapes);
  }, [props.shapes, coordinates]);

  const files = props.orientation === "w" ? "abcdefgh" : "hgfedcba";
  const ranks = props.orientation === "w" ? "87654321" : "12345678";

  return (
    <div className="board-wrap relative aspect-square w-full">
      <div ref={el} className="absolute inset-0" style={{ width: "100%", height: "100%" }} />
      {props.onSquareTap && (
        <div className="absolute inset-0 z-10 grid grid-cols-8 grid-rows-8" data-testid="tap-grid">
          {[...ranks].flatMap((r) =>
            [...files].map((f) => (
              <button
                key={f + r}
                aria-label={`square ${f}${r}`}
                data-square={f + r}
                className="h-full w-full bg-transparent active:bg-white/20"
                onClick={() => props.onSquareTap?.((f + r) as Square)}
              />
            )),
          )}
        </div>
      )}
    </div>
  );
}
