// The per-player opening picker: the saved field and its migration, what each screen
// lists, and that putting an opening away never costs progress.
// Openings here are made-up copies of one real plugin; names are clearly fictional.

import { beforeEach, describe, expect, it } from "vitest";
import london from "../../plugins/openings/london-system/index.ts";
import type { OpeningPlugin } from "../../plugins/types.ts";
import { after } from "../../chess/position.ts";
import { isOpeningShown, shownCards, shownMissed, shownOpenings } from "../openings.ts";
import { DAILY_LIMIT, dueToday, syncCards } from "../review.ts";
import { migrateProfiles, newProfile, profilesStore, replaceAllProfiles, setOpeningHidden, type MissedPosition, type Profile } from "../useProfileStore.ts";

/** A made-up opening: London's first two lessons under new ids, each with one drill. */
function fake(id: string, order: number): OpeningPlugin {
  const nodes = london.nodes.slice(0, 2).map((n, i) => ({ ...n, id: `${id}.lesson-${i + 1}`, reviewDrills: ["d4 d5"] }));
  return { ...london, id, order, title: `Opening ${id}`, nodes };
}
const A = fake("alpha", 1);
const B = fake("beta", 2);
const C = fake("gamma", 3);
const ALL = [A, B, C];
const IDS = ALL.map((p) => p.id);
const NOW = new Date(2026, 11, 13, 17, 0, 0);
const DONE = { completed: true, bestStars: 3, crown: "gold", plays: 4 } as const;

const hiding = (...ids: string[]) => ({ hiddenOpenings: ids });

describe("shown openings", () => {
  it("shows every opening by default, in order", () => {
    expect(shownOpenings(ALL, hiding()).map((p) => p.id)).toEqual(IDS);
    expect(shownOpenings(ALL, newProfile("k1", "Test Player A"))).toEqual(ALL);
  });

  it("leaves out the ones put away and ignores ids it doesn't know", () => {
    expect(shownOpenings(ALL, hiding("beta", "no-longer-installed")).map((p) => p.id)).toEqual(["alpha", "gamma"]);
    expect(isOpeningShown(ALL, hiding("beta"), "beta")).toBe(false);
    expect(isOpeningShown(ALL, hiding("beta"), "alpha")).toBe(true);
  });

  it("shows a newly installed opening without anyone touching the profile", () => {
    const profile = hiding("beta");
    const D = fake("delta", 4);
    expect(shownOpenings([...ALL, D], profile).map((p) => p.id)).toEqual(["alpha", "gamma", "delta"]);
  });

  it("never shows nothing: if every opening is listed as hidden, all show", () => {
    expect(shownOpenings(ALL, hiding(...IDS))).toEqual(ALL);
    expect(shownOpenings([A], hiding("alpha"))).toEqual([A]);
  });
});

describe("review cards of a hidden opening", () => {
  const missed = (id: string, nodeId: string): MissedPosition => ({ id, fen: after("e4 e5"), playerColor: "w", kind: "missed-gift", playedSan: "a3", bestSan: "Nf3", nodeId, at: NOW.toISOString() });
  const played = (): Profile => {
    const p = newProfile("k1", "Test Player A");
    p.nodes = { "alpha.lesson-1": DONE, "beta.lesson-1": DONE };
    p.missed = [missed("m-a", "alpha.lesson-2"), missed("m-b", "beta.lesson-2"), missed("m-old", "retired.lesson-1")];
    return { ...p, cards: syncCards(p, ALL, NOW) };
  };

  it("wait while it is hidden and are due again when it comes back", () => {
    const p = played();
    expect(Object.keys(p.cards).sort()).toEqual(["drill:alpha.lesson-1:0", "drill:beta.lesson-1:0", "missed:m-a", "missed:m-b", "missed:m-old"]);

    const away = { ...p, hiddenOpenings: ["beta"] };
    const showing = shownCards(away.cards, ALL, away);
    expect(Object.keys(showing).sort()).toEqual(["drill:alpha.lesson-1:0", "missed:m-a", "missed:m-old"]);
    expect(dueToday(showing, NOW).map((c) => c.id).sort()).toEqual(["drill:alpha.lesson-1:0", "missed:m-a", "missed:m-old"]);
    expect(shownMissed(away.missed, ALL, away).map((m) => m.id)).toEqual(["m-a", "m-old"]);

    // Nothing was removed from the profile, and a later sync keeps the hidden cards too.
    expect(away.cards).toEqual(p.cards);
    expect(syncCards(away, ALL, NOW)).toEqual(p.cards);

    const back = { ...away, hiddenOpenings: [] };
    expect(shownCards(back.cards, ALL, back)).toBe(back.cards);
    expect(dueToday(shownCards(back.cards, ALL, back), NOW, DAILY_LIMIT)).toHaveLength(5);
  });
});

