// A boss game's smaller mistakes join the daily review when it ends (LessonController.lookBack).

import { Chess } from "chess.js";
import { afterAll, expect, it, vi } from "vitest";
import { createNodeEngine } from "../../../scripts/lib/nodeEngine.ts";
import caro from "../../plugins/openings/caro-kann/index.ts";
import type { MissedPosition } from "../../store/useProfileStore.ts";
import { LessonController } from "../LessonController.ts";
import { seededRng } from "../rng.ts";

vi.mock("../../audio/VoiceCoach.ts", () => ({ speak: async () => {}, stopSpeaking: () => {}, isSpeaking: () => false, onSpeakingChange: () => () => {} }));

const engine = createNodeEngine();
const judge = createNodeEngine();
afterAll(() => {
  engine.dispose();
  judge.dispose();
});

it("saves what the look-back shows, once each, with what came before", async () => {
  const saved: Omit<MissedPosition, "id" | "at">[] = [];
  const c = new LessonController(caro, caro.nodes.find((n) => n.kind === "boss")!, {
    engine,
    explorer: null,
    level: () => "advanced",
    threatStreak: () => 20,
    onThreatSpot: () => {},
    onMissed: (m) => saved.push(m),
    onFinished: () => null,
    speaking: { now: () => false, subscribe: () => () => {} },
    rng: seededRng(5),
  });
  void c.startStage("boss");
  const until = async (ok: () => boolean) => {
    for (let i = 0; i < 800 && !ok(); i++) await new Promise((r) => setTimeout(r, 25));
    expect(ok()).toBe(true);
  };
  for (let i = 0; i < 20; i++) {
    await until(() => c.state.phase !== "boss" || (!c.state.busy && c.state.fen.split(" ")[1] === "b"));
    if (c.state.phase !== "boss") break;
    // Every third move is a little weak: about a pawn worse than the best.
    const lines = (await judge.analyze(c.state.fen, { depth: 10, multiPV: 30 })).lines;
    const weak = i % 3 === 2 ? lines.find((l) => lines[0].cp - l.cp >= 110 && lines[0].cp - l.cp <= 170) : undefined;
    const uci = (weak ?? lines[0]).uci;
    const graded = c.state.graded;
    void c.playerMove(uci.slice(0, 2) as never, uci.slice(2, 4) as never);
    await until(() => c.state.graded > graded);
    if (c.state.offer) void c.declineTakeBack();
  }
  await until(() => c.state.phase !== "boss" && c.state.stars !== null);
  const shown = c.state.moments.filter((m) => m.kind === "mistake");
  const slips = saved.filter((m) => m.kind === "slip");
  expect(slips.length).toBeGreaterThan(0);
  expect(slips.length).toBeLessThanOrEqual(3);
  for (const s of slips) {
    const m = shown.find((x) => x.fen === s.fen)!;
    expect(m.san).toBe(s.playedSan);
    expect(s.context).toEqual({ prevPlayedCp: m.prevPlayedCp, last: m.last });
    expect(new Chess(s.fen).moves()).toContain(s.bestSan);
    expect(s.bestSan).not.toBe(s.playedSan);
  }
  // Everything the look-back shows is in the review, as one kind or another.
  for (const m of shown) expect(saved.some((s) => s.fen === m.fen)).toBe(true);
  c.dispose();
}, 90_000);
