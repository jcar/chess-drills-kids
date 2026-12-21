import { describe, expect, it } from "vitest";
import { BELTS, earnedBelt, nextBeltProgress, soloChallengeOn } from "../../game/belts.ts";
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
