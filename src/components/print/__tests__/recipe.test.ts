// Recipe cards: every installed world yields a legal recipe for its own side.

import { describe, expect, it } from "vitest";
import { PLUGINS } from "../../../plugins/registry.ts";
import type { OpeningPlugin } from "../../../plugins/types.ts";
import { readFileSync } from "node:fs";
import { parsePieceImages } from "../pieces.ts";
import { buildRecipe, recipeMoves } from "../recipe.ts";

describe("recipe cards", () => {
  it("finds all twelve piece pictures in chessground's piece set", () => {
    // Vitest stubs CSS imports, so read the file the app imports with ?raw.
    const PIECE_IMAGES = parsePieceImages(readFileSync("node_modules/@lichess-org/chessground/assets/chessground.cburnett.css", "utf8"));
    expect(Object.keys(PIECE_IMAGES).sort()).toEqual(["bb", "bk", "bn", "bp", "bq", "br", "wb", "wk", "wn", "wp", "wq", "wr"]);
    expect(Object.values(PIECE_IMAGES).every((u) => u.startsWith("data:image/svg+xml"))).toBe(true);
  });

  for (const plugin of PLUGINS) {
    it(`${plugin.id}: builds a recipe of the player's moves`, () => {
      const r = buildRecipe(plugin);
      expect(r.color).toBe(plugin.playerColor);
      expect(r.steps.length).toBeGreaterThan(2);
      expect(r.steps.map((s) => s.n)).toEqual(r.steps.map((_, i) => i + 1));
    });
  }

  it("prefers the plugin's recipe and draws the rook hop when castling", () => {
    const base = PLUGINS[0];
    const plugin: OpeningPlugin = { ...base, playerColor: "w", recipe: "1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3 Be7 5. Bd3 O-O 6. O-O" };
    expect(recipeMoves(plugin).moves).toHaveLength(11);
    const r = buildRecipe(plugin);
    expect(r.steps.map((s) => s.san)).toEqual(["d4", "Bf4", "e3", "Nf3", "Bd3", "O-O"]);
    expect(r.steps.at(-1)).toMatchObject({ piece: "k", from: "e1", to: "g1", rook: { from: "h1", to: "f1" } });
  });

  it("falls back to the first node's lead-in + blueprint for Black", () => {
    const base = PLUGINS[0];
    const node = { ...base.nodes[0], leadInOpponentMoveSan: "e4", blueprintSteps: ["c6", "d4", "d5"].map((moveSan) => ({ moveSan, shapes: [] })) };
    const plugin: OpeningPlugin = { ...base, playerColor: "b", recipe: undefined, nodes: [node] };
    const r = buildRecipe(plugin);
    expect(r.steps.map((s) => s.san)).toEqual(["c6", "d5"]);
  });
});

describe("recipe stages (a few arrows per board)", () => {
  it("puts at most five moves on a board and castling on its own", async () => {
    const { recipeStages } = await import("../recipe.ts");
    for (const plugin of PLUGINS) {
      const stages = recipeStages(buildRecipe(plugin));
      expect(stages.flatMap((s) => s.steps.map((x) => x.n))).toEqual(buildRecipe(plugin).steps.map((x) => x.n));
      for (const st of stages) {
        expect(st.steps.length).toBeLessThanOrEqual(5);
        if (st.steps.some((x) => x.rook)) expect(st.steps).toHaveLength(1);
      }
    }
  });
});
