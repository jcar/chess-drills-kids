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
 * How the coach sounds. The TTS model speaks its input text word for word, so
 * direction can't go in the text: it rides beside it as `speech_metadata.style`
 * (see `speech` in gemini.ts). Until 2026-12 this was a "Director's notes" header
 * in the text itself; the model then began reading that header aloud.
 */
export const COACH_STYLE =
  "A cool, upbeat arcade-game chess coach: confident, warm and encouraging, never babyish, never scary. Bright energy, a big smile. Clear and a little slow, with small pauses at punctuation.";

/** Shared art direction, prepended to every image prompt (SPEC §8). */
export const STYLE_PRIMER =
  "Sleek modern arcade tactics game illustration. Bold clean silhouettes, crisp vector-like shading, rich slate background tones with emerald, sapphire and gold accents, subtle rim light. Confident and cool, for a 6-year-old tournament chess player, never babyish clipart. Absolutely no text, letters or numbers anywhere in the image.";
