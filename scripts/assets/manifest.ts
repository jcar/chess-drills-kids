// Every generated asset, as data. A run generates only what isn't cached yet
// (the cache key hashes model + prompt + settings + variant), so editing a
// line or prompt queues just that asset again.
//
//   sample/…  voice auditions: one line in a few voices, to pick COACH_VOICE
//   line/…    every line the coach says (core + threat + every plugin), id = voice key
//   art/…     plugin badges and emblems (scanned from src/plugins/openings/*/assets.ts)
//             plus core app art (Milestone 5)

import { APP_LINES } from "../../src/lines/registry.ts";
import { pluginLines } from "../../src/plugins/validate.ts";
import type { VoiceLine } from "../../src/plugins/types.ts";
import { spokenText, voiceKey } from "../../src/audio/voiceKey.ts";
import { loadPlugins } from "../lib/plugins.ts";
import { COACH_STYLE, COACH_VOICE, STYLE_PRIMER, type ModelKey } from "./config.ts";
import { sayable } from "./sayable.ts";
import { existsSync } from "node:fs";
import { COACH_BELTS, COACH_POSE_REFS, COACH_POSES, COACH_SHEET, COACH_SHEET_REFS, CREST_ART, MASCOT_SAMPLES } from "./artSpecs.ts";

export type Asset =
  | {
      id: string;
      kind: "image";
      model: ModelKey;
      prompt: string;
      aspect?: string;
      size?: "1K" | "2K" | "4K";
      variants?: number;
      /** Reference images (repo paths), e.g. the chosen mascot's sheet. Their contents are part of the cache key. */
      refs?: string[];
      label: string;
      /** Ship it: `npm run assets:build` writes public/art/<name>-<width>.webp for each width. */
      out?: { name: string; widths: number[]; key?: boolean };
    }
  | {
      id: string;
      kind: "voice";
      model: ModelKey;
      /** Spoken word for word. */
      text: string;
      /** How to say it (delivery only; never spoken). */
      style?: string;
      voice: string;
      label: string;
      out?: { name: string };
      /** The exact words the clip must say; each clip is transcribed and redone if it says anything else. */
      say?: string;
    };

/** Every line the app can say, deduplicated by spoken text. */
export async function allLines(): Promise<VoiceLine[]> {
  const plugins = await loadPlugins();
  const lines = [...APP_LINES, ...plugins.flatMap(pluginLines)];
  const seen = new Set<string>();
  return lines.filter((l) => {
    const key = voiceKey(l.voiceText);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function voiceAsset(id: string, text: string, voice: string, label: string, out?: { name: string }): Asset {
  const say = sayable(spokenText(text));
  return { id, kind: "voice", model: "voice", text: say, style: COACH_STYLE, voice, label, out, say };
}

/** Voice auditions. Not shipped. */
const SAMPLE_VOICES = ["Zephyr", "Puck", "Fenrir", "Leda", "Achird"];
const SAMPLE_TEXT = "Bishop out the gate first, before the door closes! Great move!";

export async function buildManifest(): Promise<Asset[]> {
  const samples = SAMPLE_VOICES.map((v) => voiceAsset(`sample/${v}`, SAMPLE_TEXT, v, `Voice sample: ${v}`));
  const lines = (await allLines()).map((l) => {
    const key = voiceKey(l.voiceText);
    return voiceAsset(`line/${key}`, l.voiceText, COACH_VOICE, `${l.voiceId}: ${spokenText(l.voiceText)}`, { name: key });
  });
  const plugins = await loadPlugins();
  const art: Asset[] = plugins.flatMap((p) =>
    [p.assets.badge, ...p.assets.emblems].map((a) => ({
      id: `art/${a.id}`,
      kind: "image" as const,
      model: "imagePro" as const,
      prompt: `${STYLE_PRIMER}\n\n${a.prompt}\n\nCentered on a flat pure magenta (#FF00FF) background, nothing else in frame.`,
      aspect: "1:1",
      size: "1K" as const,
      label: `${p.title}: ${a.id}`,
      out: { name: a.id, widths: [160, 320], key: true },
    })),
  );
  const onMagenta = (prompt: string) => `${STYLE_PRIMER}\n\n${prompt}\n\nCentered on a flat pure magenta (#FF00FF) background, nothing else in frame.`;
  const crests: Asset[] = CREST_ART.map((a) => ({
    id: `art/${a.id}`,
    kind: "image" as const,
    model: "imageFast" as const,
    prompt: onMagenta(a.prompt),
    aspect: "1:1",
    size: "1K" as const,
    label: `Crest: ${a.id}`,
    out: { name: a.id, widths: [96, 192], key: true },
  }));
  // Mascot auditions: not shipped (no `out`). The chosen one is added as art/coach.
  const mascots: Asset[] = MASCOT_SAMPLES.map((a) => ({
    id: `mascot-sample/${a.id}`,
    kind: "image" as const,
    model: "imagePro" as const,
    prompt: onMagenta(a.prompt),
    aspect: "1:1",
    size: "1K" as const,
    label: `Mascot sample: ${a.id}`,
  }));
  // The coach sheet isn't shipped; once approved it's copied to refs/coach-sheet.jpg and the poses draw from it.
  const sheet: Asset = { id: `coach/${COACH_SHEET.id}`, kind: "image", model: "imagePro", prompt: `${STYLE_PRIMER}\n\n${COACH_SHEET.prompt}`, aspect: "16:9", size: "2K", refs: COACH_SHEET_REFS, label: "Coach character sheet" };
  const poses: Asset[] = COACH_POSE_REFS.every((r) => existsSync(r))
    ? [...COACH_POSES, ...COACH_BELTS].map((a) => ({
        id: `art/${a.id}`,
        kind: "image" as const,
        model: "imagePro" as const,
        prompt: onMagenta(a.prompt),
        aspect: "1:1",
        size: "1K" as const,
        refs: COACH_POSE_REFS,
        label: `Coach pose: ${a.id}`,
        out: { name: a.id, widths: [160, 320], key: true },
      }))
    : [];
  return [...samples, ...lines, ...art, ...crests, ...mascots, sheet, ...poses];
}
