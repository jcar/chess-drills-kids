import { describe, expect, it } from "vitest";
import { parseInfoLine } from "../uci.ts";
import { forColor, isMateScore, mateToCp } from "../score.ts";

describe("parseInfoLine", () => {
  it("reads depth, multipv, cp score and the full pv", () => {
    const p = parseInfoLine("info depth 10 seldepth 14 multipv 2 score cp 18 nodes 34025 nps 829878 hashfull 10 time 41 pv g1f3 c8f5 c2c4");
    expect(p).toEqual({ depth: 10, multipv: 2, line: { uci: "g1f3", pv: ["g1f3", "c8f5", "c2c4"], cp: 18, mate: null } });
  });

  it("maps mate scores to large cp values", () => {
    const p = parseInfoLine("info depth 5 multipv 1 score mate -2 nodes 10 pv e1f1 d8h4");
    expect(p?.line.mate).toBe(-2);
    expect(p?.line.cp).toBe(-(10_000 - 100));
  });

  it("skips bound lines and lines without a pv", () => {
    expect(parseInfoLine("info depth 8 multipv 1 score cp 30 upperbound nodes 5 pv e2e4")).toBeNull();
    expect(parseInfoLine("info string NNUE evaluation using nn.nnue")).toBeNull();
  });
});

describe("scores", () => {
  it("prefers faster mates and treats mate 0 as lost", () => {
    expect(mateToCp(1)).toBeGreaterThan(mateToCp(3));
    expect(mateToCp(-1)).toBeLessThan(mateToCp(-3));
    expect(mateToCp(0)).toBe(-10_000);
    expect(isMateScore(mateToCp(7))).toBe(true);
    expect(isMateScore(900)).toBe(false);
  });

  it("flips side-to-move scores to the player's view", () => {
    expect(forColor(50, "w", "w")).toBe(50);
    expect(forColor(50, "b", "w")).toBe(-50);
  });
});
