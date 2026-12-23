// Backup files: what's accepted, what's refused, and that a round trip is lossless.
// Names here are clearly fictional.

import { describe, expect, it } from "vitest";
import { after } from "../../chess/position.ts";
import { BACKUP_KIND, backupFilename, makeBackup, parseBackup, parseBackupText } from "../backup.ts";
import { newProfile, type ProfilesState } from "../useProfileStore.ts";

function sample(): ProfilesState {
  const a = newProfile("k1", "Test Player A", "club", "cat");
  a.xp = 120;
  a.days = ["2026-12-01", "2026-12-02"];
  a.nodes = { "some-world.lesson-1": { completed: true, bestStars: 3, crown: "gold", plays: 4 } };
  a.missed = [{ id: "m1", fen: after("d4 d5 Bf4"), playerColor: "w", kind: "missed-gift", playedSan: "e3", bestSan: "Bxc7", nodeId: "some-world.lesson-1", at: "2026-12-02T10:00:00.000Z" }];
  a.cards = { c1: { id: "c1", source: "drill", fen: after("d4"), playerColor: "b", nodeId: "n", fsrs: { due: "2026-12-03T00:00:00.000Z" } } };
  a.unlockAll = true;
  a.hiddenOpenings = ["some-world"];
  return { v: 5, activeId: "k2", profiles: [a, newProfile("k2", "Test Player B", "starter", "turtle")] };
}

describe("backup", () => {
  it("round-trips a backup file", () => {
    const file = makeBackup(sample(), new Date("2026-12-13T09:00:00Z"));
    expect(file.kind).toBe(BACKUP_KIND);
    const res = parseBackupText(JSON.stringify(file));
    expect(res).toEqual({ ok: true, state: sample() });
  });

  it("accepts a v4 backup (no hidden openings) and drops a broken hidden list", () => {
    const v4 = JSON.parse(JSON.stringify(sample())) as { v: number; profiles: Record<string, unknown>[] };
    v4.v = 4;
    delete v4.profiles[0].hiddenOpenings;
    v4.profiles[1].hiddenOpenings = ["some-world", 7, "", null];
    const res = parseBackup(v4);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.v).toBe(5);
    expect(res.state.profiles[0].hiddenOpenings).toEqual([]);
    expect(res.state.profiles[0].nodes).toEqual(sample().profiles[0].nodes);
    expect(res.state.profiles[1].hiddenOpenings).toEqual(["some-world"]);
  });

  it("names the file by local date", () => {
    expect(backupFilename(new Date(2026, 11, 3))).toBe("opening-quest-backup-2026-12-03.json");
  });

  it("accepts a bare profiles state and migrates a v1 one", () => {
    const res = parseBackup({ v: 1, activeId: "p1", profiles: [{ id: "p1", name: "Test Player A", xp: 40, nodes: {} }] });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.v).toBe(5);
    expect(res.state.profiles[0]).toMatchObject({ name: "Test Player A", xp: 40, level: "starter", missed: [], cards: {}, unlockAll: false });
  });

  it("refuses things that aren't our backups", () => {
    expect(parseBackupText("not json").ok).toBe(false);
    expect(parseBackup(null).ok).toBe(false);
    expect(parseBackup([1, 2]).ok).toBe(false);
    expect(parseBackup({ version: 1, levels: {} }).ok).toBe(false); // another app's progress file
    expect(parseBackup({ kind: "something-else", version: 1, data: sample() }).ok).toBe(false);
    expect(parseBackup({ kind: BACKUP_KIND, version: 99, data: sample() }).ok).toBe(false);
    expect(parseBackup({ v: 6, profiles: sample().profiles }).ok).toBe(false);
    expect(parseBackup({ v: 2, activeId: "x", profiles: [] }).ok).toBe(false);
  });

  it("refuses damaged or duplicate profiles", () => {
    expect(parseBackup({ v: 2, profiles: [{ name: "Test Player A" }] }).ok).toBe(false);
    expect(parseBackup({ v: 2, profiles: [{ id: "k1", name: 7 }] }).ok).toBe(false);
    expect(parseBackup({ v: 2, profiles: [{ id: "k1", name: "Test Player A" }, { id: "k1", name: "Test Player B" }] }).ok).toBe(false);
  });

  it("drops broken fields instead of trusting them", () => {
    const res = parseBackup({
      v: 2,
      activeId: "missing",
      profiles: [
        {
          id: "k1",
          name: "Test Player A",
          level: "grandmaster",
          xp: "lots",
          days: ["2026-12-01", "yesterday"],
          nodes: { a: { completed: true, bestStars: 9, crown: "platinum", plays: -2 }, b: "bad" },
          missed: [{ id: "m1", fen: "not a fen", kind: "blunder", playedSan: "e4" }, { id: "m2", fen: after("e4"), kind: "nonsense", playedSan: "e5" }],
          cards: { c: { fen: "nope", fsrs: {} } },
          recentBoss: [3, "x", 7],
          unlockAll: "yes",
        },
      ],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.activeId).toBe("k1");
    expect(res.state.profiles[0]).toMatchObject({
      level: "starter",
      xp: 0,
      days: ["2026-12-01"],
      nodes: { a: { completed: true, bestStars: 3, crown: "none", plays: 0 } },
      missed: [],
      cards: {},
      recentBoss: [3],
      unlockAll: false,
    });
  });
});

