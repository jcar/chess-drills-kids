// Profile operations, run against the in-memory store (no window under Node).
// Names here are clearly fictional.

import { beforeEach, describe, expect, it } from "vitest";
import { after } from "../../chess/position.ts";
import {
  addProfile,
  cleanName,
  clearMissed,
  CREST_IDS,
  deleteMissed,
  MAX_MISSED,
  MAX_NAME_LENGTH,
  profilesStore,
  recordLessonStars,
  recordMissed,
  removeProfile,
  renameProfile,
  replaceAllProfiles,
  setCrest,
  setLevel,
  setUnlockAll,
  switchProfile,
  newProfile,
  migrateProfiles,
} from "../useProfileStore.ts";
import { makeBackup, parseBackup } from "../backup.ts";
import { migrateWarmups } from "../../warmups/store.ts";

const state = () => profilesStore.getSnapshot();
const byId = (id: string) => state().profiles.find((p) => p.id === id)!;

beforeEach(() => profilesStore.reset());

describe("profiles", () => {
  it("starts with one Player 1", () => {
    expect(state().profiles.map((p) => p.name)).toEqual(["Player 1"]);
    expect(state().activeId).toBe("p1");
  });

  it("adds profiles with unique ids and an unused crest, without switching", () => {
    const a = addProfile("Test Player A", "starter");
    const b = addProfile("Test Player B", "club");
    expect(a).not.toBe(b);
    expect(state().profiles).toHaveLength(3);
    expect(byId(a).crest).not.toBe(byId("p1").crest);
    expect(byId(b).crest).not.toBe(byId(a).crest);
    expect(CREST_IDS).toContain(byId(b).crest as (typeof CREST_IDS)[number]);
    expect(byId(b).level).toBe("club");
    expect(state().activeId).toBe("p1");
  });

  it("cleans names and falls back for blank ones", () => {
    expect(cleanName("  Test   Player  ")).toBe("Test Player");
    expect(cleanName("   ")).toBeNull();
    expect(cleanName("x".repeat(50))).toHaveLength(MAX_NAME_LENGTH);
    const id = addProfile("   ", "starter");
    expect(byId(id).name).toBe("Player 2");
  });

  it("switches instantly and ignores unknown ids", () => {
    const a = addProfile("Test Player A", "starter");
    switchProfile(a);
    expect(state().activeId).toBe(a);
    switchProfile("nope");
    expect(state().activeId).toBe(a);
  });

  it("renames, refusing blank names", () => {
    expect(renameProfile("p1", " Test Player A ")).toBe(true);
    expect(byId("p1").name).toBe("Test Player A");
    expect(renameProfile("p1", "  ")).toBe(false);
    expect(byId("p1").name).toBe("Test Player A");
  });

  it("sets crest, unlock-all and level (a parent's level clears boss history)", () => {
    setCrest("p1", "turtle");
    setUnlockAll("p1", true);
    profilesStore.update((s) => ({ ...s, profiles: s.profiles.map((p) => ({ ...p, recentBoss: [3, 3] })) }));
    setLevel("p1", "club");
    expect(byId("p1")).toMatchObject({ crest: "turtle", unlockAll: true, level: "club", recentBoss: [] });
  });

  it("removes a profile, moving the active one, but never the last", () => {
    const a = addProfile("Test Player A", "starter");
    switchProfile(a);
    removeProfile(a);
    expect(state().profiles.map((p) => p.id)).toEqual(["p1"]);
    expect(state().activeId).toBe("p1");
    removeProfile("p1");
    expect(state().profiles).toHaveLength(1);
  });

  it("deletes one missed position or clears them all", () => {
    const fen = after("d4 d5");
    recordMissed({ fen, playerColor: "w", kind: "blunder", playedSan: "Bg5", bestSan: "Bf4", nodeId: "x" });
    recordMissed({ fen, playerColor: "w", kind: "threat", playedSan: "e3", bestSan: "Bf4", nodeId: "x" });
    const [first] = byId("p1").missed;
    deleteMissed("p1", first.id);
    expect(byId("p1").missed.map((m) => m.playedSan)).toEqual(["e3"]);
    clearMissed("p1");
    expect(byId("p1").missed).toEqual([]);
  });

  it("replaces everything on restore", () => {
    replaceAllProfiles({ v: 5, activeId: "k2", profiles: [newProfile("k1", "Test Player A"), newProfile("k2", "Test Player B")] });
    expect(state().activeId).toBe("k2");
    expect(state().profiles.map((p) => p.name)).toEqual(["Test Player A", "Test Player B"]);
  });
});

