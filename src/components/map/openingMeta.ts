// How an opening is labelled and drawn wherever it is listed (home, parent area).

import { Castle, Crown, Shield, Star, Swords, type LucideIcon } from "lucide-react";
import type { OpeningPlugin } from "../../plugins/types.ts";

/** Shown until an opening's badge art exists. */
export const FALLBACK_ICONS: Record<OpeningPlugin["fallbackIcon"], LucideIcon> = { castle: Castle, shield: Shield, swords: Swords, crown: Crown, star: Star };

export const SIDE_LABEL: Record<OpeningPlugin["repertoireSlot"], string> = {
  "white-main": "White",
  "black-vs-e4": "Black vs e4",
  "black-vs-d4": "Black vs d4",
  bonus: "Bonus",
};

export const ACCENT_BG: Record<OpeningPlugin["accentTheme"], string> = { emerald: "bg-emerald-500", amber: "bg-amber-500", sapphire: "bg-blue-500", crimson: "bg-rose-600" };
