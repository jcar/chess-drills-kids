// A small belt picture (a knot with two tails) in the belt's colour.
import { BELTS, type BeltId } from "../../game/belts.ts";

export function BeltKnot({ belt, size = 40 }: { belt: BeltId; size?: number }) {
  const color = BELTS.find((b) => b.id === belt)?.color ?? "#f8fafc";
  // The black belt gets a light edge, or it vanishes into the dark screens.
  const edge = belt === "black" ? "#94a3b8" : "#0f172a";
  return (
    <svg width={size} height={size * 0.75} viewBox="0 0 40 30" aria-hidden className="shrink-0 drop-shadow">
      <rect x="1" y="8" width="38" height="7" rx="2" fill={color} stroke={edge} strokeWidth="1.2" />
      <path d="M17 13 L11 28 L16 28 L20 16 Z" fill={color} stroke={edge} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M23 13 L29 28 L24 28 L20 16 Z" fill={color} stroke={edge} strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="15.5" y="6" width="9" height="11" rx="2.5" fill={color} stroke={edge} strokeWidth="1.2" />
    </svg>
  );
}
