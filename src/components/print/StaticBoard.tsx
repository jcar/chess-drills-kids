// A look-only board drawn as one SVG: brown squares, chessground's cburnett
// pieces, arrows, and big circled numbers. Pure SVG scales to any size and
// prints exactly as shown (chessground lays pieces out in pixels and draws them
// as CSS backgrounds, which don't survive printing).

import { Chess, type Square } from "chess.js";
import type { PlayerColor } from "../../plugins/types.ts";
import { ARROW_COLORS, DARK_SQUARE, LIGHT_SQUARE, PIECE_IMAGES } from "./pieces.ts";

export interface BoardArrow {
  from: Square;
  to: Square;
  color: keyof typeof ARROW_COLORS;
  /** Big circled number in the corner of the arrow's target square. */
  label?: number;
  /** Thinner and dashed (e.g. the rook's hop when castling). */
  minor?: boolean;
}

function xy(sq: Square, orientation: PlayerColor): [number, number] {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  return orientation === "w" ? [f, 7 - r] : [7 - f, r];
}

export function StaticBoard({ fen, orientation, arrows = [], testId, title }: { fen: string; orientation: PlayerColor; arrows?: BoardArrow[]; testId?: string; title?: string }) {
  const board = new Chess(fen).board();
  const labelSpots = new Map<string, number>();
  return (
    <svg viewBox="0 0 8 8" className="static-board block aspect-square w-full rounded-lg shadow-xl" data-testid={testId} data-fen={fen} role="img" aria-label={title ?? "chess position"}>
      <defs>
        {Object.entries(ARROW_COLORS).map(([name, c]) => (
          <marker key={name} id={`sb-head-${name}`} markerWidth="3" markerHeight="3" refX="1.2" refY="1.5" orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L3,1.5 L0,3 z" fill={c} />
          </marker>
        ))}
      </defs>
      {Array.from({ length: 64 }, (_, i) => {
        const x = i % 8;
        const y = Math.floor(i / 8);
        return <rect key={i} x={x} y={y} width={1.01} height={1.01} fill={(x + y) % 2 ? DARK_SQUARE : LIGHT_SQUARE} />;
      })}
      {board.flat().map((p) => {
        if (!p) return null;
        const [x, y] = xy(p.square, orientation);
        return <image key={p.square} href={PIECE_IMAGES[p.color + p.type]} x={x} y={y} width={1} height={1} data-piece={p.color + p.type} />;
      })}
      {arrows.map((a, i) => {
        const [x1, y1] = xy(a.from, orientation).map((v) => v + 0.5);
        const [x2, y2] = xy(a.to, orientation).map((v) => v + 0.5);
        const len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const w = a.minor ? 0.09 : 0.15;
        // Stop short so the head sits inside the target square.
        const tip = 0.15 + 1.8 * w;
        return (
          <line
            key={`l${i}`}
            x1={x1}
            y1={y1}
            x2={x2 - ((x2 - x1) / len) * tip}
            y2={y2 - ((y2 - y1) / len) * tip}
            stroke={ARROW_COLORS[a.color]}
            strokeWidth={w}
            strokeLinecap="round"
            strokeDasharray={a.minor ? "0.16 0.14" : undefined}
            opacity={0.9}
            markerEnd={`url(#sb-head-${a.color})`}
            data-arrow={`${a.from}${a.to}`}
          />
        );
      })}
      {arrows.map((a, i) => {
        if (a.label == null) return null;
        // In the target square's corner, so the piece that landed there stays visible.
        const [cx, y] = xy(a.to, orientation).map((v) => v + 0.26);
        const seen = labelSpots.get(a.to) ?? 0;
        labelSpots.set(a.to, seen + 1);
        const x = cx + seen * 0.48;
        return (
          <g key={`n${i}`} data-label={a.label}>
            <circle cx={x} cy={y} r={0.25} fill={ARROW_COLORS[a.color]} stroke="#fff" strokeWidth={0.05} />
            <text x={x} y={y + 0.012} textAnchor="middle" dominantBaseline="central" fontSize={0.34} fontWeight={900} fill="#fff" fontFamily="system-ui, sans-serif">
              {a.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
