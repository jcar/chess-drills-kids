// One line about the last graded move, for levels with notation: what it was, and what
// was stronger when something was. On-screen text only.

import type { MoveNote } from "../../game/LessonController.ts";
import type { Verdict } from "../../engine/CoachEvaluator.ts";

const WORDS: Record<Verdict, string> = {
  gift: "takes free material",
  great: "good move",
  "off-plan": "not this lesson's plan",
  habit: "a habit to break",
  principle: "breaks an opening rule",
  okay: "playable",
  slip: "a little weak",
  blunder: "a mistake",
  "missed-recapture": "misses a recapture",
  "missed-gift": "misses free material",
  "missed-mate": "misses checkmate",
};

export function noteText(n: MoveNote): string {
  // A move that was taken back is the player's to find again, so its answer is not given away.
  const better = n.bestSan && !n.undone ? ` Stronger: ${n.bestSan}.` : "";
  return `${n.san}: ${WORDS[n.verdict]}.${better}${n.undone ? " Taken back." : ""}`;
}
