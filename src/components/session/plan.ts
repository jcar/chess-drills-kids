// The daily session's order (SPEC §12, round 2): warm-up → Shield Check (only if
// something is due) → the player picks an opening, "Tactics" or "Finish the Game" → its
// next lesson → "Great practice today!". About ten minutes. Pure, so it is unit-tested.

import type { Profile } from "../../store/useProfileStore.ts";

export type SessionStep = "warmup" | "shield" | "pick-world" | "lesson" | "done";

export function nextStep(step: SessionStep, dueCount: number): SessionStep {
  switch (step) {
    case "warmup":
      return dueCount > 0 ? "shield" : "pick-world";
    case "shield":
      return "pick-world";
    case "pick-world":
      return "lesson";
    case "lesson":
    case "done":
      return "done";
  }
}

/** The first unfinished lesson of a path; once all are done, its boss (or last) one for more practice. */
export function nextLesson<L extends { id: string; kind: string }>(lessons: readonly L[], profile: Profile): L {
  const open = lessons.find((n) => !profile.nodes[n.id]?.completed);
  return open ?? lessons.find((n) => n.kind === "boss") ?? lessons[lessons.length - 1];
}

/** One star for each part done: warm-up, Shield Check (counts when nothing was due), lesson. */
export function sessionStars(parts: { warmup: boolean; shield: boolean; lesson: boolean }): number {
  return Number(parts.warmup) + Number(parts.shield) + Number(parts.lesson);
}
