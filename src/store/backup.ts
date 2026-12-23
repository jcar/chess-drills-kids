// Backup and restore for every player profile on this iPad.
// Adapted from Chess Quest (../chess-club/src/lib/progress.ts `parseBackup` and
// src/app/parent/Parent.tsx `downloadJson`): a backup is plain JSON the parent
// saves; a restore is accepted only if it looks like our profiles, then goes
// through migrateProfiles. Kept pure (except downloadJson) so it is unit-tested.

import type { PieceSymbol, Square } from "chess.js";
import { Chess } from "chess.js";
import type { Level } from "../game/levels.ts";
import { BELTS, type BeltId } from "../game/belts.ts";
import { emptyStats, migrateProfiles, MAX_MISSED, type Crown, type MissContext, type MissedPosition, type NodeProgress, type Profile, type ProfileStats, type ProfilesState, type ReviewCard } from "./useProfileStore.ts";

export const BACKUP_KIND = "opening-quest-profiles";
export const BACKUP_VERSION = 1;

export interface BackupFile {
  kind: typeof BACKUP_KIND;
  version: typeof BACKUP_VERSION;
  /** ISO time the backup was made. */
  savedAt: string;
  data: ProfilesState;
}

export type RestoreResult = { ok: true; state: ProfilesState } | { ok: false; error: string };

export function makeBackup(state: ProfilesState, now = new Date()): BackupFile {
  return { kind: BACKUP_KIND, version: BACKUP_VERSION, savedAt: now.toISOString(), data: state };
}

export function backupFilename(now = new Date()): string {
  const z = (n: number) => String(n).padStart(2, "0");
  return `opening-quest-backup-${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}.json`;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const num = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : d);
const str = (x: unknown): string | null => (typeof x === "string" ? x : null);

const CROWNS: Crown[] = ["none", "bronze", "silver", "gold"];
const LEVELS: Level[] = ["starter", "club", "advanced"];
const KINDS: MissedPosition["kind"][] = ["blunder", "missed-recapture", "missed-gift", "missed-mate", "threat", "slip"];

/** What had just happened in the game; dropped if it has the wrong shape. */
function cleanContext(raw: unknown): { context?: MissContext } {
  if (!isObj(raw)) return {};
  const last = isObj(raw.last) && typeof raw.last.to === "string" && /^[a-h][1-8]$/.test(raw.last.to) ? raw.last : null;
  const captured = last && typeof last.captured === "string" && /^[pnbrq]$/.test(last.captured) ? { captured: last.captured as PieceSymbol } : {};
  return { context: { ...(typeof raw.prevPlayedCp === "number" ? { prevPlayedCp: raw.prevPlayedCp } : {}), ...(last ? { last: { to: last.to as Square, ...captured } } : {}) } };
}
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Backups made before v4 call the player's side `kidColor`. */
const sideOf = (x: Record<string, unknown>): "w" | "b" => ((x.playerColor ?? x.kidColor) === "b" ? "b" : "w");

function legalFen(fen: unknown): fen is string {
  if (typeof fen !== "string") return false;
  try {
    new Chess(fen);
    return true;
  } catch {
    return false;
  }
}

function cleanNodes(raw: unknown): Record<string, NodeProgress> {
  if (!isObj(raw)) return {};
  const out: Record<string, NodeProgress> = {};
  for (const [id, v] of Object.entries(raw)) {
    if (!isObj(v)) continue;
    out[id] = {
      completed: v.completed === true,
      bestStars: Math.min(3, Math.round(num(v.bestStars))),
      crown: CROWNS.includes(v.crown as Crown) ? (v.crown as Crown) : "none",
      plays: Math.round(num(v.plays)),
    };
  }
  return out;
}

function cleanMissed(raw: unknown): MissedPosition[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isObj)
    .filter((m) => typeof m.id === "string" && legalFen(m.fen) && typeof m.playedSan === "string" && KINDS.includes(m.kind as MissedPosition["kind"]))
    .map((m): MissedPosition => ({
      id: m.id as string,
      fen: m.fen as string,
      playerColor: sideOf(m),
      kind: m.kind as MissedPosition["kind"],
      playedSan: m.playedSan as string,
      bestSan: str(m.bestSan),
      nodeId: str(m.nodeId) ?? "",
      at: str(m.at) ?? "",
      ...cleanContext(m.context),
      ...(str(m.beatenAt) ? { beatenAt: str(m.beatenAt)! } : {}),
    }))
    .slice(-MAX_MISSED);
}

