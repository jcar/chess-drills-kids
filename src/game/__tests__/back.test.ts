// The Back button: one tap takes back the player's last move and the reply to it.

import { afterAll, describe, expect, it, vi } from "vitest";
import { createNodeEngine } from "../../../scripts/lib/nodeEngine.ts";
import caro from "../../plugins/openings/caro-kann/index.ts";
import { noteText } from "../../components/lesson/moveNote.ts";
import { LessonController } from "../LessonController.ts";
import type { Level } from "../levels.ts";
import { seededRng } from "../rng.ts";

// No sound under Node: every line is over at once.
vi.mock("../../audio/VoiceCoach.ts", () => ({ speak: async () => {}, stopSpeaking: () => {}, isSpeaking: () => false, onSpeakingChange: () => () => {} }));

const engine = createNodeEngine();
afterAll(() => engine.dispose());

const make = (level: Level) =>
  new LessonController(caro, caro.nodes[0], {
    engine,
    explorer: null,
    level: () => level,
    threatStreak: () => 20,
    onThreatSpot: () => {},
    onMissed: () => {},
    onFinished: () => null,
    speaking: { now: () => false, subscribe: () => () => {} },
    rng: seededRng(5),
  });
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 25));
  expect(ok()).toBe(true);
};
const ready = (c: LessonController) => until(() => !c.state.busy && c.state.fen.split(" ")[1] === "b");

describe("Back", () => {
  it("Build: restores the position, count, points and arrow; nothing to undo at the start", async () => {
    const c = make("starter");
    void c.startStage("guided");
    await ready(c);
    expect(c.state.canGoBack).toBe(false);
    c.goBack();
    const start = c.state.fen;
    // The first arrow is from the lesson's own line, so it is there at once.
    expect(c.state.hintShapes[0]).toMatchObject({ orig: "c7", dest: "c6" });
    await c.playerMove("c7", "c6");
    await ready(c);
    expect(c.state).toMatchObject({ playerMoves: 1, canGoBack: true, note: { san: "c6", verdict: "great" } });
    expect(c.state.xp).toBeGreaterThan(0);
    c.goBack();
    expect(c.state).toMatchObject({ fen: start, playerMoves: 0, xp: 0, streak: 0, canGoBack: false, note: null, busy: false });
    expect(c.state.moves).toEqual(["e4"]);
    expect(c.state.hintShapes[0]).toMatchObject({ orig: "c7", dest: "c6" });
    // And the lesson carries on from there.
    await c.playerMove("c7", "c6");
    await ready(c);
    expect(c.state.playerMoves).toBe(1);
    c.dispose();
  }, 30_000);

  it("Boss: uses a take-back, and stops when they run out", async () => {
    const c = make("club");
    void c.startStage("boss");
    await ready(c);
    expect(c.state.takeBacksLeft).toBe(1);
    await c.playerMove("c7", "c6");
    await ready(c);
    expect(c.state.canGoBack).toBe(true);
    c.goBack();
    expect(c.state.takeBacksLeft).toBe(0);
    await c.playerMove("c7", "c6");
    await ready(c);
    expect(c.state.canGoBack).toBe(false);
    const fen = c.state.fen;
    c.goBack();
    expect(c.state.fen).toBe(fen);
    c.dispose();
  }, 30_000);
});

describe("the note on a move (Advanced)", () => {
  it("names a stronger move only when the move stands", () => {
    expect(noteText({ san: "c6", verdict: "great", bestSan: null, undone: false })).toBe("c6: good move.");
    expect(noteText({ san: "Bg4", verdict: "slip", bestSan: "dxe4", undone: false })).toBe("Bg4: a little weak. Stronger: dxe4.");
    expect(noteText({ san: "Bg4", verdict: "missed-mate", bestSan: "Qh4#", undone: true })).toBe("Bg4: misses checkmate. Taken back.");
  });
});
