// Belts (SPEC §12, round 3): earned by skill the app has seen, never by time
// alone. Each belt has 3–4 picture goals; every number comes from real play
// (Profile.stats), so a belt means "you can do this now". Pure: unit-tested.
//
// Pacing: Yellow inside the first session or two, then roughly one belt every
// one to two weeks of ~10-minute days. Black is a long, real goal.

import type { Profile, ProfileStats } from "../store/useProfileStore.ts";

export type GoalKind =
  /** Lessons finished (any world). */
  | "lessons"
  /** Pieces in danger spotted (Threat Check). */
  | "threats"
  /** Free pieces taken when one was there (lessons + Free-Piece Hunt). */
  | "free"
  /** Checkmates found (lessons + Mate in One). */
  | "mates"
  /** Boss games with 2+ stars and no serious mistake. */
  | "cleanBoss"
  /** Boss games with 2+ stars and no clue used. */
  | "soloBoss"
  /** Real-board walkthroughs finished. */
  | "realBoard"
  /** Old mistakes beaten ("you used to miss this"). */
  | "comebacks"
  /** World bosses beaten with a silver crown or better. */
  | "bossCrowns"
  /** World bosses with a gold crown. */
  | "goldCrowns"
  /** Days played (only ever counts up). */
  | "playDays";

export interface Goal {
  kind: GoalKind;
  n: number;
}

export type BeltId = "white" | "yellow" | "orange" | "green" | "blue" | "purple" | "brown" | "black";

export interface Belt {
  id: BeltId;
  /** CSS colour of the belt picture. */
  color: string;
  /** Goals to earn this belt (white has none: everyone starts there). */
  goals: Goal[];
}

export const BELTS: Belt[] = [
  { id: "white", color: "#f8fafc", goals: [] },
  { id: "yellow", color: "#facc15", goals: [{ kind: "lessons", n: 1 }, { kind: "threats", n: 3 }, { kind: "free", n: 2 }] },
  { id: "orange", color: "#fb923c", goals: [{ kind: "lessons", n: 3 }, { kind: "mates", n: 3 }, { kind: "realBoard", n: 1 }, { kind: "playDays", n: 3 }] },
  { id: "green", color: "#22c55e", goals: [{ kind: "lessons", n: 5 }, { kind: "cleanBoss", n: 1 }, { kind: "free", n: 10 }, { kind: "comebacks", n: 1 }] },
  { id: "blue", color: "#3b82f6", goals: [{ kind: "bossCrowns", n: 1 }, { kind: "soloBoss", n: 1 }, { kind: "mates", n: 10 }, { kind: "playDays", n: 10 }] },
  { id: "purple", color: "#a855f7", goals: [{ kind: "lessons", n: 9 }, { kind: "cleanBoss", n: 3 }, { kind: "comebacks", n: 5 }, { kind: "threats", n: 30 }] },
  { id: "brown", color: "#92400e", goals: [{ kind: "bossCrowns", n: 2 }, { kind: "soloBoss", n: 3 }, { kind: "free", n: 30 }, { kind: "mates", n: 25 }] },
  { id: "black", color: "#0f172a", goals: [{ kind: "goldCrowns", n: 2 }, { kind: "soloBoss", n: 8 }, { kind: "comebacks", n: 15 }, { kind: "playDays", n: 30 }] },
];

export const beltIndex = (id: string) => Math.max(0, BELTS.findIndex((b) => b.id === id));

/** Boss node ids are passed in so this stays free of the plugin registry. */
export function goalCount(kind: GoalKind, p: Profile, bossNodeIds: string[]): number {
  const s: ProfileStats = p.stats;
  switch (kind) {
    case "lessons":
      return Object.values(p.nodes).filter((n) => n.completed).length;
    case "bossCrowns":
      return bossNodeIds.filter((id) => ["silver", "gold"].includes(p.nodes[id]?.crown ?? "none")).length;
    case "goldCrowns":
      return bossNodeIds.filter((id) => p.nodes[id]?.crown === "gold").length;
    case "playDays":
      return s.playDays;
    default:
      return s[kind];
  }
}

export interface GoalProgress extends Goal {
  have: number;
  done: boolean;
}

/** The next belt and how far along each of its goals is; null at black. */
export function nextBeltProgress(p: Profile, bossNodeIds: string[]): { belt: Belt; goals: GoalProgress[] } | null {
  const belt = BELTS[beltIndex(p.belt) + 1];
  if (!belt) return null;
  return {
    belt,
    goals: belt.goals.map((g) => {
      const have = Math.min(g.n, goalCount(g.kind, p, bossNodeIds));
      return { ...g, have, done: have >= g.n };
    }),
  };
}

/** Where a belt stands for this player: worn before, worn now, the one being worked on, or further off. */
export type BeltState = "earned" | "current" | "next" | "later";

export interface BeltProgress {
  belt: Belt;
  state: BeltState;
  goals: GoalProgress[];
  /** Goals finished (all of them for a belt already earned). */
  done: number;
  /** When it was earned, if the app saw that (white, and belts from a restored backup, have no date). */
  earnedAt: string | null;
}

/**
 * Any belt, for the belt screen: its goals and how far along each is. A belt already
 * earned shows every goal as done; a later belt shows what already counts toward it.
 */
export function beltProgress(p: Profile, id: BeltId, bossNodeIds: string[]): BeltProgress {
  const i = beltIndex(id);
  const now = beltIndex(p.belt);
  const state: BeltState = i < now ? "earned" : i === now ? "current" : i === now + 1 ? "next" : "later";
  const belt = BELTS[i];
  const goals = belt.goals.map((g) => {
    const have = i <= now ? g.n : Math.min(g.n, goalCount(g.kind, p, bossNodeIds));
    return { ...g, have, done: have >= g.n };
  });
  return { belt, state, goals, done: goals.filter((g) => g.done).length, earnedAt: p.beltHistory.find((h) => h.id === id)?.at ?? null };
}

/** The belt this profile has now earned (may skip ahead if a parent restored a backup). */
export function earnedBelt(p: Profile, bossNodeIds: string[]): BeltId {
  let i = beltIndex(p.belt);
  while (BELTS[i + 1] && BELTS[i + 1].goals.every((g) => goalCount(g.kind, p, bossNodeIds) >= g.n)) i++;
  return BELTS[i].id;
}

/** Does the next belt ask for a no-clue boss win? Then the coach issues the solo challenge. */
export function soloChallengeOn(p: Profile, bossNodeIds: string[]): boolean {
  const next = nextBeltProgress(p, bossNodeIds);
  return !!next?.goals.some((g) => g.kind === "soloBoss" && !g.done);
}
