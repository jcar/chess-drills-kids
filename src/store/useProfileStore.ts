// Player profiles and progress, on this device only. Names are typed in by a
// parent; nothing here ever leaves the iPad except a backup file the parent
// saves. Never put a real player's name in code, tests or fixtures.
import type { LastMove } from "../engine/CoachEvaluator.ts";
import { adaptLevel, LEVELS, type Level, type LevelConfig } from "../game/levels.ts";
import { earnedBelt, type BeltId } from "../game/belts.ts";
import { BOSS_NODE_IDS } from "../plugins/registry.ts";
import { createLocalStore, useLocalStore } from "./localStore.ts";

export type Crown = "none" | "bronze" | "silver" | "gold";

export interface NodeProgress {
  completed: boolean;
  bestStars: number;
  crown: Crown;
  plays: number;
}

/** What went wrong in a position the player should see again (parent area + review queue). */
export type MissKind = "blunder" | "missed-recapture" | "missed-gift" | "missed-mate" | "threat" | "slip";

/** What had just happened in the game a position comes from, so it is graded later the way it was then. */
export interface MissContext {
  prevPlayedCp?: number;
  last?: LastMove;
}

export interface MissedPosition {
  id: string;
  /** Position before the player's move (recorded from play, not authored). */
  fen: string;
  playerColor: "w" | "b";
  kind: MissKind;
  playedSan: string;
  /** The move the engine wanted, if known. */
  bestSan: string | null;
  nodeId: string;
  /** ISO time. */
  at: string;
  context?: MissContext;
  /** When the player later solved it first try with no clue ("you used to miss this"). */
  beatenAt?: string;
}

/**
 * A review card for the daily Shield Check. `fsrs` is a ts-fsrs Card with dates as
 * ISO strings (src/store/review.ts owns the scheduling).
 */
export interface ReviewCard {
  id: string;
  source: "drill" | "missed";
  fen: string;
  playerColor: "w" | "b";
  nodeId: string;
  /** From a smaller mistake (kind "slip"): a few a day at most, after the big ones. */
  slip?: true;
  context?: MissContext;
  fsrs: Record<string, unknown>;
}

/** Counts of real skills shown (belts read these). Only ever go up. */
export interface ProfileStats {
  threats: number;
  free: number;
  mates: number;
  cleanBoss: number;
  soloBoss: number;
  realBoard: number;
  comebacks: number;
  playDays: number;
  /** Clues shown (for the parent; belts never punish clues). */
  clues: number;
}

export type StatKind = Exclude<keyof ProfileStats, "playDays">;

export const emptyStats = (): ProfileStats => ({ threats: 0, free: 0, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 0, clues: 0 });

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
  stats: ProfileStats;
  belt: BeltId;
  /** A belt earned but not yet celebrated (the ceremony shows on the map). */
  beltPending: BeltId | null;
  /** Belts earned, oldest first (for the parent). */
  beltHistory: { id: BeltId; at: string }[];
  /**
   * Ids of openings this player has put away (parent area). A list of what is hidden,
   * not of what is shown, so a newly installed opening appears by default. Progress in
   * a hidden opening is kept; see store/openings.ts for what reads this.
   */
  hiddenOpenings: string[];
}

export interface ProfilesState {
  v: 5;
  activeId: string;
  profiles: Profile[];
}

export const MAX_MISSED = 100;

/**
 * Crest ids a parent can pick, in picker order. The pictures live in
 * components/profile/crests.tsx (Lucide icons until generated art exists).
 */
export const CREST_IDS = ["rocket", "cat", "turtle", "rabbit", "bird", "fish", "zap", "dog"] as const;

export function newProfile(id: string, name: string, level: Level = "starter", crest = "rocket"): Profile {
  return { id, name, crest, level, xp: 0, nodes: {}, threatStreak: 0, recentBoss: [], missed: [], cards: {}, days: [], unlockAll: false, stats: emptyStats(), belt: "white", beltPending: null, beltHistory: [], hiddenOpenings: [] };
}

const DEFAULTS: ProfilesState = { v: 5, activeId: "p1", profiles: [newProfile("p1", "Player 1")] };

/** Saved data up to v3 called the player's side `kidColor`. Reads either name, writes `playerColor`. */
export function withPlayerColor<T extends { playerColor: "w" | "b" }>(saved: T): T {
  const { kidColor, ...rest } = saved as T & { kidColor?: unknown };
  return { ...rest, playerColor: (rest.playerColor ?? kidColor) === "b" ? "b" : "w" } as T;
}

/**
 * v1 (Milestone 1) had one profile without levels, misses or cards; v2 had no
 * stats or belts; v3 named the player's side `kidColor` in misses and cards.
 * Older profiles start at white with play days counted from `days`; past lessons
 * count at once, so a player may earn a belt on first open. v4 had no
 * `hiddenOpenings`: every opening stays shown. Nothing is dropped.
 */
