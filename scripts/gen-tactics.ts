// Finds the Tactics puzzles (SPEC §12, round 13): forks, pins and skewers from positions in the
// player's own openings, written to src/generated/tactics.json as move lists from the start.
//
// How: play sensible games out of each opening's lesson lines, and at every turn of the
// opponent try every mistake they could make. Keep those that allow one clear trick
// (scripts/lib/judgeTactic.ts). Finds pile up in scripts/.cache/tactics; the last step
// checks the best of them again, deeper, and writes the file.
//
// Usage: npm run tactics [-- --seconds=240 --seed=1 --lines]   find more, then write
//        npm run tactics -- --pick                            only write, from what was found
//        --lines looks only for pins and skewers, which are much rarer than forks.

import { Chess } from "chess.js";
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { epd, sanList } from "../src/chess/position.ts";
import { chooseBotMove } from "../src/engine/BotAdapter.ts";
import type { ExplorerTree } from "../src/engine/explorer.ts";
import { seededRng } from "../src/game/rng.ts";
import type { OpeningPlugin } from "../src/plugins/types.ts";
import type { Motif } from "../src/tactics/motifs.ts";
import { isTrick, judge, MAX_MS, somethingFree, type Tactic } from "./lib/judgeTactic.ts";
import { createNodeEngine } from "./lib/nodeEngine.ts";
import { loadPlugins } from "./lib/plugins.ts";
import { boardOf, rough } from "./lib/roughTactics.ts";

const POOL = "scripts/.cache/tactics";
const OUT = "src/generated/tactics.json";
const arg = (n: string, d: string) => process.argv.find((x) => x.startsWith(`--${n}=`))?.split("=")[1] ?? d;
const has = (n: string) => process.argv.includes(`--${n}`);
const SECONDS = Number(arg("seconds", "240"));
const SEED = Number(arg("seed", "1"));
const FIND_DEPTH = 13;
const PICK_DEPTH = 15;
/** The most of each kind per opening, and how many may share the same answer. */
const WANT: Record<Motif, number> = { fork: 14, pin: 10, skewer: 10 };
const SAME_ANSWER = 2;
const LAST_PLY = 30;

async function find(plugin: OpeningPlugin) {
  const rng = seededRng(SEED);
  const pick = <T>(l: readonly T[]) => l[Math.floor(rng() * l.length)];
  const engine = createNodeEngine();
  const trees = new Map<string, ExplorerTree>();
  const tree = (id: string) => trees.get(id) ?? trees.set(id, JSON.parse(readFileSync(`public/data/explorer/${id}.json`, "utf8")) as ExplorerTree).get(id)!;
  const lines = has("lines");
  const me = plugin.playerColor;
  const nodes = plugin.nodes.filter((n) => n.startingFen === new Chess().fen() && n.engineCheckedLines.length);
  const found: Tactic[] = [];
  const seen = new Set<string>();
  const end = Date.now() + SECONDS * 1000;
  while (Date.now() < end) {
    const node = pick(nodes);
    const lesson = sanList(pick(node.engineCheckedLines));
    const g = new Chess();
    for (const s of lesson.slice(0, Math.max(4, Math.floor(rng() * (lesson.length + 1))))) g.move(s);
    let here = 0;
    for (let ply = g.history().length; ply < LAST_PLY && !g.isGameOver() && here < 2 && Date.now() < end; ply++) {
      if (g.turn() !== me && ply >= 5 && !seen.has(epd(g.fen()))) {
        seen.add(epd(g.fen()));
        const slips = g.moves({ verbose: true }).filter((o) => {
          const hint = rough(boardOf(o.after), me, lines);
          if (hint === "free" || !hint.length) return false;
          const q = new Chess(o.after);
          return !q.isGameOver() && !q.inCheck() && !somethingFree(q) && q.moves({ verbose: true }).some((m) => hint.includes(m.from + m.to) && isTrick(m, lines));
        });
        slips.sort(() => rng() - 0.5);
        const took = new Set<string>();
        for (const o of slips) {
          if (Date.now() > end || took.size >= 2) break;
          const [x, y] = (await engine.analyze(o.after, { depth: 8, movetime: MAX_MS, multiPV: 2 })).lines;
          if (!x || !y || x.mate !== null || x.cp < 100 || x.cp - y.cp < 100) continue;
          const t = await judge(engine, new Chess(o.after), FIND_DEPTH, lines);
          if (!t || took.has(t.answer)) continue;
          took.add(t.answer);
          here++;
          found.push({ opening: plugin.id, moves: [...g.history(), o.san].join(" "), ...t });
          writeFileSync(`${POOL}/${plugin.id}-${lines ? "lines" : "all"}-${SEED}.json`, JSON.stringify(found));
        }
      }
      const c = await chooseBotMove({ fen: g.fen(), persona: "club-starter", engine, explorer: tree(node.explorer ?? plugin.explorer!), rng, tempScale: 0.7, hangBonus: -1 });
      if (!c) break;
      g.move(c.san);
    }
  }
  engine.dispose();
  const n = (m: Motif) => found.filter((t) => t.motif === m).length;
  console.log(`${plugin.id}: found ${n("fork")} forks, ${n("pin")} pins, ${n("skewer")} skewers`);
}

