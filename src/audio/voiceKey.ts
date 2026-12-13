// The file key of a spoken line, shared by the voice build (scripts/assets) and
// the app, so the app finds the clip for exactly what it says. Copied from
// ../chess-club/src/lib/voiceKey.ts. Changing a line's text changes its key, so
// a stale clip can never play for new words.

// oxlint-disable-next-line no-misleading-character-class -- ZWJ and variation selector are meant to be matched alone
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;

export function spokenText(text: string): string {
  return text.replace(EMOJI, "").replace(/\s+/g, " ").trim();
}

/** Two 32-bit FNV-1a hashes (different seeds) of the spoken text, as 16 hex digits. */
export function voiceKey(text: string): string {
  const bytes = new TextEncoder().encode(spokenText(text));
  const fnv = (seed: number) => {
    let h = seed >>> 0;
    for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
    return h.toString(16).padStart(8, "0");
  };
  return fnv(0x811c9dc5) + fnv(0x2f9a6b13);
}