export function migrateProfiles(raw: unknown): ProfilesState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { v?: number; activeId?: string; profiles?: Partial<Profile>[] };
  if (!Array.isArray(r.profiles) || !r.profiles.length) return null;
  const profiles = r.profiles.map((p, i) => {
    const base = { ...newProfile(p.id ?? `p${i + 1}`, p.name ?? `Player ${i + 1}`), ...p } as Profile;
    const stats = { ...emptyStats(), playDays: base.days.length, ...(p.stats ?? {}) };
    const missed = base.missed.map(withPlayerColor);
    const cards = Object.fromEntries(Object.entries(base.cards).map(([id, c]) => [id, withPlayerColor(c)]));
    const hidden: unknown = p.hiddenOpenings;
    const hiddenOpenings = Array.isArray(hidden) ? [...new Set(hidden.filter((id): id is string => typeof id === "string" && !!id))] : [];
    return withBelt({ ...base, stats, missed, cards, hiddenOpenings });
  });
  const activeId = profiles.some((p) => p.id === r.activeId) ? r.activeId! : profiles[0].id;
  return { v: 5, activeId, profiles };
}


/** Promote to the belt the stats now earn; the ceremony shows the highest one reached. */
export function withBelt(p: Profile): Profile {
  const earned = earnedBelt(p, BOSS_NODE_IDS);
  if (earned === p.belt) return p;
  return { ...p, belt: earned, beltPending: earned, beltHistory: [...p.beltHistory, { id: earned, at: new Date().toISOString() }] };
}

export const profilesStore = createLocalStore<ProfilesState>("oq:profiles", DEFAULTS, migrateProfiles);

export function useProfiles(): ProfilesState {
  return useLocalStore(profilesStore);
}

export function useActiveProfile(): Profile {
  const s = useLocalStore(profilesStore);
  return s.profiles.find((p) => p.id === s.activeId) ?? s.profiles[0];
}

/** The active player's level settings (captions, notation, clue timing…). */
export function useLevelConfig(): LevelConfig {
  return LEVELS[useActiveProfile().level];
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

/** A skill the player just showed. Belts are re-checked. */
export function recordStat(kind: StatKind, n = 1) {
  if (n <= 0) return;
  updateActive((p) => withBelt({ ...p, stats: { ...p.stats, [kind]: p.stats[kind] + n } }));
}

/** The ceremony was shown. */
export function clearBeltPending(id: string) {
  updateProfile(id, (p) => ({ ...p, beltPending: null }));
}

/** An old mistake, now solved first try with no clue. */
export function recordComeback(missedId: string) {
  updateActive((p) => {
    if (!p.missed.some((m) => m.id === missedId && !m.beatenAt)) return p;
    const at = new Date().toISOString();
    return withBelt({ ...p, missed: p.missed.map((m) => (m.id === missedId ? { ...m, beatenAt: at } : m)), stats: { ...p.stats, comebacks: p.stats.comebacks + 1 } });
  });
}

export function switchProfile(id: string) {
  profilesStore.update((s) => (s.profiles.some((p) => p.id === id) ? { ...s, activeId: id } : s));
}

/** Longest name the parent area accepts (keeps the crest row tidy). */
export const MAX_NAME_LENGTH = 20;

/** Trim and shorten a typed name; null if nothing is left. */
export function cleanName(name: string): string | null {
  const n = name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH).trim();
  return n || null;
}

function uniqueId(taken: Set<string>): string {
  const base = `p${Date.now().toString(36)}`;
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
}

/** Adds a profile (blank names become "Player N"). Returns the new id. */
export function addProfile(name: string, level: Level, crest?: string): string {
  let id = "";
  profilesStore.update((s) => {
    id = uniqueId(new Set(s.profiles.map((p) => p.id)));
    const used = new Set(s.profiles.map((p) => p.crest));
    const pick = crest ?? CREST_IDS.find((c) => !used.has(c)) ?? CREST_IDS[0];
    return { ...s, profiles: [...s.profiles, newProfile(id, cleanName(name) ?? `Player ${s.profiles.length + 1}`, level, pick)] };
  });
  return id;
}

export function renameProfile(id: string, name: string): boolean {
  const n = cleanName(name);
  if (!n) return false;
  updateProfile(id, (p) => ({ ...p, name: n }));
  return true;
}

export function setCrest(id: string, crest: string) {
  updateProfile(id, (p) => ({ ...p, crest }));
}

/** A parent's level choice. Clears the boss history so the app doesn't flip it straight back. */
export function setLevel(id: string, level: Level) {
  updateProfile(id, (p) => (p.level === level ? p : { ...p, level, recentBoss: [] }));
}

export function setUnlockAll(id: string, unlockAll: boolean) {
  updateProfile(id, (p) => ({ ...p, unlockAll }));
}

