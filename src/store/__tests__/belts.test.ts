import { describe, expect, it } from "vitest";
import { BELTS, beltProgress, earnedBelt, nextBeltProgress, soloChallengeOn, type GoalKind } from "../../game/belts.ts";
import { GOAL_ICON } from "../../components/belts/goalIcons.ts";
import { BELT_MEANS, BELT_NAME, GOAL_HOW, goalTitle } from "../../components/belts/goalText.ts";
import { GOAL_LINES } from "../../lines/progress.ts";
import { emptyStats, newProfile, type Profile } from "../useProfileStore.ts";

const BOSSES = ["w1.boss", "w2.boss"];
const player = (patch: Partial<Profile["stats"]> = {}, nodes: Profile["nodes"] = {}): Profile => ({ ...newProfile("k1", "Test Player A"), stats: { ...emptyStats(), ...patch }, nodes });
const done = (ids: string[], crown: "bronze" | "silver" | "gold" = "bronze") => Object.fromEntries(ids.map((id) => [id, { completed: true, bestStars: 2, crown, plays: 1 }]));

describe("belts", () => {
  it("are in order, each later belt has 3–4 goals, and goals only grow", () => {
    expect(BELTS.map((b) => b.id)).toEqual(["white", "yellow", "orange", "green", "blue", "purple", "brown", "black"]);
    for (const b of BELTS.slice(1)) {
      expect(b.goals.length).toBeGreaterThanOrEqual(3);
      expect(b.goals.length).toBeLessThanOrEqual(4);
    }
    const best: Record<string, number> = {};
    for (const b of BELTS)
      for (const g of b.goals) {
        expect(g.n).toBeGreaterThanOrEqual(best[g.kind] ?? 0);
        best[g.kind] = g.n;
      }
  });

  it("everyone starts white; yellow needs a lesson, 3 dangers spotted and 2 free pieces", () => {
    expect(earnedBelt(player(), BOSSES)).toBe("white");
    expect(earnedBelt(player({ threats: 3, free: 2 }), BOSSES)).toBe("white");
    expect(earnedBelt(player({ threats: 3, free: 2 }, done(["a"])), BOSSES)).toBe("yellow");
  });

  it("can earn more than one belt at once (a restored backup) but never skips a goal", () => {
    const p = player({ threats: 3, free: 2, mates: 3, realBoard: 1, playDays: 3 }, done(["a", "b", "c"]));
    expect(earnedBelt(p, BOSSES)).toBe("orange");
    expect(earnedBelt({ ...p, stats: { ...p.stats, realBoard: 0 } }, BOSSES)).toBe("yellow");
  });

  it("counts crowns only on boss nodes", () => {
    const p = { ...player(), belt: "green" as const, stats: { ...emptyStats(), soloBoss: 1, mates: 10, playDays: 10 } };
    expect(nextBeltProgress({ ...p, nodes: done(["a"], "gold") }, BOSSES)!.goals.find((g) => g.kind === "bossCrowns")!.have).toBe(0);
    expect(earnedBelt({ ...p, nodes: done(["w1.boss"], "silver") }, BOSSES)).toBe("blue");
  });

  it("shows progress capped at the goal and issues the solo challenge only when the next belt asks", () => {
    const p = { ...player({ mates: 40 }), belt: "green" as const };
    const next = nextBeltProgress(p, BOSSES)!;
    expect(next.belt.id).toBe("blue");
    expect(next.goals.find((g) => g.kind === "mates")).toMatchObject({ have: 10, done: true });
    expect(soloChallengeOn(p, BOSSES)).toBe(true);
    expect(soloChallengeOn({ ...p, stats: { ...p.stats, soloBoss: 1 } }, BOSSES)).toBe(false);
    expect(soloChallengeOn(player(), BOSSES)).toBe(false);
    expect(nextBeltProgress({ ...player(), belt: "black" }, BOSSES)).toBeNull();
  });
});

