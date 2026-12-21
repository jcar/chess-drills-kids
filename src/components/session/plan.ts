// The daily session's order (SPEC §12, round 2): warm-up → Shield Check (only if
// something is due) → the player picks a world → its next lesson → "Great practice
// today!". About ten minutes. Pure, so it is unit-tested.

import type { OpeningNode, OpeningPlugin } from "../../plugins/types.ts";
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

/** The world's first unfinished lesson; once all are done, its boss (or last) node for more practice. */
export function nextLessonNode(plugin: OpeningPlugin, profile: Profile): OpeningNode {
  const open = plugin.nodes.find((n) => !profile.nodes[n.id]?.completed);
  return open ?? plugin.nodes.find((n) => n.kind === "boss") ?? plugin.nodes[plugin.nodes.length - 1];
}

/** One star for each part done: warm-up, Shield Check (counts when nothing was due), lesson. */
export function sessionStars(parts: { warmup: boolean; shield: boolean; lesson: boolean }): number {
  return Number(parts.warmup) + Number(parts.shield) + Number(parts.lesson);
}