/** The shortest games first (closest to the lesson), not too many alike, each checked again, deeper. */
async function choose(plugin: OpeningPlugin, pool: Tactic[]): Promise<Tactic[]> {
  const engine = createNodeEngine();
  const mine = pool.filter((t) => t.opening === plugin.id).sort((a, b) => a.moves.split(" ").length - b.moves.split(" ").length || a.moves.localeCompare(b.moves));
  const out: Tactic[] = [];
  for (const motif of Object.keys(WANT) as Motif[]) {
    const kept: Tactic[] = [];
    const alike = new Map<string, number>();
    const positions = new Set<string>();
    for (const t of mine) {
      if (kept.length >= WANT[motif]) break;
      if (t.motif !== motif || positions.has(t.moves) || (alike.get(t.answer) ?? 0) >= SAME_ANSWER) continue;
      positions.add(t.moves);
      const g = new Chess();
      for (const s of t.moves.split(" ")) g.move(s);
      // It has to hold at both depths, and the second moves it accepts are the ones both agree on.
      const [shallow, again] = [await judge(engine, g, PICK_DEPTH - 1), await judge(engine, g, PICK_DEPTH)];
      if (!shallow || !again || again.answer !== t.answer || shallow.answer !== t.answer || shallow.reply !== again.reply || again.motif !== motif) continue;
      again.wins = again.wins.filter((w) => shallow.wins.includes(w));
      if (!again.wins.length) continue;
      alike.set(t.answer, (alike.get(t.answer) ?? 0) + 1);
      kept.push({ opening: plugin.id, moves: t.moves, ...again });
    }
    out.push(...kept);
  }
  engine.dispose();
  return out;
}

const plugins = await loadPlugins();
mkdirSync(POOL, { recursive: true });
const only = arg("opening", "");
if (only) await find(plugins.find((p) => p.id === only)!);
else {
  if (!has("pick"))
    await Promise.all(
      plugins.map((p) => new Promise((done) => spawn("npx", ["tsx", "scripts/gen-tactics.ts", `--opening=${p.id}`, `--seconds=${SECONDS}`, `--seed=${SEED}`, ...(has("lines") ? ["--lines"] : [])], { stdio: "inherit" }).on("exit", done))),
    );
  const pool = readdirSync(POOL).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(`${POOL}/${f}`, "utf8")) as Tactic[]);
  const all = (await Promise.all(plugins.map((p) => choose(p, pool)))).flat();
  writeFileSync(OUT, JSON.stringify({ v: 1, note: "Generated by scripts/gen-tactics.ts (npm run tactics). Move lists from the start; engine-verified.", puzzles: all }, null, 1) + "\n");
  for (const p of plugins) console.log(p.id, (Object.keys(WANT) as Motif[]).map((m) => `${m} ${all.filter((t) => t.opening === p.id && t.motif === m).length}`).join(", "));
}
process.exit(0);
