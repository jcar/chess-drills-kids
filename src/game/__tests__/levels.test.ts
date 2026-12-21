// Levels: Starter and Club are exactly what the young players have always had;
// Advanced adds the reader's extras and is never entered or left automatically.

import { describe, expect, it } from "vitest";
import { adaptLevel, LEVELS } from "../levels.ts";
import { levelBlurb } from "../../components/parent/labels.ts";

describe("levels", () => {
  it("Starter and Club keep their settings", () => {
    expect(LEVELS.starter).toMatchObject({
      guidedExtra: 2,
      threatAlwaysUntil: 5,
      threatLaterChance: [0.5, 0.25],
      huntsInFreePlay: true,
      takeBacks: 3,
      touchMove: false,
      botTempScale: 1.4,
      botHangBonus: 0.08,
      clueIdleMs: 15_000,
      clueStepMs: 10_000,
      clueAfterWrong: 2,
    });
    expect(LEVELS.club).toMatchObject({
      guidedExtra: 0,
      threatAlwaysUntil: 3,
      threatLaterChance: [0.35, 0.15],
      huntsInFreePlay: false,
      takeBacks: 1,
      touchMove: true,
      botTempScale: 1,
      botHangBonus: 0,
      clueIdleMs: 30_000,
      clueStepMs: 15_000,
      clueAfterWrong: 3,
    });
  });

  it("only Advanced turns on text, notation, a tougher bot and tap-only clues", () => {
    for (const lv of ["starter", "club"] as const) {
      expect(LEVELS[lv]).toMatchObject({ captions: false, notation: false, botHangScale: 1, botDepthBonus: 0 });
      expect(LEVELS[lv].autoClue).not.toBe("never");
    }
    // Clues come by themselves everywhere at Starter, and outside boss games at Club (as before).
    expect(LEVELS.starter.autoClue).toBe("always");
    expect(LEVELS.club.autoClue).toBe("practice");
    expect(LEVELS.advanced).toMatchObject({ captions: true, notation: true, autoClue: "never" });
    expect(LEVELS.advanced.botDepthBonus).toBeGreaterThan(0);
    expect(LEVELS.advanced.botHangScale).toBeLessThan(1);
    expect(LEVELS.advanced.botTempScale).toBeLessThan(1);
  });

  it("the app moves players between Starter and Club only", () => {
    expect(adaptLevel("starter", [2, 3, 2])).toEqual({ level: "club", changed: "up" });
    expect(adaptLevel("club", [1, 0, 1])).toEqual({ level: "starter", changed: "down" });
    // Club never climbs to Advanced, however strong the games.
    expect(adaptLevel("club", [3, 3, 3])).toEqual({ level: "club", changed: null });
    // Advanced never drops, however rough the games.
    expect(adaptLevel("advanced", [0, 0, 0])).toEqual({ level: "advanced", changed: null });
    expect(adaptLevel("advanced", [3, 3, 3])).toEqual({ level: "advanced", changed: null });
  });

  it("the settings blurbs for Starter and Club read as before", () => {
    expect(levelBlurb(LEVELS.starter)).toBe("2 extra guided moves, Threat Check always on until 5 spots in a row, 3 take-backs per boss game, no touch-move, a gentler bot");
    expect(levelBlurb(LEVELS.club)).toBe("No extra guided moves, Threat Check always on until 3 spots in a row, 1 take-back per boss game, touch-move, a full-strength bot");
    expect(levelBlurb(LEVELS.advanced)).toContain("a tougher bot");
    expect(levelBlurb(LEVELS.advanced)).toContain("notation");
  });
});