/**
 * Put an opening away for one player, or bring it back (parent area). `allOpeningIds`
 * is every installed opening: the last one showing can't be hidden, and ids of
 * openings that are no longer installed are dropped from the list.
 */
export function setOpeningHidden(id: string, openingId: string, hidden: boolean, allOpeningIds: readonly string[]) {
  updateProfile(id, (p) => {
    const was = new Set(p.hiddenOpenings.filter((o) => allOpeningIds.includes(o)));
    if (hidden === was.has(openingId) || !allOpeningIds.includes(openingId)) return p;
    if (hidden) was.add(openingId);
    else was.delete(openingId);
    if (was.size >= allOpeningIds.length) return p;
    return { ...p, hiddenOpenings: allOpeningIds.filter((o) => was.has(o)) };
  });
}

export function deleteMissed(id: string, missedId: string) {
  updateProfile(id, (p) => ({ ...p, missed: p.missed.filter((m) => m.id !== missedId) }));
}

export function clearMissed(id: string) {
  updateProfile(id, (p) => ({ ...p, missed: [] }));
}

/** Replace every profile (a restored backup). The state must already be validated. */
export function replaceAllProfiles(next: ProfilesState) {
  profilesStore.set(next);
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

/** At most MAX_MISSED: the oldest smaller mistakes go first, then the oldest of the rest. */
function capMissed(list: MissedPosition[]): MissedPosition[] {
  while (list.length > MAX_MISSED) {
    const slip = list.findIndex((m) => m.kind === "slip");
    list.splice(Math.max(slip, 0), 1);
  }
  return list;
}

export function recordMissed(m: Omit<MissedPosition, "id" | "at">) {
  updateActive((p) => {
    // A smaller mistake adds nothing where the position is saved already.
    if (p.missed.some((x) => x.fen === m.fen && (m.kind === "slip" || x.playedSan === m.playedSan))) return p;
    const entry: MissedPosition = { ...m, id: `m${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, at: new Date().toISOString() };
    return { ...p, missed: capMissed([...p.missed, entry]) };
  });
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function recordPlayDay() {
  const d = today();
  updateActive((p) => (p.days.at(-1) === d ? p : withBelt({ ...p, days: [...p.days, d].slice(-60), stats: { ...p.stats, playDays: p.stats.playDays + 1 } })));
}

const CROWN_RANK: Crown[] = ["none", "bronze", "silver", "gold"];

/**
 * Finish a boss game. Bronze for completing; Silver for 2+ stars; Gold for 3 stars
 * against the toughest boss. Returns a level change if the app adapted the level.
 * `clean`: no serious mistake; `solo`: no clue used (both count only with 2+ stars).
 */
export function recordNodeResult(nodeId: string, stars: number, beatToughestBoss: boolean, extra: { clean?: boolean; solo?: boolean } = {}): "up" | "down" | null {
  let change: "up" | "down" | null = null;
  updateActive((p) => {
    const prev = p.nodes[nodeId] ?? { completed: false, bestStars: 0, crown: "none" as Crown, plays: 0 };
    const earned: Crown = stars === 3 && beatToughestBoss ? "gold" : stars >= 2 ? "silver" : "bronze";
    const crown = CROWN_RANK.indexOf(earned) > CROWN_RANK.indexOf(prev.crown) ? earned : prev.crown;
    let recentBoss = [...p.recentBoss, stars].slice(-10);
    const adapted = adaptLevel(p.level, recentBoss);
    change = adapted.changed;
    if (change) recentBoss = [];
    const good = stars >= 2;
    const stats = { ...p.stats, cleanBoss: p.stats.cleanBoss + Number(good && !!extra.clean), soloBoss: p.stats.soloBoss + Number(good && !!extra.solo) };
    return withBelt({
      ...p,
      level: adapted.level,
      recentBoss,
      stats,
      nodes: { ...p.nodes, [nodeId]: { completed: true, bestStars: Math.max(prev.bestStars, stars), crown, plays: prev.plays + 1 } },
    });
  });
  return change;
}

/**
 * Finish a lesson that is not a boss game (Finish the Game). Kept with the opening lessons,
 * so belts count it as a lesson done, but it has no crown and never changes the level.
 */
export function recordLessonStars(id: string, stars: number) {
  updateActive((p) => {
    const prev = p.nodes[id] ?? { completed: false, bestStars: 0, crown: "none" as Crown, plays: 0 };
    return withBelt({ ...p, nodes: { ...p.nodes, [id]: { ...prev, completed: true, bestStars: Math.max(prev.bestStars, stars), plays: prev.plays + 1 } } });
  });
}

/** Every world's first node is open from day 1; later nodes open in order within a world. */
export function isNodeUnlocked(plugin: { nodes: { id: string }[] }, index: number, profile: Profile): boolean {
  if (index === 0 || profile.unlockAll) return true;
  return !!profile.nodes[plugin.nodes[index - 1].id]?.completed;
}
