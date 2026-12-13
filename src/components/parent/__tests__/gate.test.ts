import { describe, expect, it } from "vitest";
import { makeGateQuestion } from "../gate.ts";

describe("parent gate", () => {
  it("asks a 6–9 times-table question with the right answer", () => {
    for (const r of [0, 0.3, 0.99]) {
      const q = makeGateQuestion(() => r);
      const [a, b] = q.text.split(" × ").map(Number);
      expect(a).toBeGreaterThanOrEqual(6);
      expect(b).toBeLessThanOrEqual(9);
      expect(q.answer).toBe(String(a * b));
    }
  });
});
