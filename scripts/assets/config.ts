// Models, prices and the spending cap for the Gemini asset pipeline. Copied
// from ../chess-club/scripts/assets/config.ts (models checked there against
// models.list on 2026-10-19); `npm run assets -- --check` re-checks them for
// this key. Prices are conservative estimates (USD) used to stop a run before
// it starts if it would go over budget.

export const MODELS = {
  /** Hero art: mascot, bot portraits, world badges. */
  imagePro: "gemini-3-pro-image",
  /** Bulk art: crests, crowns, emblems. */
  imageFast: "gemini-nano-banana-2.1",
  voice: "gemini-3.8-flash-tts",
  /** Listens to each voice clip to check it says exactly the line. */
  check: "gemini-3.5-flash",
} as const;

export type ModelKey = keyof typeof MODELS;

export const PRICE: Record<ModelKey, number> = {
  imagePro: 0.15,
  imageFast: 0.05,
  voice: 0.01,
  check: 0.002,
};

/** Total spend allowed across all runs (SPEC §8). The ledger keeps the running total. */
export const BUDGET_USD = 30;

export const CACHE_DIR = "scripts/.cache/assets";

/** The coach's voice. Chosen from the sample round (`--only=sample/`); see manifest.ts. */
export const COACH_VOICE = "Leda";

/**
 * The TTS model reads plain-prose directions aloud, so they go in a
 * director's-notes header and only the TRANSCRIPT part is spoken.
 */
export const COACH_DIRECTION =
  "# AUDIO PROFILE: The Coach\nA cool, upbeat arcade-game chess coach: confident, warm and encouraging, never babyish, never scary.\n\n## DIRECTOR'S NOTES\nStyle: bright energy, a big smile, talking to a six-year-old tournament player.\nPace: clear and a little slow, small pauses at punctuation.\n\n## TRANSCRIPT\n";

/** One or two words read like a cue to improvise, so short lines get a firmer note. */
export const COACH_DIRECTION_SHORT = COACH_DIRECTION.replace("## TRANSCRIPT\n", "This is one short line. Say exactly these words, nothing before or after.\n\n## TRANSCRIPT\n");

/** Shared art direction, prepended to every image prompt (SPEC §8). */
export const STYLE_PRIMER =
  "Sleek modern arcade tactics game illustration. Bold clean silhouettes, crisp vector-like shading, rich slate background tones with emerald, sapphire and gold accents, subtle rim light. Confident and cool, for a 6-year-old tournament chess player, never babyish clipart. Absolutely no text, letters or numbers anywhere in the image.";
