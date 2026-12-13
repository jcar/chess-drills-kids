// Kid profiles and progress, on this device only. Names are typed in by a
// parent; nothing here ever leaves the iPad except a backup file the parent
// saves. Never put a real kid's name in code, tests or fixtures.
import type { OpeningPlugin } from "../plugins/types.ts";
import { adaptLevel, type Level } from "../game/levels.ts";
import { createLocalStore, useLocalStore } from "./localStore.ts";

export type Crown = "none" | "bronze" | "silver" | "gold";

export interface NodeProgress {
  completed: boolean;
  bestStars: number;
  crown: Crown;
  plays: number;
}

/** What went wrong in a position the kid should see again (parent area + review queue). */
export type MissKind = "blunder" | "missed-recapture" | "missed-gift" | "missed-mate" | "threat";

export interface MissedPosition {
  id: string;
  /** Position before the kid's move (recorded from play, not authored). */
  fen: string;
  kidColor: "w" | "b";
  kind: MissKind;
  playedSan: string;
  /** The move the engine wanted, if known. */
  bestSan: string | null;
  nodeId: string;
  /** ISO time. */
  at: string;
}

/**
 * A review card for the daily Shield Check. `fsrs` is a ts-fsrs Card with dates as
 * ISO strings (src/store/review.ts owns the scheduling).
 */
export interface ReviewCard {
  id: string;
  source: "drill" | "missed";
  fen: string;
  kidColor: "w" | "b";
  nodeId: string;
  fsrs: Record<string, unknown>;
}

export interface Profile {
  id: string;
  name: string;
  /** Crest id, chosen in the parent area. */
  crest: string;
  /** Current level (the app adapts it from boss results). */
  level: Level;
  xp: number;
  nodes: Record<string, NodeProgress>;
  /** Threat Check spots in a row (the check fades as this grows). */
  threatStreak: number;
  /** Stars from recent boss games, newest last (max 10). Drives adaptLevel. */
  recentBoss: number[];
  /** Newest last, capped at MAX_MISSED. */
  missed: MissedPosition[];
  cards: Record<string, ReviewCard>;
  /** Local dates (YYYY-MM-DD) with any play, newest last, max 60. */
  days: string[];
  /** Parent override: every lesson open. */
  unlockAll: boolean;
}

export interface ProfilesState {
  v: 2;
  activeId: string;
  profiles: Profile[];
}

export const MAX_MISSED = 100;

export function newProfile(id: string, name: string, level: Level = "starter", crest = "rocket"): Profile {
  return { id, name, crest, level, xp: 0, nodes: {}, threatStreak: 0, recentBoss: [], missed: [], cards: {}, days: [], unlockAll: false };
}

const DEFAULTS: ProfilesState = { v: 2, activeId: "p1", profiles: [newProfile("p1", "Player 1")] };

/** v1 (Milestone 1) had one profile without levels, misses or cards. */
export function migrateProfiles(raw: unknown): ProfilesState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { v?: number; activeId?: string; profiles?: Partial<Profile>[] };
  if (!Array.isArray(r.profiles) || !r.profiles.length) return null;
  const profiles = r.profiles.map((p, i) => ({ ...newProfile(p.id ?? `p${i + 1}`, p.name ?? `Player ${i + 1}`), ...p }) as Profile);
  const activeId = profiles.some((p) => p.id === r.activeId) ? r.activeId! : profiles[0].id;
  return { v: 2, activeId, profiles };
}

export const profilesStore = createLocalStore<ProfilesState>("oq:profiles", DEFAULTS, migrateProfiles);

export function useProfiles(): ProfilesState {
  return useLocalStore(profilesStore);
}

export function useActiveProfile(): Profile {
  const s = useLocalStore(profilesStore);
  return s.profiles.find((p) => p.id === s.activeId) ?? s.profiles[0];
}

/** For non-React code (lesson controller): read at call time, never during render. */
export function activeProfile(): Profile {
  const s = profilesStore.getSnapshot();
  return s.profiles.find((p) => p.id === s.activeId) ?? s.profiles[0];
}

export function updateProfile(id: string, fn: (p: Profile) => Profile) {
  profilesStore.update((s) => ({ ...s, profiles: s.profiles.map((p) => (p.id === id ? fn(p) : p)) }));
}

export function updateActive(fn: (p: Profile) => Profile) {
  updateProfile(profilesStore.getSnapshot().activeId, fn);
}

export function switchProfile(id: string) {
  profilesStore.update((s) => (s.profiles.some((p) => p.id === id) ? { ...s, activeId: id } : s));
}

export function addProfile(name: string, level: Level, crest?: string): string {
  const id = `p${Date.now().toString(36)}`;
  profilesStore.update((s) => ({ ...s, profiles: [...s.profiles, newProfile(id, name, level, crest)] }));
  return id;
}

export function removeProfile(id: string) {
  profilesStore.update((s) => {
    const profiles = s.profiles.filter((p) => p.id !== id);
    if (!profiles.length) return s;
    return { ...s, profiles, activeId: s.activeId === id ? profiles[0].id : s.activeId };
  });
}

export function addXp(n: number) {
  updateActive((p) => ({ ...p, xp: p.xp + n }));
}

export function recordThreatSpot(correctFirstTry: boolean) {
  updateActive((p) => ({ ...p, threatStreak: correctFirstTry ? p.threatStreak + 1 : 0 }));
}

export function recordMissed(m: Omit<MissedPosition, "id" | "at">) {
  updateActive((p) => {
    if (p.missed.some((x) => x.fen === m.fen && x.playedSan === m.playedSan)) return p;
    const entry: MissedPosition = { ...m, id: `m${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, at: new Date().toISOString() };
    return { ...p, missed: [...p.missed, entry].slice(-MAX_MISSED) };
  });
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function recordPlayDay() {
  const d = today();
  updateActive((p) => (p.days.at(-1) === d ? p : { ...p, days: [...p.days, d].slice(-60) }));
}

const CROWN_RANK: Crown[] = ["none", "bronze", "silver", "gold"];

/**
 * Finish a boss game. Bronze for completing; Silver for 2+ stars; Gold for 3 stars
 * against the toughest boss. Returns a level change if the app adapted the level.
 */
export function recordNodeResult(nodeId: string, stars: number, beatToughestBoss: boolean): "up" | "down" | null {
  let change: "up" | "down" | null = null;
  updateActive((p) => {
    const prev = p.nodes[nodeId] ?? { completed: false, bestStars: 0, crown: "none" as Crown, plays: 0 };
    const earned: Crown = stars === 3 && beatToughestBoss ? "gold" : stars >= 2 ? "silver" : "bronze";
    const crown = CROWN_RANK.indexOf(earned) > CROWN_RANK.indexOf(prev.crown) ? earned : prev.crown;
    let recentBoss = [...p.recentBoss, stars].slice(-10);
    const adapted = adaptLevel(p.level, recentBoss);
    change = adapted.changed;
    if (change) recentBoss = [];
    return {
      ...p,
      level: adapted.level,
      recentBoss,
      nodes: { ...p.nodes, [nodeId]: { completed: true, bestStars: Math.max(prev.bestStars, stars), crown, plays: prev.plays + 1 } },
    };
  });
  return change;
}

/** Every world's first node is open from day 1; later nodes open in order within a world. */
export function isNodeUnlocked(plugin: OpeningPlugin, index: number, profile: Profile): boolean {
  if (index === 0 || profile.unlockAll) return true;
  return !!profile.nodes[plugin.nodes[index - 1].id]?.completed;
}
