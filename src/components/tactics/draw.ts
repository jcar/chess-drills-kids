import type { Found } from "../../tactics/motifs.ts";
import type { DrawableShape } from "../../plugins/types.ts";

/** The trick, drawn: an arrow to each piece it hits (through the first one, for a pin or a skewer). */
export function drawTrick(f: Found): DrawableShape[] {
  const ends = f.motif === "fork" ? f.targets : [f.targets[1]];
  return [...ends.map((dest) => ({ orig: f.by, dest, brush: "sapphire" as const })), ...f.targets.map((orig) => ({ orig, brush: "crimson" as const }))];
}