describe("the belt screen's view of any belt", () => {
  const orange = (): Profile => ({
    ...player({ threats: 9, free: 6, mates: 4, realBoard: 1, playDays: 5, cleanBoss: 1 }, done(["a", "b", "c", "d"])),
    belt: "orange",
    beltHistory: [
      { id: "yellow", at: "2026-12-14T10:00:00Z" },
      { id: "orange", at: "2026-12-19T10:00:00Z" },
    ],
  });

  it("says where each belt stands: earned, worn now, next, later", () => {
    expect(BELTS.map((b) => beltProgress(orange(), b.id, BOSSES).state)).toEqual(["earned", "earned", "current", "next", "later", "later", "later", "later"]);
    expect(BELTS.map((b) => beltProgress(player(), b.id, BOSSES).state)).toEqual(["current", "next", "later", "later", "later", "later", "later", "later"]);
    expect(beltProgress({ ...player(), belt: "black" }, "black", BOSSES).state).toBe("current");
  });

  it("the next belt matches nextBeltProgress, with its goals counted", () => {
    const green = beltProgress(orange(), "green", BOSSES);
    expect(green.goals).toEqual(nextBeltProgress(orange(), BOSSES)!.goals);
    expect(green.goals.map((g) => [g.kind, g.have, g.n, g.done])).toEqual([
      ["lessons", 4, 5, false],
      ["cleanBoss", 1, 1, true],
      ["free", 6, 10, false],
      ["comebacks", 0, 1, false],
    ]);
    expect(green.done).toBe(1);
    expect(green.earnedAt).toBeNull();
  });

  it("a belt already earned shows every goal done, with the day it was earned if the app saw it", () => {
    const yellow = beltProgress(orange(), "yellow", BOSSES);
    expect(yellow.goals.every((g) => g.done && g.have === g.n)).toBe(true);
    expect(yellow.done).toBe(yellow.goals.length);
    expect(yellow.earnedAt).toBe("2026-12-14T10:00:00Z");
    // White was never "earned", and a restored backup may carry a belt with no date.
    expect(beltProgress(orange(), "white", BOSSES)).toMatchObject({ goals: [], done: 0, earnedAt: null });
    expect(beltProgress({ ...orange(), beltHistory: [] }, "orange", BOSSES).earnedAt).toBeNull();
  });

  it("a later belt shows what already counts toward it, capped at what it asks", () => {
    const black = beltProgress(orange(), "black", BOSSES);
    expect(black.goals.find((g) => g.kind === "playDays")).toMatchObject({ have: 5, n: 30, done: false });
    const purple = beltProgress({ ...orange(), stats: { ...orange().stats, threats: 99 } }, "purple", BOSSES);
    expect(purple.goals.find((g) => g.kind === "threats")).toMatchObject({ have: 30, n: 30, done: true });
  });

  it("every belt and every goal has its words, picture and spoken line", () => {
    const kinds = new Set<GoalKind>();
    for (const b of BELTS) {
      expect(BELT_NAME[b.id]).toBeTruthy();
      expect(BELT_MEANS[b.id].length).toBeGreaterThan(10);
      for (const g of b.goals) {
        kinds.add(g.kind);
        // The number a goal asks for is in its title (words for one).
        expect(goalTitle(g.kind, g.n)).toMatch(g.n === 1 ? /\b(a|one)\b/ : new RegExp(`\\b${g.n}\\b`));
        expect(goalTitle(g.kind, g.n).length).toBeLessThanOrEqual(48);
      }
    }
    for (const kind of kinds) {
      expect(GOAL_HOW[kind].length).toBeGreaterThan(20);
      expect(GOAL_HOW[kind].length).toBeLessThanOrEqual(110);
      expect(GOAL_ICON[kind]).toBeTruthy();
      expect(GOAL_LINES[kind].voiceText).toBeTruthy();
    }
  });
});
