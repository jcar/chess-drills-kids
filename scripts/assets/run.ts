// Generate missing assets. Adapted from ../chess-club/scripts/assets/run.ts.
//   npm run assets -- --dry            what would be generated, and the cost
//   npm run assets -- --only=line/     only ids starting with a prefix
//                                      (the old auditions, sample/ and mascot-sample/, are made only this way)
//   npm run assets -- --max=10         refuse a run estimated above $10 (default 10)
//   npm run assets -- --check          check the pinned models exist for this key
//   npm run assets -- --limit=5        only the first few (a pilot)
//   npm run assets -- --workers=6      calls at once (default 3)
// Outputs land in scripts/.cache/assets/<id>/<hash>-v<n>.<ext>; the ledger keeps
// the running spend, and a run that would pass BUDGET_USD doesn't start.
// Prompts carry art direction and lesson text only: never player names or data.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BUDGET_USD, CACHE_DIR, MODELS, PRICE } from "./config.ts";
import { image, lastUsage, listModels, speech, transcribe, type Blob } from "./gemini.ts";
import { buildManifest, type Asset } from "./manifest.ts";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string?]));
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

interface Ledger {
  spent: number;
  items: { id: string; file: string; cost: number; at: string }[];
}
const LEDGER = join(CACHE_DIR, "ledger.json");
const ledger: Ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : { spent: 0, items: [] };

interface Job {
  asset: Asset;
  variant: number;
  hash: string;
  cost: number;
}

function jobs(asset: Asset): Job[] {
  const n = asset.kind === "image" ? (asset.variants ?? 1) : 1;
  // The label is for people; changing it shouldn't regenerate anything.
  // A reference image counts by its contents, not its path (ported from ../chess-club).
  const settings = { ...asset, label: undefined, refs: asset.kind === "image" && asset.refs ? asset.refs.map((r) => createHash("sha256").update(readFileSync(r)).digest("hex")) : undefined };
  return Array.from({ length: n }, (_, i) => {
    const hash = createHash("sha256")
      .update(JSON.stringify({ ...settings, model: MODELS[asset.model], variant: i }))
      .digest("hex")
      .slice(0, 12);
    return { asset, variant: i + 1, hash, cost: PRICE[asset.model] };
  });
}

function cached(j: Job): boolean {
  const dir = join(CACHE_DIR, j.asset.id);
  if (existsSync(dir) && readdirSync(dir).some((f) => f.startsWith(`${j.hash}-v${j.variant}.`))) return true;
  // A line already shipped is done, even when its raw take was made on another machine.
  const shipped = j.asset.kind === "voice" && j.asset.out ? `public/voice/${j.asset.out.name}.m4a` : null;
  return !!shipped && existsSync(shipped) && statSync(shipped).size > 1000;
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "audio/wav": "wav", "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/ogg": "ogg", "audio/aac": "aac", "audio/mp4": "m4a" };

/** Spent beyond the estimates (QA checks and retries), added to the ledger. */
let extraCost = 0;

async function make(j: Job): Promise<Blob> {
  const a = j.asset;
  const model = MODELS[a.model];
  if (a.kind === "image") {
    const refs = (a.refs ?? []).map((r) => ({ mimeType: r.endsWith(".png") ? "image/png" : r.endsWith(".webp") ? "image/webp" : "image/jpeg", data: readFileSync(r) }));
    return image(model, a.prompt, { aspect: a.aspect, size: a.size, refs });
  }
  if (!a.say) return speech(model, a.text, a.voice, a.style);
  for (let attempt = 1; ; attempt++) {
    const clip = await speech(model, a.text, a.voice, a.style);
    const heard = await transcribe(MODELS.check, clip);
    extraCost += PRICE.check + (attempt > 1 ? PRICE.voice : 0);
    const secs = wavSeconds(clip);
    const maxSecs = 1.5 + 0.75 * a.say.split(/\s+/).length;
    if (sameWords(heard, a.say) && (secs === null || secs <= maxSecs)) return clip;
    // Say both: a long take is usually long because of extra words, and the words show why.
    const tooLong = secs !== null && secs > maxSecs ? `${secs.toFixed(1)}s is too long (max ${maxSecs.toFixed(1)}s); ` : "";
    console.warn(`  ↻ ${a.id} try ${attempt}: ${tooLong}heard "${heard.slice(0, 160)}"`);
    if (attempt === 3) throw new Error(`still not the line after 3 tries`);
  }
}