describe("profiles: stats and belts", () => {
  it("earns yellow from real play and queues the ceremony once", async () => {
    const { recordStat, recordNodeResult, clearBeltPending, activeProfile, replaceAllProfiles, newProfile } = await import("../useProfileStore.ts");
    replaceAllProfiles({ v: 5, activeId: "k1", profiles: [newProfile("k1", "Test Player A")] });
    recordStat("threats", 3);
    recordStat("free", 2);
    expect(activeProfile().belt).toBe("white");
    recordNodeResult("some-world.lesson-1", 2, false, { clean: true, solo: true });
    expect(activeProfile()).toMatchObject({ belt: "yellow", beltPending: "yellow" });
    expect(activeProfile().stats).toMatchObject({ cleanBoss: 1, soloBoss: 1 });
    expect(activeProfile().beltHistory.map((h) => h.id)).toEqual(["yellow"]);
    clearBeltPending("k1");
    expect(activeProfile().beltPending).toBeNull();
    recordNodeResult("some-world.lesson-1", 1, false, { clean: true, solo: true });
    expect(activeProfile().stats).toMatchObject({ cleanBoss: 1, soloBoss: 1 });
  });

  it("counts a comeback once per missed position", async () => {
    const { recordMissed, recordComeback, activeProfile, replaceAllProfiles, newProfile } = await import("../useProfileStore.ts");
    replaceAllProfiles({ v: 5, activeId: "k1", profiles: [newProfile("k1", "Test Player A")] });
    recordMissed({ fen: "8/8/8/8/8/8/8/K1k5 w - - 0 1", playerColor: "w", kind: "blunder", playedSan: "Kb1", bestSan: null, nodeId: "n" });
    const id = activeProfile().missed[0].id;
    recordComeback(id);
    recordComeback(id);
    expect(activeProfile().stats.comebacks).toBe(1);
    expect(activeProfile().missed[0].beatenAt).toBeTruthy();
  });
});

describe("saved data from before the kid → player rename", () => {
  const FEN = after("d4 d5 Bf4");
  const v3 = () => ({
    v: 3,
    activeId: "k2",
    profiles: [
      {
        ...newProfile("k1", "Test Player A", "club", "cat"),
        xp: 340,
        days: ["2026-12-01", "2026-12-02"],
        nodes: { "some-world.lesson-1": { completed: true, bestStars: 3, crown: "gold", plays: 4 } },
        missed: [{ id: "m1", fen: FEN, kidColor: "b", kind: "missed-gift", playedSan: "e3", bestSan: "Bxc7", nodeId: "n", at: "2026-12-02T10:00:00.000Z" }],
        cards: { c1: { id: "c1", source: "drill", fen: FEN, kidColor: "b", nodeId: "n", fsrs: { due: "2026-12-03T00:00:00.000Z", reps: 3 } } },
        stats: { threats: 2, free: 2, mates: 1, cleanBoss: 0, soloBoss: 0, realBoard: 1, comebacks: 0, playDays: 2, clues: 5 },
      },
      newProfile("k2", "Test Player B"),
    ],
  });

  it("keeps everything and renames the side field", () => {
    const out = migrateProfiles(JSON.parse(JSON.stringify(v3())))!;
    expect(out.v).toBe(5);
    expect(out.activeId).toBe("k2");
    const a = out.profiles[0];
    expect(a.missed[0]).toEqual({ id: "m1", fen: FEN, playerColor: "b", kind: "missed-gift", playedSan: "e3", bestSan: "Bxc7", nodeId: "n", at: "2026-12-02T10:00:00.000Z" });
    expect(a.cards.c1).toEqual({ id: "c1", source: "drill", fen: FEN, playerColor: "b", nodeId: "n", fsrs: { due: "2026-12-03T00:00:00.000Z", reps: 3 } });
    // Everything else is untouched.
    const { missed: _m, cards: _c, ...restIn } = v3().profiles[0];
    const { missed: _m2, cards: _c2, ...restOut } = a;
    expect(restOut).toEqual(restIn);
    expect(out.profiles[1]).toEqual(v3().profiles[1]);
  });

  it("is safe to run again on data already upgraded", () => {
    const once = migrateProfiles(JSON.parse(JSON.stringify(v3())))!;
    expect(migrateProfiles(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it("warm-up progress moves from `kids` to `players`", () => {
    const old = { kids: { k1: { sessions: 6, horseLevel: 3, free: 12, mate: 4 } } };
    expect(migrateWarmups(old)).toEqual({ players: old.kids });
    expect(migrateWarmups({ players: old.kids })).toEqual({ players: old.kids });
    expect(migrateWarmups(null)).toBeNull();
  });
});

describe("smaller mistakes", () => {
  const at = (i: number, kind: "slip" | "blunder") => ({ fen: `${after("e4")} #${i}`, playerColor: "b" as const, kind, playedSan: "a6", bestSan: null, nodeId: "n" });
  it("are not saved twice for a position, and make room for big ones", () => {
    recordMissed(at(0, "blunder"));
    recordMissed({ ...at(0, "slip"), playedSan: "h6" });
    expect(state().profiles[0].missed).toHaveLength(1);
    recordMissed(at(1, "slip"));
    for (let i = 2; i < MAX_MISSED + 1; i++) recordMissed(at(i, "blunder"));
    const kinds = state().profiles[0].missed.map((m) => m.kind);
    expect(kinds).toHaveLength(MAX_MISSED);
    expect(kinds).not.toContain("slip");
    expect(state().profiles[0].missed[0].fen).toContain("#0");
  });
});

describe("Finish the Game lessons", () => {
  it("are saved with the other lessons, keep the best stars, and leave the level alone", () => {
    const before = state().profiles[0];
    recordLessonStars("finish.two-rooks", 3);
    recordLessonStars("finish.two-rooks", 1);
    const p = state().profiles[0];
    expect(p.nodes["finish.two-rooks"]).toEqual({ completed: true, bestStars: 3, crown: "none", plays: 2 });
    expect(p.recentBoss).toEqual(before.recentBoss);
    expect(p.level).toBe(before.level);
    // A saved file from this version, read back by the backup code, still has them.
    const back = parseBackup(JSON.parse(JSON.stringify(makeBackup(state()))));
    expect(back.ok && back.state.profiles[0].nodes["finish.two-rooks"].bestStars).toBe(3);
  });
});
