import { describe, expect, it } from "vitest";
import { MAX_WORDS, wordCount } from "../../plugins/validate.ts";
import { APP_LINES } from "../registry.ts";
import { WARMUP_LINES } from "../warmups.ts";

describe("warm-up, review and session lines", () => {
  it("are namespaced, short, notation-free and unique", () => {
    expect(WARMUP_LINES.length).toBeGreaterThan(20);
    for (const l of WARMUP_LINES) {
      expect(l.voiceId).toMatch(/^(warmup|review|session)\./);
      expect(wordCount(l.voiceText), l.voiceText).toBeLessThanOrEqual(MAX_WORDS);
      expect(l.voiceText).not.toMatch(/\b[a-h][1-8]\b|\b[KQRBN][a-h]?x?[a-h][1-8]\b|O-O/);
    }
    expect(new Set(WARMUP_LINES.map((l) => l.voiceId)).size).toBe(WARMUP_LINES.length);
  });

  it("are registered for the voice build", () => {
    const ids = new Set(APP_LINES.map((l) => l.voiceId));
    for (const l of WARMUP_LINES) expect(ids.has(l.voiceId)).toBe(true);
  });
});
