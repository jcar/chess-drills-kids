// Does the coach ever contradict its own advice? (SPEC §12, round 9.)
// Plays the two practice stages of every lesson many times against the lesson's own
// bot, with the app's engine settings. At each of the player's turns it takes every
// move the app can point at there (the lesson's hint arrow, the clue, a "take it
// back!" arrow) and grades it exactly as the app would. Advice that is then undone,
// corrected or called weaker is a contradiction, and each one is printed.
// Usage: npm run audit:advice -- [--plugin=caro-kann] [--node=<id part>] [--seeds=4] [--level=starter] [--weak]
// (--weak also lists the replaced arrows and what "Why?" says)

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { Chess, type Square } from "chess.js";
import { chooseBotMove } from "../src/engine/BotAdapter.ts";
import { gradeMove, type LastMove } from "../src/engine/CoachEvaluator.ts";
import { COACH } from "../src/engine/config.ts";
import type { ExplorerTree } from "../src/engine/explorer.ts";
import type { Analysis, AnalyzeOptions, EngineLike } from "../src/engine/uci.ts";
import { advise } from "../src/game/advice.ts";
import { moveFromUci } from "../src/chess/position.ts";
import { LEVELS, type Level } from "../src/game/levels.ts";
import { seededRng } from "../src/game/rng.ts";
import type { OpeningNode, OpeningPlugin } from "../src/plugins/types.ts";
import { createNodeEngine } from "./lib/nodeEngine.ts";
import { loadPlugins } from "./lib/plugins.ts";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const only = arg("plugin");
if (!only) {
  // The openings don't depend on each other: one process each, side by side.
  const ids = (await loadPlugins()).map((p) => p.id);
  const runs = ids.map(
    (id) =>
      new Promise<number>((resolve) => {
        const child = spawn("npx", ["tsx", "scripts/audit-advice.ts", ...process.argv.slice(2), `--plugin=${id}`]);
        let out = "";
        child.stdout.on("data", (d: Buffer) => (out += d.toString()));
        child.stderr.on("data", (d: Buffer) => (out += d.toString()));
        child.on("close", (code) => {
          console.log(`== ${id}\n${out.trim()}\n`);
          resolve(code ?? 1);
        });
      }),
  );
  const failed = (await Promise.all(runs)).some((c) => c !== 0);
  console.log(failed ? "✗ The coach contradicts its own advice (see above)." : "✓ The coach never contradicts its own advice.");
  process.exit(failed ? 1 : 0);
}
const onlyNode = arg("node");
const seeds = Number(arg("seeds") ?? 4);
const level = (arg("level") ?? "starter") as Level;
const cfg = LEVELS[level];

const raw = createNodeEngine();
// The same position comes up in many games: search it once.
const memo = new Map<string, Promise<Analysis>>();
const engine: EngineLike = {
  ...raw,
  analyze(fen: string, opts: AnalyzeOptions = {}) {
    const key = JSON.stringify([fen, opts.depth, opts.movetime, opts.multiPV, opts.searchMoves]);
    let p = memo.get(key);
    if (!p) memo.set(key, (p = raw.analyze(fen, { ...opts, signal: undefined })));
    return p;
  },
  abortAnalysis: () => {},
  warmUp: () => raw.warmUp(),
  dispose: () => raw.dispose(),
} as EngineLike;

function explorerFor(plugin: OpeningPlugin, node: OpeningNode): ExplorerTree | null {
  const id = node.explorer ?? plugin.explorer;
  if (!id) return null;
  try {
    return JSON.parse(readFileSync(`public/data/explorer/${id}.json`, "utf8")) as ExplorerTree;
  } catch {
    return null;
  }
}

