// One picture per belt goal, so a pre-reader can tell them apart.
import { CalendarDays, ChessKing, Crown, Eye, Gift, Grid3x3, History, LightbulbOff, Map, ShieldCheck, type LucideIcon } from "lucide-react";
import type { GoalKind } from "../../game/belts.ts";

export const GOAL_ICON: Record<GoalKind, { icon: LucideIcon; color: string }> = {
  lessons: { icon: Map, color: "text-emerald-300" },
  threats: { icon: Eye, color: "text-rose-300" },
  free: { icon: Gift, color: "text-amber-300" },
  mates: { icon: ChessKing, color: "text-fuchsia-300" },
  cleanBoss: { icon: ShieldCheck, color: "text-sky-300" },
  soloBoss: { icon: LightbulbOff, color: "text-yellow-200" },
  realBoard: { icon: Grid3x3, color: "text-lime-300" },
  comebacks: { icon: History, color: "text-violet-300" },
  bossCrowns: { icon: Crown, color: "text-slate-200" },
  goldCrowns: { icon: Crown, color: "text-amber-300" },
  playDays: { icon: CalendarDays, color: "text-cyan-300" },
};
