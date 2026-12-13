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
  MAX_NAME_LENGTH,
  profilesStore,
  recordMissed,
  removeProfile,
  renameProfile,
  replaceAllProfiles,
  setCrest,
  setLevel,
  setUnlockAll,
  switchProfile,
  newProfile,
} from "../useProfileStore.ts";

const state = () => profilesStore.getSnapshot();
const byId = (id: string) => state().profiles.find((p) => p.id === id)!;

beforeEach(() => profilesStore.reset());

describe("profiles", () => {
  it("starts with one Player 1", () => {
    expect(state().profiles.map((p) => p.name)).toEqual(["Player 1"]);
    expect(state().activeId).toBe("p1");
  });

  it("adds profiles with unique ids and an unused crest, without switching", () => {
    const a = addProfile("Test Kid A", "starter");
    const b = addProfile("Test Kid B", "club");
    expect(a).not.toBe(b);
    expect(state().profiles).toHaveLength(3);
    expect(byId(a).crest).not.toBe(byId("p1").crest);
    expect(byId(b).crest).not.toBe(byId(a).crest);
    expect(CREST_IDS).toContain(byId(b).crest as (typeof CREST_IDS)[number]);
    expect(byId(b).level).toBe("club");
    expect(state().activeId).toBe("p1");
  });

  it("cleans names and falls back for blank ones", () => {
    expect(cleanName("  Test   Kid  ")).toBe("Test Kid");
    expect(cleanName("   ")).toBeNull();
    expect(cleanName("x".repeat(50))).toHaveLength(MAX_NAME_LENGTH);
    const id = addProfile("   ", "starter");
    expect(byId(id).name).toBe("Player 2");
  });

  it("switches instantly and ignores unknown ids", () => {
    const a = addProfile("Test Kid A", "starter");
    switchProfile(a);
    expect(state().activeId).toBe(a);
    switchProfile("nope");
    expect(state().activeId).toBe(a);
  });

  it("renames, refusing blank names", () => {
    expect(renameProfile("p1", " Test Kid A ")).toBe(true);
    expect(byId("p1").name).toBe("Test Kid A");
    expect(renameProfile("p1", "  ")).toBe(false);
    expect(byId("p1").name).toBe("Test Kid A");
  });

  it("sets crest, unlock-all and level (a parent's level clears boss history)", () => {
    setCrest("p1", "turtle");
    setUnlockAll("p1", true);
    profilesStore.update((s) => ({ ...s, profiles: s.profiles.map((p) => ({ ...p, recentBoss: [3, 3] })) }));
    setLevel("p1", "club");
    expect(byId("p1")).toMatchObject({ crest: "turtle", unlockAll: true, level: "club", recentBoss: [] });
  });

  it("removes a profile, moving the active one, but never the last", () => {
    const a = addProfile("Test Kid A", "starter");
    switchProfile(a);
    removeProfile(a);
    expect(state().profiles.map((p) => p.id)).toEqual(["p1"]);
    expect(state().activeId).toBe("p1");
    removeProfile("p1");
    expect(state().profiles).toHaveLength(1);
  });

  it("deletes one missed position or clears them all", () => {
    const fen = after("d4 d5");
    recordMissed({ fen, kidColor: "w", kind: "blunder", playedSan: "Bg5", bestSan: "Bf4", nodeId: "x" });
    recordMissed({ fen, kidColor: "w", kind: "threat", playedSan: "e3", bestSan: "Bf4", nodeId: "x" });
    const [first] = byId("p1").missed;
    deleteMissed("p1", first.id);
    expect(byId("p1").missed.map((m) => m.playedSan)).toEqual(["e3"]);
    clearMissed("p1");
    expect(byId("p1").missed).toEqual([]);
  });

  it("replaces everything on restore", () => {
    replaceAllProfiles({ v: 3, activeId: "k2", profiles: [newProfile("k1", "Test Kid A"), newProfile("k2", "Test Kid B")] });
    expect(state().activeId).toBe("k2");
    expect(state().profiles.map((p) => p.name)).toEqual(["Test Kid A", "Test Kid B"]);
  });
});

describe("profiles: stats and belts", () => {
  it("earns yellow from real play and queues the ceremony once", async () => {
    const { recordStat, recordNodeResult, clearBeltPending, activeProfile, replaceAllProfiles, newProfile } = await import("../useProfileStore.ts");
    replaceAllProfiles({ v: 3, activeId: "k1", profiles: [newProfile("k1", "Test Kid A")] });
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
    replaceAllProfiles({ v: 3, activeId: "k1", profiles: [newProfile("k1", "Test Kid A")] });
    recordMissed({ fen: "8/8/8/8/8/8/8/K1k5 w - - 0 1", kidColor: "w", kind: "blunder", playedSan: "Kb1", bestSan: null, nodeId: "n" });
    const id = activeProfile().missed[0].id;
    recordComeback(id);
    recordComeback(id);
    expect(activeProfile().stats.comebacks).toBe(1);
    expect(activeProfile().missed[0].beatenAt).toBeTruthy();
  });
});
