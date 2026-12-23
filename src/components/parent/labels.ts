// Words for the settings area (whoever is there can read; no voice needed).

import { LEVELS, type Level, type LevelConfig } from "../../game/levels.ts";
import type { MissKind } from "../../store/useProfileStore.ts";

export const MISS_LABEL: Record<MissKind, string> = {
  blunder: "Blunder",
  "missed-recapture": "Didn't take back",
  "missed-gift": "Missed free piece",
  "missed-mate": "Missed checkmate",
  threat: "Missed threat",
  slip: "Better move there",
};

export const MISS_TONE: Record<MissKind, string> = {
  blunder: "bg-rose-600",
  "missed-recapture": "bg-orange-600",
  "missed-gift": "bg-amber-600",
  "missed-mate": "bg-violet-600",
  threat: "bg-sky-700",
  slip: "bg-slate-600",
};

/** One line per level, built from the level's settings so it can't drift. */
export function levelBlurb(cfg: LevelConfig): string {
  const text = [
    cfg.guidedExtra ? `${cfg.guidedExtra} extra guided moves` : "no extra guided moves",
    cfg.threatAlwaysUntil > 0 ? `Threat Check always on until ${cfg.threatAlwaysUntil} spots in a row` : "Threat Check only now and then",
    `${cfg.takeBacks} take-back${cfg.takeBacks === 1 ? "" : "s"} per boss game`,
    cfg.touchMove ? "touch-move" : "no touch-move",
    cfg.botDepthBonus > 0 ? "a tougher bot" : cfg.botTempScale > 1 || cfg.botHangBonus > 0 ? "a gentler bot" : "a full-strength bot",
    ...(cfg.autoClue === "never" ? ["clues only when asked for"] : []),
    ...(cfg.captions ? ["the coach's words as text"] : []),
    ...(cfg.notation ? ["notation and book names"] : []),
  ].join(", ");
  return text[0].toUpperCase() + text.slice(1);
}

export const LEVEL_ORDER = Object.keys(LEVELS) as Level[];

/** "2026-12-13T…" → "Dec 13". */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
