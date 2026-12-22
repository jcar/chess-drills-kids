// Every registered plugin, whatever it is, must meet the contract.

import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { PLUGINS, PLUGIN_ERRORS } from "../registry.ts";
import { pluginLines, wordCount, MAX_WORDS } from "../validate.ts";
import { sanList } from "../../chess/position.ts";
import { CORE_LINES } from "../../lines/core.ts";

describe("plugin registry", () => {
  it("finds at least one plugin and they validate", () => {
    expect(PLUGINS.length).toBeGreaterThan(0);
    expect(PLUGIN_ERRORS).toEqual([]);
  });

  it("plugin ids and orders are unique", () => {
    expect(new Set(PLUGINS.map((p) => p.id)).size).toBe(PLUGINS.length);
    expect(new Set(PLUGINS.map((p) => p.order)).size).toBe(PLUGINS.length);
  });

  it("voice ids are unique across the whole app", () => {
    const all = [...CORE_LINES, ...PLUGINS.flatMap(pluginLines)];
    const byId = new Map<string, string>();
    for (const l of all) {
      const prev = byId.get(l.voiceId);
      if (prev !== undefined) expect(prev).toBe(l.voiceText);
      byId.set(l.voiceId, l.voiceText);
    }
    for (const l of CORE_LINES) expect(wordCount(l.voiceText)).toBeLessThanOrEqual(MAX_WORDS);
  });
});

for (const plugin of PLUGINS) {
  describe(`plugin ${plugin.id}`, () => {
    it("the opening name and lesson book names are short on-screen text", () => {
      for (const name of [plugin.title, ...plugin.nodes.map((n) => n.bookName)]) {
        if (name === undefined) continue;
        expect(name.trim()).toBe(name);
        expect(name.length).toBeGreaterThan(0);
        expect(name.length).toBeLessThanOrEqual(64);
      }
    });

    for (const node of plugin.nodes) {
      describe(node.id, () => {
        const positions = [node.startingFen, ...node.engineCheckedLines.map((l) => {
          const g = new Chess(node.startingFen);
          for (const s of sanList(l)) g.move(s);
          return g.fen();
        })];

        it("predicates are pure: same answer twice, inputs untouched", () => {
          for (const fen of positions) {
            const before = new Chess(fen);
            const moves = before.moves();
            for (const san of moves.slice(0, 12)) {
              const a = new Chess(fen);
              const b = new Chess(fen);
              b.move(san);
              const [fa, fb] = [a.fen(), b.fen()];
              const r1 = node.isThemeMove?.(a, b, san);
              const r2 = node.isThemeMove?.(a, b, san);
              expect(r1).toBe(r2);
              expect(JSON.stringify(node.detectHabitTrap?.(a, b, san))).toBe(JSON.stringify(node.detectHabitTrap?.(a, b, san)));
              expect([a.fen(), b.fen()]).toEqual([fa, fb]);
            }
            const c = new Chess(fen);
            node.guidedHintShapes?.(c);
            expect(c.fen()).toBe(fen);
          }
        });

        it("the blueprint line meets its own structure goal", () => {
          const g = new Chess(node.startingFen);
          const sans = node.blueprintSteps.map((s) => s.moveSan);
          for (const s of sans) g.move(s);
          const r = node.evaluateStructure(g, sans);
          expect(r.progressRatio).toBeGreaterThanOrEqual(0);
          expect(r.progressRatio).toBeLessThanOrEqual(1);
          expect(r.achieved).toBe(true);
        });

        it("hint shapes, when given, are on real squares", () => {
          for (const fen of positions) {
            for (const s of node.guidedHintShapes?.(new Chess(fen)) ?? []) {
              expect(s.orig).toMatch(/^[a-h][1-8]$/);
              if (s.dest) expect(s.dest).toMatch(/^[a-h][1-8]$/);
            }
          }
        });
      });
    }
  });
}