interface Finding {
  node: string;
  stage: string;
  source: string;
  san: string;
  verdict: string;
  loss: number;
  best: string | null;
  says: string;
  moves: string;
  seed: number;
}
const findings = new Map<string, Finding & { times: number }>();
let positions = 0;
let advised = 0;
let silent = 0;
/** How the lesson's own hint fared: kept as the advice, set aside for a hunt, or replaced because it no longer holds up. */
const hints = { none: 0, kept: 0, hunt: 0, replaced: 0 };
/** Advised moves by how far below the engine's best they are. */
const lossBands = { sound: 0, okay: 0, weak: 0 };
const weakest: string[] = [];
const replaced: string[] = [];
/** "Why?" for the move advised in each position: a lesson's own words, what the board shows, or nothing. */
const reasons = { lesson: 0, board: 0, none: 0 };
const unexplained = new Set<string>();

async function playStage(plugin: OpeningPlugin, node: OpeningNode, stage: "guided" | "recall", seed: number) {
  const rng = seededRng(seed * 7919 + (stage === "guided" ? 1 : 2));
  const explorer = explorerFor(plugin, node);
  const game = new Chess(node.startingFen);
  const player = plugin.playerColor;
  let prevPlayedCp: number | undefined;
  let lastOpp: LastMove | undefined;
  const bot = async () => {
    const c = await chooseBotMove({ fen: game.fen(), persona: "club-starter", engine, explorer, node, rng, tempScale: cfg.botTempScale, hangBonus: cfg.botHangBonus, hangScale: cfg.botHangScale, depthBonus: cfg.botDepthBonus });
    if (!c) return false;
    const mv = game.move(c.san);
    lastOpp = { to: mv.to, captured: mv.captured };
    return true;
  };
  if (player === "b" && node.leadInOpponentMoveSan) {
    const mv = game.move(node.leadInOpponentMoveSan);
    lastOpp = { to: mv.to, captured: mv.captured };
  } else if (game.turn() !== player) await bot();

  const total = stage === "guided" ? node.stageMoves.guided + cfg.guidedExtra : node.stageMoves.recall;
  for (let i = 0; i < total && !game.isGameOver(); i++) {
    const fen = game.fen();
    positions++;
    const advice = await advise(engine, fen, node, { stage, prevPlayedCp, last: lastOpp, siblings: plugin.nodes }, COACH);
    const ctx = { node, stage, prevPlayedCp, lastOpponentMove: lastOpp, advice } as const;
    // Everything the app can point at here: the arrow it draws (Guided), the clue, and every other move it stands behind.
    const shown: { source: string; uci: string }[] = [];
    const drawn = stage === "guided" ? advice.shapes.filter((s) => s.dest).map((s) => s.orig + s.dest) : [];
    const huntArrows = advice.hunt?.shapes.filter((s) => s.dest).map((s) => s.orig + s.dest) ?? [];
    for (const uci of advice.moves) {
      const key = uci.slice(0, 4);
      shown.push({ source: drawn.includes(key) || huntArrows.includes(key) ? "arrow" : uci === advice.move ? "clue" : "also good", uci });
    }
    for (const key of [...drawn, ...huntArrows]) if (!advice.moves.some((uci) => uci.slice(0, 4) === key)) shown.push({ source: "arrow not in advice", uci: key });
    if (!shown.length) silent++;
    const lessonArrows = (node.guidedHintShapes?.(new Chess(fen)) ?? []).filter((s) => s.dest).map((s) => s.orig + s.dest);
    if (!lessonArrows.length) hints.none++;
    else if (advice.move && lessonArrows.includes(advice.move.slice(0, 4))) hints.kept++;
    else if (advice.hunt) hints.hunt++;
    else {
      hints.replaced++;
      const was = lessonArrows.map((m) => moveFromUci(fen, m)?.san ?? m).join("/");
      const now = advice.move ? moveFromUci(fen, advice.move)?.san : null;
      replaced.push(`${node.id} [${stage}] ${was} → ${now} after: ${game.history().join(" ") || "(start)"}`);
    }
    if (advice.move) {
      reasons[!advice.why ? "none" : advice.why.voiceId.startsWith("why.") ? "board" : "lesson"]++;
      if (!advice.why) unexplained.add(`${node.id} [${stage}] ${moveFromUci(fen, advice.move)?.san} after: ${game.history().join(" ") || "(start)"}`);
    }
    let next: { uci: string; playedCp: number } | null = null;
    for (const s of shown) {
      advised++;
      const g = await gradeMove(engine, fen, s.uci, ctx, COACH);
      const fine = !g.undo && (g.verdict === "great" || g.verdict === "gift");
      if (g.cpLoss <= 45) lossBands.sound++;
      else if (g.cpLoss < 95) lossBands.okay++;
      else {
        lossBands.weak++;
        weakest.push(`${node.id} [${stage}] ${g.san} loses ${g.cpLoss} (best ${g.bestSan}) after: ${game.history().join(" ")}`);
      }
      if (!fine) {
        const key = `${node.id}|${stage}|${fen}|${s.uci}`;
        const had = findings.get(key);
        if (had) had.times++;
        else findings.set(key, { node: node.id, stage, source: s.source, san: g.san, verdict: g.verdict, loss: g.cpLoss, best: g.bestSan, says: g.line?.voiceText ?? "(nothing, and no chime)", moves: game.history().join(" "), seed, times: 1 });
      }
      if (!next && !g.undo) next = { uci: s.uci, playedCp: g.playedCp };
    }
    if (!next) {
      return;
    }
    game.move({ from: next.uci.slice(0, 2) as Square, to: next.uci.slice(2, 4) as Square, promotion: next.uci[4] ?? "q" });
    prevPlayedCp = next.playedCp;
    if (game.isGameOver() || i === total - 1) break;
    if (!(await bot())) break;
  }
}