function cleanCards(raw: unknown): Record<string, ReviewCard> {
  if (!isObj(raw)) return {};
  const out: Record<string, ReviewCard> = {};
  for (const [id, c] of Object.entries(raw)) {
    if (!isObj(c) || !legalFen(c.fen) || !isObj(c.fsrs)) continue;
    out[id] = {
      id: str(c.id) ?? id,
      source: c.source === "missed" ? "missed" : "drill",
      fen: c.fen,
      playerColor: sideOf(c),
      nodeId: str(c.nodeId) ?? "",
      ...(c.slip === true ? { slip: true as const } : {}),
      ...cleanContext(c.context),
      fsrs: c.fsrs,
    };
  }
  return out;
}

/** Keep only fields with the right shape; unknown or broken fields fall back to defaults. */
function cleanProfile(p: Record<string, unknown>): Partial<Profile> {
  const out: Partial<Profile> = { id: (p.id as string).trim(), name: (p.name as string).trim().slice(0, 40) || "Player" };
  if (typeof p.crest === "string" && p.crest) out.crest = p.crest;
  if (LEVELS.includes(p.level as Level)) out.level = p.level as Level;
  out.xp = Math.round(num(p.xp));
  out.threatStreak = Math.round(num(p.threatStreak));
  out.nodes = cleanNodes(p.nodes);
  out.recentBoss = Array.isArray(p.recentBoss) ? p.recentBoss.filter((n): n is number => typeof n === "number" && n >= 0 && n <= 3).slice(-10) : [];
  out.missed = cleanMissed(p.missed);
  out.cards = cleanCards(p.cards);
  out.days = Array.isArray(p.days) ? p.days.filter((d): d is string => typeof d === "string" && DAY.test(d)).slice(-60) : [];
  out.unlockAll = p.unlockAll === true;
  // Openings put away (v5 on). Missing in older backups: everything shows.
  if (Array.isArray(p.hiddenOpenings)) out.hiddenOpenings = p.hiddenOpenings.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 64).slice(0, 64);
  // Stats and belts (v3 on). Missing in older backups: migrateProfiles fills them in.
  if (isObj(p.stats)) {
    const st = emptyStats();
    for (const k of Object.keys(st) as (keyof ProfileStats)[]) st[k] = Math.max(0, Math.round(num(p.stats[k])));
    out.stats = st;
  }
  if (BELTS.some((b) => b.id === p.belt)) out.belt = p.belt as BeltId;
  out.beltPending = BELTS.some((b) => b.id === p.beltPending) ? (p.beltPending as BeltId) : null;
  out.beltHistory = Array.isArray(p.beltHistory)
    ? p.beltHistory.filter((h): h is { id: BeltId; at: string } => isObj(h) && BELTS.some((b) => b.id === h.id) && typeof h.at === "string")
    : [];
  return out;
}

/**
 * Accept a backup only if it looks like our profiles: either a BackupFile or a bare
 * ProfilesState (v1–v5). Every profile needs a string id and name; ids must be unique.
 */
export function parseBackup(raw: unknown): RestoreResult {
  if (!isObj(raw)) return { ok: false, error: "That file isn't an Opening Quest backup." };
  let body: unknown = raw;
  if ("kind" in raw || "data" in raw) {
    if (raw.kind !== BACKUP_KIND) return { ok: false, error: "That file isn't an Opening Quest backup." };
    if (typeof raw.version !== "number" || raw.version > BACKUP_VERSION) return { ok: false, error: "That backup is from a newer version of the app. Update the app first." };
    body = raw.data;
  }
  if (!isObj(body) || !Array.isArray(body.profiles)) return { ok: false, error: "That file isn't an Opening Quest backup." };
  if (typeof body.v === "number" && body.v > 5) return { ok: false, error: "That backup is from a newer version of the app. Update the app first." };
  if (!body.profiles.length) return { ok: false, error: "That backup has no profiles in it." };
  const profiles: Partial<Profile>[] = [];
  for (const p of body.profiles) {
    if (!isObj(p) || typeof p.id !== "string" || !p.id.trim() || typeof p.name !== "string") {
      return { ok: false, error: "A profile in that backup is damaged (no id or name)." };
    }
    profiles.push(cleanProfile(p));
  }
  if (new Set(profiles.map((p) => p.id)).size !== profiles.length) return { ok: false, error: "That backup lists the same profile twice." };
  const state = migrateProfiles({ v: 5, activeId: body.activeId, profiles });
  return state ? { ok: true, state } : { ok: false, error: "That file isn't an Opening Quest backup." };
}

/** Parse the text of a chosen file. */
export function parseBackupText(text: string): RestoreResult {
  try {
    return parseBackup(JSON.parse(text));
  } catch {
    return { ok: false, error: "That file isn't a backup (it isn't JSON)." };
  }
}

/** Browser only: save `data` as a JSON file (the parent picks where on iPad). */
export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
