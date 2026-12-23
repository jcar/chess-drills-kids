import { describe, expect, it } from "vitest";
import london from "../../../plugins/openings/london-system/index.ts";
import type { OpeningNode, OpeningPlugin } from "../../../plugins/types.ts";
import { newProfile } from "../../../store/useProfileStore.ts";
import { MATE_LESSONS } from "../../../mates/lessons.ts";
import { TACTIC_LESSONS } from "../../../tactics/puzzles.ts";
import { pickWarmup } from "../../../warmups/schedule.ts";
import { nextLesson, nextStep, sessionStars } from "../plan.ts";

const n = (id: string, order: number, kind: OpeningNode["kind"] = "concept"): OpeningNode => ({ ...london.nodes[0], id: `london-system.${id}`, order, kind });
const world: OpeningPlugin = { ...london, nodes: [n("a", 1), n("b", 2), n("boss", 3, "boss")] };
const done = { completed: true, bestStars: 1, crown: "bronze" as const, plays: 1 };

describe("daily session plan", () => {
  it("warm-up → shield check only when something is due → pick world → lesson → done", () => {
    expect(nextStep("warmup", 2)).toBe("shield");
    expect(nextStep("warmup", 0)).toBe("pick-world");
    expect(nextStep("shield", 0)).toBe("pick-world");
    expect(nextStep("pick-world", 0)).toBe("lesson");
    expect(nextStep("lesson", 0)).toBe("done");
    expect(nextStep("done", 5)).toBe("done");
  });

  it("the next lesson is the world's first unfinished one, then its boss", () => {
    const p = newProfile("p1", "P");
    expect(nextLesson(world.nodes, p).id).toBe("london-system.a");
    expect(nextLesson(world.nodes, { ...p, nodes: { "london-system.a": done } }).id).toBe("london-system.b");
    const all = { ...p, nodes: Object.fromEntries(world.nodes.map((x) => [x.id, done])) };
    expect(nextLesson(world.nodes, all).id).toBe("london-system.boss");
  });

  it("Tactics and Finish the Game go the same way", () => {
    const p = newProfile("p1", "P");
    for (const lessons of [TACTIC_LESSONS, MATE_LESSONS] as { id: string; kind: string }[][]) {
      const after = (n: number) => nextLesson(lessons, { ...p, nodes: Object.fromEntries(lessons.slice(0, n).map((l) => [l.id, done])) });
      lessons.forEach((l, i) => expect(after(i).id).toBe(l.id));
      expect(after(lessons.length).kind).toBe("boss");
    }
  });

  it("one star per part done", () => {
    expect(sessionStars({ warmup: true, shield: true, lesson: true })).toBe(3);
    expect(sessionStars({ warmup: true, shield: false, lesson: false })).toBe(1);
  });

  it("a brand-new Starter player opens with a Free-Piece Hunt, then Hungry Horse", () => {
    expect(pickWarmup("starter", 0)).toBe("free-piece");
    expect(pickWarmup("starter", 1)).toBe("hungry-horse");
  });
});
