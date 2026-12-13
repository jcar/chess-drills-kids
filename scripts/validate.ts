// Content checks that need Stockfish or the shipped files (SPEC §10).
//   1. Every plugin passes the structural validator.
//   2. Engine line check: in every node's engineCheckedLines, each KID move is
//      within 45 cp of the best move at depth 14 (no lesson teaches a mistake).
//   3. Every 'nudge' habit trap in those lines really is a sound move.
//   4. Every line the coach can say has a recorded clip.
// Usage: npm run validate   (add --no-voice to skip check 4 before recording)

import { Chess } from "chess.js";
import { CORE_LINES } from "../src/lines/core.ts";
import { ALL_THREAT_LINES } from "../src/engine/ThreatTranslator.ts";
import { pluginLines, validatePlugin } from "../src/plugins/validate.ts";
import { sanList } from "../src/chess/position.ts";
import { voiceKey } from "../src/audio/voiceKey.ts";
import { THRESHOLDS } from "../src/engine/CoachEvaluator.ts";
import recorded from "../src/generated/voice.json" with { type: "json" };
import { createNodeEngine } from "./lib/nodeEngine.ts";
import { loadPlugins } from "./lib/plugins.ts";

const DEPTH = 14;
const problems: string[] = [];

const plugins = await loadPlugins();
for (const p of plugins) problems.push(...validatePlugin(p));

const engine = createNodeEngine();
let checked = 0;
for (const p of plugins) {
  for (const node of p.nodes) {
    for (const line of node.engineCheckedLines) {
      const game = new Chess(node.startingFen);
      for (const san of sanList(line)) {
        const fen = game.fen();
        const mv = game.move(san);
        if (mv.color !== p.playerColor) continue;
        const best = await engine.analyze(fen, { depth: DEPTH, multiPV: 1 });
        const played = await engine.analyze(fen, { depth: DEPTH, multiPV: 1, searchMoves: [mv.lan] });
        const loss = (best.lines[0]?.cp ?? 0) - (played.lines[0]?.cp ?? 0);
        checked++;
        if (loss > THRESHOLDS.sound) problems.push(`${node.id}: "${line}" teaches ${mv.san}, which loses ${loss} cp (best ${best.bestMove})`);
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
          const best = await engine.analyze(fen, { depth: DEPTH, multiPV: 1 });
          const played = await engine.analyze(fen, { depth: DEPTH, multiPV: 1, searchMoves: [uci] });
          const loss = (best.lines[0]?.cp ?? 0) - (played.lines[0]?.cp ?? 0);
          checked++;
          if (loss > THRESHOLDS.sound) problems.push(`${node.id}: habit "${trap.trapId}" is a 'nudge' but ${san} loses ${loss} cp at ${fen}; make it 'undo'`);
        }
      }
    }
  }
}
engine.dispose();
console.log(`Engine-checked ${checked} kid moves at depth ${DEPTH}.`);

if (!process.argv.includes("--no-voice")) {
  const have = new Set(recorded as string[]);
  const lines = [...CORE_LINES, ...ALL_THREAT_LINES, ...plugins.flatMap(pluginLines)];
  const missing = lines.filter((l) => !have.has(voiceKey(l.voiceText)));
  if (missing.length) problems.push(`${missing.length} lines have no recorded clip (npm run assets -- --only=line/ && npm run assets:build), e.g. ${missing[0].voiceId}`);
}

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join("\n"));
  process.exit(1);
}
console.log("✓ Content valid.");