describe("backup: belts and stats (v3)", () => {
  it("keeps stats, belt and beaten mistakes; fills them in for older backups", () => {
    const s = sample();
    s.profiles[0].stats = { ...s.profiles[0].stats, free: 7, comebacks: 2 };
    s.profiles[0].belt = "yellow";
    s.profiles[0].missed[0].beatenAt = "2026-12-10T10:00:00.000Z";
    const res = parseBackup(JSON.parse(JSON.stringify(makeBackup(s, new Date("2026-12-13T09:00:00Z")))));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const a = res.state.profiles.find((p) => p.id === "k1")!;
    expect(a.stats.free).toBe(7);
    expect(a.belt).toBe("yellow");
    expect(a.missed[0].beatenAt).toBe("2026-12-10T10:00:00.000Z");
    const old = parseBackup({ v: 2, activeId: "k1", profiles: [{ id: "k1", name: "Test Player A", days: ["2026-12-01", "2026-12-02"] }] });
    expect(old.ok && old.state.profiles[0].stats.playDays).toBe(2);
    expect(old.ok && old.state.profiles[0].belt).toBe("white");
  });

  it("keeps smaller mistakes and what had happened before them, and drops a broken context", () => {
    const s = sample();
    const m = { ...s.profiles[0].missed[0], kind: "slip" as const, context: { prevPlayedCp: 25, last: { to: "f4" as const, captured: "b" as const } } };
    s.profiles[0].missed = [m, { ...m, id: "m2" }];
    s.profiles[0].cards = { "missed:m1": { ...s.profiles[0].cards.c1, id: "missed:m1", source: "missed", slip: true, context: m.context } };
    const file = JSON.parse(JSON.stringify(makeBackup(s))) as { state?: unknown };
    expect(parseBackup(file)).toEqual({ ok: true, state: s });
    const text = JSON.stringify(file).replaceAll('"to":"f4"', '"to":"z9"').replaceAll('"prevPlayedCp":25', '"prevPlayedCp":"x"');
    const res = parseBackupText(text);
    expect(res.ok && res.state.profiles[0].missed[0].context).toEqual({});
  });

  it("keeps an Advanced player's level", () => {
    const s = sample();
    s.profiles[1].level = "advanced";
    const res = parseBackup(JSON.parse(JSON.stringify(makeBackup(s))));
    expect(res.ok && res.state.profiles[1].level).toBe("advanced");
  });

  it("restores a backup made before the kid → player rename", () => {
    // A v3 file as the app wrote it: the side is `kidColor`.
    const v3 = JSON.parse(JSON.stringify(makeBackup(sample(), new Date("2026-12-13T09:00:00Z")).data).replaceAll("playerColor", "kidColor"));
    v3.v = 3;
    expect(JSON.stringify(v3)).not.toContain("playerColor");
    const res = parseBackup({ kind: BACKUP_KIND, version: 1, savedAt: "2026-12-13T09:00:00.000Z", data: v3 });
    expect(res).toEqual({ ok: true, state: sample() });
  });
});