const plugins = (await loadPlugins()).filter((p) => !only || p.id === only);
const started = Date.now();
for (const plugin of plugins) {
  for (const node of plugin.nodes) {
    if (node.kind === "boss" || (onlyNode && !node.id.includes(onlyNode))) continue;
    const before = findings.size;
    for (let seed = 1; seed <= seeds; seed++) {
      await playStage(plugin, node, "guided", seed);
      await playStage(plugin, node, "recall", seed);
    }
    if (findings.size > before) console.log(`${node.id}: ${findings.size - before} contradictions`);
  }
}
raw.dispose();

const list = [...findings.values()].sort((x, y) => x.node.localeCompare(y.node) || y.times - x.times);
for (const f of list) {
  console.log(`✗ ${f.node} [${f.stage}, ${f.source}] ${f.san} → ${f.verdict} (loses ${f.loss}, best ${f.best}) ×${f.times}\n    coach: ${f.says}\n    after: ${f.moves || "(start)"}  (seed ${f.seed})`);
}
const hits = list.reduce((n, f) => n + f.times, 0);
if (process.argv.includes("--weak")) for (const w of [...unexplained].sort()) console.log(`? no reason: ${w}`);
if (process.argv.includes("--weak")) for (const w of [...new Set(replaced)].sort()) console.log(`~ ${w}`);
if (process.argv.includes("--weak")) for (const w of [...new Set(weakest)]) console.log(`· ${w}`);
console.log(`Lesson's own hint: kept ${hints.kept}, set aside for a hunt ${hints.hunt}, replaced ${hints.replaced}, none here ${hints.none}.`);
console.log(`"Why?" answers ${reasons.lesson + reasons.board} of ${reasons.lesson + reasons.board + reasons.none} moves: ${reasons.lesson} in a lesson's words, ${reasons.board} from the board, ${reasons.none} with nothing to say.`);
console.log(`Advised moves vs the engine's best: within 45 cp ${lossBands.sound}, 46 to 94 cp ${lossBands.okay}, 95 to 149 cp ${lossBands.weak}.`);
console.log(`\n${level}: ${positions} positions, ${advised} pieces of advice, ${hits} contradicted (${list.length} different), ${silent} positions with no advice. ${Math.round((Date.now() - started) / 1000)} s.`);
process.exit(list.length ? 1 : 0);
