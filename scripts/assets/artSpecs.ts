// App-wide art (plugin badges live in each plugin's assets.ts): player crests and the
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

/** The chosen coach (parent's pick, 2026-12-13): Knight-Bot. The sheet fixes its look; poses use it as a reference. */
export const COACH_SHEET: ArtSpec = {
  id: "coach.sheet",
  prompt:
    "A clean character concept sheet of the robot in the reference image: a friendly little robot shaped like a chess knight, slate-grey armour with emerald panels and gold trim, glowing emerald visor eyes, a gold coach's whistle on a blue lanyard, a round chess-piece base instead of legs. Keep its identity exactly. Show: a front view, a three-quarter view, and four expression heads (happy, thinking, surprised, cheering). Plain light-grey background, no props, no text or labels.",
};
export const COACH_SHEET_REFS = ["scripts/assets/refs/knight-bot-concept.jpg"];

/** Poses shown beside the coach's voice. The sheet (once approved, in refs/) is the reference. */
export const COACH_POSES: ArtSpec[] = [
  { id: "coach.happy", prompt: "The robot from the reference sheet, smiling with its visor eyes curved happily, giving a thumbs-up. Full body, three-quarter view." },
  { id: "coach.cheer", prompt: "The robot from the reference sheet cheering with both arms raised high, little gold sparkles around it, visor eyes wide with joy. Full body." },
  { id: "coach.think", prompt: "The robot from the reference sheet thinking, one hand on its chin, visor eyes looking up, a small glowing question mark shape made of light beside its head (not a letter, just a curved glow). Full body." },
  { id: "coach.point", prompt: "The robot from the reference sheet pointing forward and slightly to the side with one arm, encouraging, like a coach saying look there. Exactly like the sheet: NO legs, its body rests on the round chess-piece base. Full body, three-quarter view." },
  { id: "coach.oops", prompt: "The robot from the reference sheet with a gentle surprised oops face, one hand on its helmet, kind and not scary. Full body." },
];
export const COACH_POSE_REFS = ["scripts/assets/refs/coach-sheet.jpg"];

/** Knight-Bot wearing each belt (belt screen and ceremony). Same reference sheet as the poses. */
const BELT_COLORS: [string, string][] = [
  ["white", "plain white"],
  ["yellow", "bright yellow"],
  ["orange", "bright orange"],
  ["green", "bright green"],
  ["blue", "bright royal blue"],
  ["purple", "bright purple"],
  ["brown", "rich chocolate brown"],
  ["black", "glossy black with a thin gold stripe at one end"],
];
export const COACH_BELTS: ArtSpec[] = BELT_COLORS.map(([id, color]) => ({
  id: `coach.belt-${id}`,
  prompt: `The robot from the reference sheet standing proud and happy, fists on its hips, wearing a ${color} martial-arts belt tied around its middle with a big knot and two hanging ends. The belt colour must be clearly ${color}. Exactly like the sheet: NO legs, its body rests on the round chess-piece base. Full body, front three-quarter view.`,
}));
