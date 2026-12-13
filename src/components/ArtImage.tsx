// Pre-built art from the Gemini pipeline (public/art, listed in src/generated/art.json).
// Shows the fallback when an image wasn't built, so the app never depends on art.

import type { ReactNode } from "react";
import ART from "../generated/art.json";

type ArtIndex = Record<string, { w: number; h: number; widths: number[] }>;
const INDEX = ART as ArtIndex;

/** `size` is the displayed width in CSS px; the srcset lets retina iPads pick the sharper file. */
export function ArtImage({ name, size, fallback, className = "", alt = "" }: { name: string; size: number; fallback: ReactNode; className?: string; alt?: string }) {
  const a = INDEX[name];
  if (!a) return <>{fallback}</>;
  const url = (w: number) => `${import.meta.env.BASE_URL}art/${name}-${w}.webp`;
  const srcSet = a.widths.map((w) => `${url(w)} ${w}w`).join(", ");
  return <img src={url(a.widths[0])} srcSet={srcSet} sizes={`${size}px`} width={size} height={size} alt={alt} draggable={false} className={`object-contain select-none ${className}`} style={{ width: size, height: size }} />;
}
