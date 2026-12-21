import { describe, expect, it } from "vitest";
import { after, START_FEN } from "../../../chess/position.ts";
import { movePairs } from "../moveList.ts";

describe("movePairs", () => {
  it("numbers moves from the start", () => {
    expect(movePairs(START_FEN, ["d4", "d5", "Bf4"])).toEqual([
      { n: 1, white: { san: "d4", index: 0 }, black: { san: "d5", index: 1 } },
      { n: 2, white: { san: "Bf4", index: 2 } },
    ]);
    expect(movePairs(START_FEN, [])).toEqual([]);
  });

  it("carries on from a lesson that starts a few moves in", () => {
    const fen = after("d4 d5 Bf4 Nf6 e3");
    expect(movePairs(fen, ["e6", "Nf3"])).toEqual([
      { n: 3, black: { san: "e6", index: 0 } },
      { n: 4, white: { san: "Nf3", index: 1 } },
    ]);
  });
});
