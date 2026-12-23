// The coach must never correct a move it asked for (SPEC §12, round 9).
// `npm run audit:advice` plays whole lessons to look for that; these are the fixed cases.

import { afterAll, describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { gradeMove, type LastMove, type Stage } from "../../engine/CoachEvaluator.ts";
import { after, sanList, sanToUci, START_FEN } from "../../chess/position.ts";
import { PLUGINS } from "../../plugins/registry.ts";
import { createNodeEngine } from "../../../scripts/lib/nodeEngine.ts";
import { advise, bookHint, isBookMove, reasonFor } from "../advice.ts";

const node = (id: string) => PLUGINS.flatMap((p) => p.nodes).find((n) => n.id === id)!;
const good = ["great", "gift"];
const OPTS = { depth: 10, movetime: 20_000, multiPV: 6 };

describe("advice (no engine)", () => {
  it("knows the lesson's own checked lines", () => {
    const n = node("caro-kann.helper-pawn");
    const fen = after("e4");
    expect(isBookMove(n, fen, "c7c6")).toBe(true);
    expect(isBookMove(n, fen, "g7g5")).toBe(false);
    expect(bookHint(n, fen)?.[0]).toMatchObject({ orig: "c7", dest: "c6" });
    // Off the lesson's lines there is nothing to draw until the engine has looked.
    expect(bookHint(n, after("e4 c6 Qh5"))).toBeNull();
  });
  it("Why?: what Watch said here, else praise that fits the position, else nothing", () => {
    const n = node("caro-kann.helper-pawn");
    expect(reasonFor(n, after("e4"), "c7c6")).toBe(n.blueprintSteps[1].voice);
    expect(reasonFor(n, after("e4"), "a7a6")).toBeNull();
    // Another lesson of the opening explains the move when this one doesn't.
    const other = node("caro-kann.advance-escape");
    const all = PLUGINS.find((p) => p.id === "caro-kann")!.nodes;
    expect(reasonFor(other, after("e4"), "c7c6", all)?.voiceText).toMatch(/helper pawn/i);
  });
});

describe("the coach stands by its advice (real Stockfish)", () => {
  // One engine per opening, so the four can run at once.
  const engines = PLUGINS.map(() => createNodeEngine());
  afterAll(() => engines.forEach((e) => e.dispose()));

  it.concurrent.each(PLUGINS.map((p, i) => [p.id, i] as const))(
    "%s: every move Watch plays is a good move in Build and Remember, and so is the advice there",
    async (_id, i) => {
      const plugin = PLUGINS[i];
      const engine = engines[i];
      for (const n of plugin.nodes) {
        const g = new Chess(n.startingFen);
        let last: LastMove | undefined;
        for (const step of n.blueprintSteps) {
          const fen = g.fen();
          const mine = g.turn() === plugin.playerColor;
          const mv = g.move(step.moveSan);
          if (!mine) {
            last = { to: mv.to, captured: mv.captured };
            continue;
          }
          for (const stage of ["guided", "recall"] as Stage[]) {
            const advice = await advise(engine, fen, n, { stage, last }, OPTS);
            for (const uci of new Set([mv.lan, ...advice.moves])) {
              const r = await gradeMove(engine, fen, uci, { node: n, stage, lastOpponentMove: last, advice }, OPTS);
              expect(good, `${n.id} ${stage}: ${r.san} is "${r.verdict}" at ${fen}`).toContain(r.verdict);
              expect(r.undo).toBe(false);
            }
          }
        }
      }
    },
    120_000,
  );

  // Positions where the arrow used to be followed by "there was a stronger move". Both lose well
  // over a pawn at any depth, so the answer doesn't hinge on how far the engine looked.
  const REPORTED: [string, string, string][] = [
    ["caro-kann.kick-the-queen", "e4 c6 Qf3 d5 d4 Nf6 Nd2", "Bg4"],
    ["caro-kann.kick-the-queen", "e4 c6 Qf3 d5 Qf4 Nf6 Nc3 dxe4 d3", "Bg4"],
  ];
  it("a hint that no longer holds up is replaced, and the new advice is graded as good", async () => {
    const engine = engines[0];
    for (const [id, moves, old] of REPORTED) {
      const n = node(id);
      const fen = after(moves, n.startingFen ?? START_FEN);
      const m = new Chess(n.startingFen);
      let last: LastMove | undefined;
      for (const san of sanList(moves)) {
        const x = m.move(san);
        last = { to: x.to, captured: x.captured };
      }
      const advice = await advise(engine, fen, n, { stage: "guided", last }, OPTS);
      expect(advice.move, id).not.toBeNull();
      expect(advice.move, `${id} after ${moves}`).not.toBe(sanToUci(fen, old));
      // What is drawn is what is advised.
      const drawn = advice.shapes.filter((s) => s.dest).map((s) => s.orig + s.dest);
      if (drawn.length) expect(drawn).toContain(advice.move!.slice(0, 4));
      const r = await gradeMove(engine, fen, advice.move!, { node: n, stage: "guided", lastOpponentMove: last, advice }, OPTS);
      expect(good, `${id}: ${r.san} ${r.verdict}`).toContain(r.verdict);
      expect(r.cpLoss).toBeLessThan(95);
    }
  }, 60_000);
});
