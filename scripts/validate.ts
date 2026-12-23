// Content checks that need Stockfish or the shipped files (SPEC §10).
//   1. Every plugin passes the structural validator.
//   2. Engine line check: in every node's engineCheckedLines, each PLAYER move is
//      within 45 cp of the best move at depth 14 (no lesson teaches a mistake).
//      A node's declared calm choice (isCalmChoice: the plan's move where the best
//      move is a line the opening does not teach) must lose less than a slip and
//      leave the player no worse than THRESHOLDS.calmFloor.
//   3. Every 'nudge' habit trap in those lines really is a sound move.
//   4. Every tactics puzzle has one clear trick, and taking what it won is right.
//   5. Every line the coach can say has a recorded clip.
// Usage: npm run validate   (add --no-voice to skip check 5 before recording, --tactics to skip 2 and 3)

import { stepsOf, TACTIC_PUZZLES } from "../src/tactics/puzzles.ts";
import { existsSync, statSync } from "node:fs";
import { Chess } from "chess.js";
import { APP_LINES } from "../src/lines/registry.ts";
import { pluginLines, validatePlugin } from "../src/plugins/validate.ts";
import { sanList } from "../src/chess/position.ts";
import { voiceKey } from "../src/audio/voiceKey.ts";
import { THRESHOLDS } from "../src/engine/CoachEvaluator.ts";
import recorded from "../src/generated/voice.json" with { type: "json" };
import type { UciEngine } from "../src/engine/uci.ts";
import type { OpeningPlugin } from "../src/plugins/types.ts";
import { createNodeEngine } from "./lib/nodeEngine.ts";
import { loadPlugins } from "./lib/plugins.ts";

/** A tactic beats the next-best move by at least this (it was picked with 100 to 150). */
const TRICK_GAP = 60;
const DEPTH = 14;
const problems: string[] = [];

const plugins = await loadPlugins();
for (const p of plugins) problems.push(...validatePlugin(p));

let checked = 0;
let calm = 0;

/**
 * cp the move loses against the engine's best. The hash table carries over between
 * searches, so the two scores can disagree slightly: the best move itself always loses 0.
 */
async function lossOf(engine: UciEngine, fen: string, uci: string): Promise<{ loss: number; best: string | null; cp: number }> {
  // One MultiPV search scores the top moves together; only a move outside it needs its own search.
  const best = await engine.analyze(fen, { depth: DEPTH, multiPV: 4, fresh: true });
  const top = best.lines[0];
  if (!top || top.uci === uci) return { loss: 0, best: best.bestMove, cp: top?.cp ?? 0 };
  const same = best.lines.find((l) => l.uci === uci);
  const played = same ?? (await engine.analyze(fen, { depth: DEPTH, multiPV: 1, searchMoves: [uci] })).lines[0];
  return { loss: Math.max(0, top.cp - (played?.cp ?? 0)), best: best.bestMove, cp: played?.cp ?? 0 };
}
/** One opening's lines, on its own engine. */
async function checkPlugin(p: OpeningPlugin): Promise<string[]> {
  const engine = createNodeEngine();
  const problems: string[] = [];
  for (const node of p.nodes) {
    for (const line of node.engineCheckedLines) {
      const game = new Chess(node.startingFen);
      for (const san of sanList(line)) {
        const fen = game.fen();
        const mv = game.move(san);
        if (mv.color !== p.playerColor) continue;
        const { loss, best, cp } = await lossOf(engine, fen, mv.lan);
        checked++;
        if (loss > THRESHOLDS.sound && node.isCalmChoice?.(new Chess(fen), mv.san)) {
          calm++;
          if (loss >= THRESHOLDS.slip) problems.push(`${node.id}: "${line}" calls ${mv.san} a calm choice, but it loses ${loss} cp (best ${best})`);
          else if (cp < THRESHOLDS.calmFloor) problems.push(`${node.id}: "${line}" calls ${mv.san} a calm choice, but it leaves the player at ${cp} cp`);
        } else if (loss > THRESHOLDS.sound) problems.push(`${node.id}: "${line}" teaches ${mv.san}, which loses ${loss} cp (best ${best})`);
      }
    }
    // Check 3: a gentle 'nudge' must only ever fire on a sound move.
    if (!node.detectHabitTrap) continue;
    const seen = new Set<string>();
    for (const line of ["", ...node.engineCheckedLines]) {
      const game = new Chess(node.startingFen);
      const positions = [game.fen()];
      for (const san of sanList(line)) {
        game.move(san);
        positions.push(game.fen());
      }
      for (const fen of positions) {
        if (seen.has(fen) || new Chess(fen).turn() !== p.playerColor) continue;
        seen.add(fen);
        for (const san of new Chess(fen).moves()) {
          const after = new Chess(fen);
          after.move(san);
          const trap = node.detectHabitTrap(new Chess(fen), after, san);
          if (trap?.severity !== "nudge") continue;
          const uci = new Chess(fen).move(san).lan;
          const { loss } = await lossOf(engine, fen, uci);
          checked++;
          if (loss > THRESHOLDS.sound) problems.push(`${node.id}: habit "${trap.trapId}" is a 'nudge' but ${san} loses ${loss} cp at ${fen}; make it 'undo'`);
        }
      }
    }
  }
  engine.dispose();
  return problems;
}