/** Length of a 16-bit PCM WAV clip, or null for other formats. Catches takes padded with long pauses or noises the transcript can't see. */
function wavSeconds(b: Blob): number | null {
  if (b.mimeType !== "audio/wav" || b.data.length < 44 || b.data.toString("ascii", 0, 4) !== "RIFF") return null;
  const rate = b.data.readUInt32LE(24);
  const channels = b.data.readUInt16LE(22);
  return (b.data.length - 44) / (rate * 2 * channels);
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** The transcript says the line: the same words in order, allowing small slips. */
function sameWords(heard: string, want: string): boolean {
  const norm = (t: string) =>
    t
      .toLowerCase()
      .replace(/(.)\1{2,}/g, "$1$1")
      .replace(/[^a-z0-9 ]+/g, " ")
      .replace(/([a-z])(\d)/g, "$1 $2")
      .replace(/(\d)([a-z])/g, "$1 $2")
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => NUMBER_WORDS[Number(w)] ?? w);
  const h = norm(heard);
  const w = norm(want);
  if (h.join("") === w.join("")) return true;
  if (h.length > w.length + 2 || h.length < w.length - 2) return false;
  const dp = Array.from({ length: h.length + 1 }, () => new Array<number>(w.length + 1).fill(0));
  for (let i = 1; i <= h.length; i++) for (let k = 1; k <= w.length; k++) dp[i][k] = h[i - 1] === w[k - 1] ? dp[i - 1][k - 1] + 1 : Math.max(dp[i - 1][k], dp[i][k - 1]);
  return dp[h.length][w.length] >= w.length - Math.max(1, Math.floor(w.length / 10));
}

/** Ids of the one-time auditions: `--only=sample/` or `--only=mascot-sample/` makes them again. */
const AUDITION = /^(sample|mascot-sample)\//;

async function main() {
  if ("check" in args) {
    const have = new Set(await listModels());
    for (const [k, m] of Object.entries(MODELS)) console.log(`${have.has(m) ? "✓" : "✗ MISSING"} ${k}: ${m}`);
    return;
  }
  const only = args.only;
  const limit = Number(args.limit ?? Infinity);
  const all = await buildManifest();
  const todo = all
    .filter((a) => !only || a.id.startsWith(only))
    // Auditions (voice and mascot samples) were a one-time choice: made only when asked for by name.
    .filter((a) => !AUDITION.test(a.id) || (only !== undefined && AUDITION.test(only)))
    .flatMap(jobs)
    .filter((j) => !cached(j))
    .slice(0, limit);
  const est = todo.reduce((n, j) => n + j.cost, 0);
  const max = Number(args.max ?? 10);
  console.log(`${todo.length} to generate, estimated $${est.toFixed(2)}. Spent so far: $${ledger.spent.toFixed(2)} of $${BUDGET_USD}.`);
  if (!("quiet" in args)) for (const j of todo) console.log(`  ${j.asset.id} v${j.variant}  ($${j.cost.toFixed(2)}, ${MODELS[j.asset.model]})  ${j.asset.label}`);
  if ("dry" in args || !todo.length) return;
  if (est > max) throw new Error(`Estimated $${est.toFixed(2)} is over --max=${max}. Narrow with --only or raise --max.`);
  if (ledger.spent + est > BUDGET_USD) throw new Error(`This run would pass the $${BUDGET_USD} budget.`);

  let failed = 0;
  const queue = [...todo];
  const worker = async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      try {
        const blob = await make(j);
        const ext = EXT[blob.mimeType.split(";")[0]] ?? "bin";
        const file = join(CACHE_DIR, j.asset.id, `${j.hash}-v${j.variant}.${ext}`);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, blob.data);
        ledger.spent += j.cost + extraCost;
        extraCost = 0;
        ledger.items.push({ id: j.asset.id, file, cost: j.cost, at: new Date().toISOString() });
        writeFileSync(LEDGER, JSON.stringify(ledger, null, 2));
        console.log(`✓ ${file} (${blob.mimeType}, ${(blob.data.length / 1024).toFixed(0)} KB, tokens in ${lastUsage.prompt ?? "?"} out ${lastUsage.output ?? "?"})`);
      } catch (e) {
        failed++;
        console.error(`✗ ${j.asset.id} v${j.variant}: ${(e as Error).message}`);
      }
    }
  };
  mkdirSync(CACHE_DIR, { recursive: true });
  await Promise.all(Array.from({ length: Number(args.workers ?? 3) }, worker));
  console.log(`Done. ${todo.length - failed} made, ${failed} failed. Spent so far: $${ledger.spent.toFixed(2)} of $${BUDGET_USD}.`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