describe("hiding and showing an opening", () => {
  const byId = (id: string) => profilesStore.getSnapshot().profiles.find((p) => p.id === id)!;

  beforeEach(() => {
    const a = newProfile("k1", "Test Player A");
    a.nodes = { "beta.lesson-1": DONE };
    a.xp = 90;
    replaceAllProfiles({ v: 5, activeId: "k1", profiles: [a, newProfile("k2", "Test Player B")] });
  });

  it("is per player and keeps progress", () => {
    setOpeningHidden("k1", "beta", true, IDS);
    expect(byId("k1").hiddenOpenings).toEqual(["beta"]);
    expect(byId("k2").hiddenOpenings).toEqual([]);
    expect(byId("k1").nodes).toEqual({ "beta.lesson-1": DONE });
    expect(byId("k1").xp).toBe(90);

    setOpeningHidden("k1", "beta", false, IDS);
    expect(byId("k1").hiddenOpenings).toEqual([]);
    expect(byId("k1").nodes).toEqual({ "beta.lesson-1": DONE });
  });

  it("keeps the last opening showing", () => {
    setOpeningHidden("k1", "gamma", true, IDS);
    setOpeningHidden("k1", "alpha", true, IDS);
    expect(byId("k1").hiddenOpenings).toEqual(["alpha", "gamma"]);
    setOpeningHidden("k1", "beta", true, IDS);
    expect(byId("k1").hiddenOpenings).toEqual(["alpha", "gamma"]);
    expect(shownOpenings(ALL, byId("k1")).map((p) => p.id)).toEqual(["beta"]);
  });

  it("ignores an opening that isn't installed and forgets ones that were removed", () => {
    setOpeningHidden("k1", "nope", true, IDS);
    expect(byId("k1").hiddenOpenings).toEqual([]);
    setOpeningHidden("k1", "gamma", true, IDS);
    // "gamma" is uninstalled later: hiding another opening drops the stale id.
    setOpeningHidden("k1", "alpha", true, ["alpha", "beta"]);
    expect(byId("k1").hiddenOpenings).toEqual(["alpha"]);
  });
});

describe("saved data from before the opening picker (v4)", () => {
  // The v4 shape, written out in full: no `hiddenOpenings` anywhere.
  const v4 = () => ({
    v: 4,
    activeId: "k2",
    profiles: [
      {
        id: "k1",
        name: "Test Player A",
        crest: "cat",
        level: "club",
        xp: 340,
        nodes: { "beta.lesson-1": { completed: true, bestStars: 3, crown: "gold", plays: 4 }, "alpha.lesson-1": { completed: true, bestStars: 1, crown: "none", plays: 1 } },
        threatStreak: 2,
        recentBoss: [3, 2],
        missed: [{ id: "m1", fen: after("d4 d5 Bf4"), playerColor: "b", kind: "missed-gift", playedSan: "e3", bestSan: "Bxc7", nodeId: "beta.lesson-1", at: "2026-12-02T10:00:00.000Z" }],
        cards: { c1: { id: "c1", source: "drill", fen: after("d4 d5 Bf4"), playerColor: "b", nodeId: "beta.lesson-1", fsrs: { due: "2026-12-03T00:00:00.000Z", reps: 3 } } },
        days: ["2026-12-01", "2026-12-02"],
        unlockAll: true,
        stats: { threats: 2, free: 2, mates: 1, cleanBoss: 0, soloBoss: 0, realBoard: 1, comebacks: 0, playDays: 2, clues: 5 },
        belt: "white",
        beltPending: null,
        beltHistory: [],
      },
      { id: "k2", name: "Test Player B", crest: "rocket", level: "starter", xp: 0, nodes: {}, threatStreak: 0, recentBoss: [], missed: [], cards: {}, days: [], unlockAll: false, stats: { threats: 0, free: 0, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 0, clues: 0 }, belt: "white", beltPending: null, beltHistory: [] },
    ],
  });

  it("loads with every opening showing and nothing else changed", () => {
    const out = migrateProfiles(JSON.parse(JSON.stringify(v4())))!;
    expect(out.v).toBe(5);
    expect(out.activeId).toBe("k2");
    expect(out.profiles).toEqual(v4().profiles.map((p) => ({ ...p, hiddenOpenings: [] })));
    expect(shownOpenings(ALL, out.profiles[0])).toEqual(ALL);
  });

  it("keeps a v5 list, and cleans one that is broken", () => {
    const saved = JSON.parse(JSON.stringify(v4())) as { v: number; profiles: Record<string, unknown>[] };
    saved.v = 5;
    saved.profiles[0].hiddenOpenings = ["beta"];
    saved.profiles[1].hiddenOpenings = ["alpha", "alpha", 3, null, ""];
    const out = migrateProfiles(saved)!;
    expect(out.profiles[0].hiddenOpenings).toEqual(["beta"]);
    expect(out.profiles[0].nodes).toEqual(v4().profiles[0].nodes);
    expect(out.profiles[1].hiddenOpenings).toEqual(["alpha"]);
    saved.profiles[1].hiddenOpenings = "alpha";
    expect(migrateProfiles(saved)!.profiles[1].hiddenOpenings).toEqual([]);
  });
});
