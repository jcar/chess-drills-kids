import { describe, expect, it } from "vitest";
import { pickWarmup, ROTATION, WARMUP_IDS, warmupStars } from "../schedule.ts";

describe("warm-up rotation", () => {
  it("starts with a Free-Piece Hunt and never repeats a game back to back", () => {
    for (const level of ["starter", "club"] as const) {
      expect(pickWarmup(level, 0)).toBe("free-piece");
      const r = ROTATION[level];
      for (let i = 0; i < r.length; i++) expect(r[i]).not.toBe(r[(i + 1) % r.length]);
    }
  });

  it("every game appears for every level", () => {
    for (const level of ["starter", "club"] as const) for (const id of WARMUP_IDS) expect(ROTATION[level]).toContain(id);
  });

  it("Advanced gets the puzzle hunts only, never the mini-games", () => {
    expect(new Set(ROTATION.advanced)).toEqual(new Set(["free-piece", "mate-in-one"]));
    for (let i = 0; i < 12; i++) expect(["free-piece", "mate-in-one"]).toContain(pickWarmup("advanced", i));
  });

  it("Starter leans on Free-Piece Hunt and Hungry Horse", () => {
    const count = (id: string) => ROTATION.starter.filter((x) => x === id).length;
    const favored = count("free-piece") + count("hungry-horse");
    expect(favored).toBeGreaterThanOrEqual(ROTATION.starter.length * 0.7);
    expect(count("free-piece")).toBeGreaterThan(count("mate-in-one"));
    expect(count("hungry-horse")).toBeGreaterThan(count("pawn-game"));
  });

  it("cycles", () => {
    const n = ROTATION.club.length;
    expect(pickWarmup("club", n + 1)).toBe(pickWarmup("club", 1));
  });

  it("stars grow with the score", () => {
    expect(warmupStars("free-piece", 0)).toBe(0);
    expect(warmupStars("free-piece", 1)).toBe(1);
    expect(warmupStars("free-piece", 6)).toBe(3);
    expect(warmupStars("pawn-game", 2)).toBe(2);
  });
});
