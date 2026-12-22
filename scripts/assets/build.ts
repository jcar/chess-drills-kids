// Turn generated assets into shipped files. Adapted from
// ../chess-club/scripts/assets/build.ts. Usage: npm run assets:build
//   voice → public/voice/<key>.m4a (silence trimmed, loudness evened, small mono AAC)
//   art   → public/art/<name>-<width>.webp (flat magenta background keyed out)
// Writes src/generated/voice.json (recorded clip keys) and src/generated/art.json
// (art name → size and widths) for the app.
// Which take ships: scripts/assets/approved.json maps an asset id to a cached
// file name; otherwise the newest.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ffmpeg from "ffmpeg-static";
import sharp from "sharp";
import { CACHE_DIR } from "./config.ts";
import { buildManifest } from "./manifest.ts";

/** The smallest real clip is several KB; an empty AAC file is 44 bytes. */
const MIN_CLIP_BYTES = 1000;

const APPROVED = "scripts/assets/approved.json";
const approved: Record<string, string> = existsSync(APPROVED) ? JSON.parse(readFileSync(APPROVED, "utf8")) : {};
const ART_INDEX = "src/generated/art.json";
const shippedArt: Record<string, { w: number; h: number; widths: number[] }> = existsSync(ART_INDEX) ? JSON.parse(readFileSync(ART_INDEX, "utf8")) : {};

function source(id: string): string | null {
  const dir = join(CACHE_DIR, id);
  if (!existsSync(dir)) return null;
  if (approved[id]) return join(dir, approved[id]);
  const files = readdirSync(dir).map((f) => join(dir, f));
  return files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] ?? null;
}

/** Make the flat magenta background transparent (key colour sampled from the corners). */
async function keyOut(file: string): Promise<Buffer> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const px = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const samples = [px(2, 2), px(w - 3, 2), px(2, h - 3), px(w - 3, h - 3)];
  const key = [0, 1, 2].map((c) => samples.map((s) => s[c]).sort((a, b) => a - b)[2]);
  for (let i = 0; i < data.length; i += 4) {
    const d = Math.hypot(data[i] - key[0], data[i + 1] - key[1], data[i + 2] - key[2]);
    const a = d <= 60 ? 0 : d >= 140 ? 1 : (d - 60) / 80;
    data[i + 3] = Math.round(data[i + 3] * a);
    const m = Math.min(data[i], data[i + 2]) - data[i + 1];
    if (m > 20) {
      const cap = data[i + 1] + 20;
      data[i] = Math.min(data[i], Math.max(cap, (data[i] + data[i + 1]) / 2));
      data[i + 2] = Math.min(data[i + 2], Math.max(cap, (data[i + 2] + data[i + 1]) / 2));
    }
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).trim({ threshold: 1 }).png().toBuffer();
}

async function main() {
  for (const d of ["public/art", "public/voice", "src/generated"]) mkdirSync(d, { recursive: true });
  const voiced: string[] = [];
  const index: Record<string, { w: number; h: number; widths: number[] }> = {};
  let missing = 0;
  for (const a of await buildManifest()) {
    if (!a.out) continue;
    const file = source(a.id);
    if (a.kind === "voice") {
      const out = `public/voice/${a.out.name}.m4a`;
      if (!file) {
        if (existsSync(out) && statSync(out).size >= MIN_CLIP_BYTES) voiced.push(a.out.name);
        else missing++;
        continue;
      }
      // A clip that exists but holds no sound (a crashed convert leaves a 44-byte file) is redone.
      if (!existsSync(out) || statSync(out).size < MIN_CLIP_BYTES || statSync(out).mtimeMs < statSync(file).mtimeMs || process.argv.includes("--reencode")) {
        const trim = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08";
        const run = (input: string, af: string, to: string, codec: string[]) => {
          execFileSync(ffmpeg as unknown as string, ["-y", "-loglevel", "error", "-i", input, "-af", af, "-ac", "1", "-ar", "24000", ...codec, to], { stdio: "pipe" });
          // ffmpeg can abort and still leave an empty file behind: that is a failure too.
          if (statSync(to).size < MIN_CLIP_BYTES) throw new Error("empty output");
        };
        const AAC = ["-c:a", "aac", "-b:a", "32k"];
        try {
          run(file, `${trim},areverse,${trim},areverse,loudnorm=I=-16:TP=-1.5`, out, AAC);
        } catch {
          // Trim and loudness in one pass trips an ffmpeg assertion on some clips; in two passes it doesn't.
          const tmp = join(CACHE_DIR, "trim-tmp.wav");
          try {
            run(file, `${trim},areverse,${trim},areverse`, tmp, ["-c:a", "pcm_s16le"]);
            run(tmp, "loudnorm=I=-16:TP=-1.5", out, AAC);
          } catch {
            console.error(`✗ ${a.id}: ffmpeg could not convert ${file}; re-record it (delete that file, then npm run assets -- --only=${a.id})`);
            rmSync(out, { force: true });
            missing++;
            continue;
          } finally {
            rmSync(tmp, { force: true });
          }
        }
      }
      voiced.push(a.out.name);
      continue;
    }
    if (!file) {
      if (shippedArt[a.out.name]) index[a.out.name] = shippedArt[a.out.name];
      continue; // not drawn yet: the UI shows its SVG fallback
    }
    const buf = a.out.key ? await keyOut(file) : await sharp(file).png().toBuffer();
    const meta = await sharp(buf).metadata();
    index[a.out.name] = { w: meta.width!, h: meta.height!, widths: a.out.widths };
    for (const width of a.out.widths) {
      const out = `public/art/${a.out.name}-${width}.webp`;
      await sharp(buf).resize({ width: Math.min(width, meta.width!), withoutEnlargement: true }).webp({ quality: 84, alphaQuality: 90 }).toFile(out);
      console.log(`✓ ${out} (${(statSync(out).size / 1024).toFixed(0)} KB)`);
    }
  }
  writeFileSync(ART_INDEX, JSON.stringify(index, null, 2) + "\n");
  const keys = [...new Set(voiced)].sort();
  writeFileSync("src/generated/voice.json", JSON.stringify(keys) + "\n");
  // Clips for lines the app no longer says (a reworded or removed line) are not shipped.
  const wanted = new Set(keys);
  const stale = readdirSync("public/voice").filter((f) => f.endsWith(".m4a") && !wanted.has(f.slice(0, -4)));
  for (const f of stale) rmSync(join("public/voice", f));
  if (stale.length) console.log(`Removed ${stale.length} clips no line uses any more.`);
  const total = ["public/art", "public/voice"].flatMap((d) => readdirSync(d).map((f) => join(d, f))).reduce((n, f) => n + statSync(f).size, 0);
  console.log(`Voice: ${keys.length} clips (${missing} lines not recorded yet). Art: ${Object.keys(index).length}. Shipped: ${(total / 1024 / 1024).toFixed(1)} MB`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