// The openings don't depend on each other, so they run side by side.
if (!process.argv.includes("--tactics")) problems.push(...(await Promise.all(plugins.map(checkPlugin))).flat());
console.log(`Engine-checked ${checked} player moves at depth ${DEPTH}${calm ? ` (${calm} of them calm choices, held to the wider limit)` : ""}.`);

// Tactics puzzles: the trick is clearly the best move, and taking what it won is as good as anything.
async function checkTactics(openingId: string): Promise<string[]> {
  const engine = createNodeEngine();
  const bad: string[] = [];
  const top = async (fen: string, multiPV: number) => (await engine.analyze(fen, { depth: DEPTH, movetime: 5000, multiPV })).lines;
  for (const t of TACTIC_PUZZLES.filter((x) => x.opening === openingId)) {
    const s = stepsOf(t);
    const [best, second] = await top(s.trick.fen, 2);
    if (best?.uci !== s.trick.right[0] || (second && best.cp - second.cp < TRICK_GAP)) bad.push(`tactics: ${t.answer} is not clearly best after "${t.moves}"`);
    const after = await top(s.take.fen, 6);
    const take = after[0];
    if (!after.some((l) => s.take.right.includes(l.uci) && take.cp - l.cp <= THRESHOLDS.slip)) bad.push(`tactics: after ${t.answer} ${t.reply} the best move is ${take?.uci}, not ${t.wins.join("/")} ("${t.moves}")`);
  }
  engine.dispose();
  return bad;
}
problems.push(...(await Promise.all(plugins.map((p) => checkTactics(p.id)))).flat());
console.log(`Engine-checked ${TACTIC_PUZZLES.length} tactics puzzles.`);

if (!process.argv.includes("--no-voice")) {
  const have = new Set(recorded as string[]);
  const lines = [...APP_LINES, ...plugins.flatMap(pluginLines)];
  const missing = lines.filter((l) => !have.has(voiceKey(l.voiceText)));
  if (missing.length) problems.push(`${missing.length} lines have no recorded clip (npm run assets -- --only=line/ && npm run assets:build), e.g. ${missing[0].voiceId}`);
  // A clip can exist and hold no sound (a crashed convert leaves a 44-byte file); the app would then pass the line in silence.
  const empty = lines.filter((l) => {
    const file = `public/voice/${voiceKey(l.voiceText)}.m4a`;
    return have.has(voiceKey(l.voiceText)) && (!existsSync(file) || statSync(file).size < 1000);
  });
  if (empty.length) problems.push(`${empty.length} recorded clips are empty or missing on disk (npm run assets:build redoes them), e.g. ${empty[0].voiceId}`);
}

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join("\n"));
  process.exit(1);
}
console.log("✓ Content valid.");
