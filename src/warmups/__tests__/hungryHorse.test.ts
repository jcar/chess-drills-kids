import { describe, expect, it } from "vitest";
import { fewestJumps, horseFen, horseStars, HORSE_LEVELS, jumpDistances, knightJumps, makeHorseLayout, nextJumpToward } from "../hungryHorse.ts";
import { seededRng } from "../../game/rng.ts";

describe("Hungry Horse", () => {
  it("knight jumps stay on the board", () => {
    expect(knightJumps("a1").sort()).toEqual(["b3", "c2"]);
    expect(knightJumps("d4")).toHaveLength(8);
  });

  it("jump distances are knight distances", () => {
    const d = jumpDistances("a1");
    expect(d.get("a1")).toBe(0);
    expect(d.get("b3")).toBe(1);
    expect(d.get("b2")).toBe(4);
    expect(d.get("h8")).toBe(6);
  });

  it("fewest jumps picks the best eating order", () => {
    expect(fewestJumps("d4", [])).toBe(0);
    expect(fewestJumps("d4", ["e6"])).toBe(1);
    // e6 is one jump, then g7 one more; the other order costs more.
    expect(fewestJumps("d4", ["g7", "e6"])).toBe(2);
    // d4 → c2 → a1.
    expect(fewestJumps("d4", ["a1", "c2"])).toBe(2);
  });

  it("the hint jump is on a shortest path", () => {
    const targets = ["g7", "e6"] as const;
    const next = nextJumpToward("d4", [...targets])!;
    expect(1 + fewestJumps(next, targets.filter((t) => t !== next))).toBe(fewestJumps("d4", [...targets]));
  });

  it("each level's layout matches its spec, and levels get harder", () => {
    const rng = seededRng(4);
    HORSE_LEVELS.forEach((spec, level) => {
      for (let i = 0; i < 5; i++) {
        const l = makeHorseLayout(level, rng);
        expect(l.snacks).toHaveLength(spec.snacks);
        expect(l.snacks).not.toContain(l.knight);
        expect(l.snacks.every((s) => s[1] !== "1" && s[1] !== "8")).toBe(true);
        expect(l.best).toBe(fewestJumps(l.knight, l.snacks));
        expect(l.best).toBeGreaterThanOrEqual(spec.minJumps);
        expect(l.best).toBeLessThanOrEqual(spec.maxJumps);
      }
    });
    for (let i = 1; i < HORSE_LEVELS.length; i++) expect(HORSE_LEVELS[i].minJumps).toBeGreaterThanOrEqual(HORSE_LEVELS[i - 1].minJumps);
    expect(makeHorseLayout(99, rng).snacks).toHaveLength(HORSE_LEVELS.at(-1)!.snacks);
  });

  it("stars reward the shortest path", () => {
    expect(horseStars(3, 3)).toBe(3);
    expect(horseStars(5, 3)).toBe(2);
    expect(horseStars(6, 3)).toBe(1);
  });

  it("draws a knight and snacks", () => {
    expect(horseFen("a1", ["h8"])).toBe("7p/8/8/8/8/8/8/N7 w - - 0 1");
  });
});
