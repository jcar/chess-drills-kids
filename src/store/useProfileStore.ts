// Kid profiles and progress, on this device only. Names are typed in by a
// parent; nothing here ever leaves the iPad. Milestone 1 uses one profile; the
// two-kid switcher, crests, FSRS cards and backup arrive in Milestone 4.

import type { OpeningPlugin } from "../plugins/types.ts";
import { createLocalStore, useLocalStore } from "./localStore.ts";

export type Crown = "none" | "bronze" | "silver" | "gold";

export interface NodeProgress {
  completed: boolean;
  bestStars: number;
  crown: Crown;
  plays: number;
}

export interface Profile {
  id: string;
  name: string;
  xp: number;
  nodes: Record<string, NodeProgress>;
  /** Threat Check spots in a row (it fades as this grows). */
  threatStreak: number;
}

export interface ProfilesState {
  v: 1;
  activeId: string;
  profiles: Profile[];
}

const firstProfile: Profile = { id: "p1", name: "Player 1", xp: 0, nodes: {}, threatStreak: 0 };

export const profilesStore = createLocalStore<ProfilesState>("oq:profiles", { v: 1, activeId: "p1", profiles: [firstProfile] });

export function useActiveProfile(): Profile {
  const s = useLocalStore(profilesStore);
  return s.profiles.find((p) => p.id === s.activeId) ?? s.profiles[0];
}

function updateActive(fn: (p: Profile) => Profile) {
  profilesStore.update((s) => ({ ...s, profiles: s.profiles.map((p) => (p.id === s.activeId ? fn(p) : p)) }));
}

export function addXp(n: number) {
  updateActive((p) => ({ ...p, xp: p.xp + n }));
}

export function recordThreatSpot(correctFirstTry: boolean) {
  updateActive((p) => ({ ...p, threatStreak: correctFirstTry ? p.threatStreak + 1 : 0 }));
}

const CROWN_RANK: Crown[] = ["none", "bronze", "silver", "gold"];

/** Finish a node: Bronze for completing; Gold for 3 stars against the toughest boss. Silver arrives with multi-branch recall (M3). */
export function recordNodeResult(nodeId: string, stars: number, beatToughestBoss: boolean) {
  updateActive((p) => {
    const prev = p.nodes[nodeId] ?? { completed: false, bestStars: 0, crown: "none" as Crown, plays: 0 };
    const earned: Crown = stars === 3 && beatToughestBoss ? "gold" : "bronze";
    const crown = CROWN_RANK.indexOf(earned) > CROWN_RANK.indexOf(prev.crown) ? earned : prev.crown;
    return { ...p, nodes: { ...p.nodes, [nodeId]: { completed: true, bestStars: Math.max(prev.bestStars, stars), crown, plays: prev.plays + 1 } } };
  });
}

/** Every world's first node is open from day 1; later nodes open in order within a world. */
export function isNodeUnlocked(plugin: OpeningPlugin, index: number, profile: Profile): boolean {
  if (index === 0) return true;
  return !!profile.nodes[plugin.nodes[index - 1].id]?.completed;
}
