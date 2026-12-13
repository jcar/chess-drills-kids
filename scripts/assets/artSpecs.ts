// App-wide art (plugin badges live in each plugin's assets.ts): kid crests and the
// coach mascot. Prompts are art direction only; manifest.ts adds the style primer.
// All characters are original (SPEC §3.2: never the book's characters).
import type { ArtSpec } from "../../src/plugins/types.ts";

/** One crest per id in CREST_IDS (src/store/useProfileStore.ts). */
export const CREST_ART: ArtSpec[] = [
  { id: "crest.rocket", prompt: "A round crest emblem: a sleek blue rocket blasting upward with a gold flame trail, a tiny chess pawn shape as its window." },
  { id: "crest.cat", prompt: "A round crest emblem: a confident amber cat face with bright green eyes, a small gold crown tilted on one ear." },
  { id: "crest.turtle", prompt: "A round crest emblem: a cheerful emerald-green turtle whose shell pattern is a tiny checkered chessboard." },
  { id: "crest.rabbit", prompt: "A round crest emblem: a speedy pink rabbit mid-leap, ears streaming back, a small star beside it." },
  { id: "crest.bird", prompt: "A round crest emblem: a sky-blue bird with wings spread wide, soaring, a gold sparkle at the wingtip." },
  { id: "crest.fish", prompt: "A round crest emblem: a bold teal fish leaping out of a wave, scales glinting gold." },
  { id: "crest.zap", prompt: "A round crest emblem: a crackling yellow lightning bolt inside a glowing ring, electric sparks." },
  { id: "crest.dog", prompt: "A round crest emblem: a loyal orange puppy face with a big friendly grin and one ear flopped over." },
];

/** Coach mascot auditions. Not shipped: the parent picks one (like the voice samples). */
export const MASCOT_SAMPLES: ArtSpec[] = [
  {
    id: "knight-bot",
    prompt:
      "A friendly little robot shaped like a chess knight, rounded and sleek, glowing emerald visor eyes, a gold whistle on a lanyard like a sports coach, giving a thumbs-up. Full body, standing, three-quarter view.",
  },
  {
    id: "fox",
    prompt:
      "A confident young fox in a sapphire-blue hoodie with a gold pawn logo, holding a golden pawn up proudly, big encouraging smile, a coach's whistle around the neck. Full body, standing, three-quarter view.",
  },
  {
    id: "dragon",
    prompt:
      "A small friendly dragon hatchling with gold and emerald scales, tiny wings, perched happily on top of a stone castle rook, pointing forward like a coach cheering on a player. Full body, three-quarter view.",
  },
];
