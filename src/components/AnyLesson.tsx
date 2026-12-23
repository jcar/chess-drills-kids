// Any lesson by its id: an opening's, "Finish the Game" or "Tactics". The home screen's pages
// and "Play today" both open lessons through this.

import { findMateLesson } from "../mates/lessons.ts";
import { findNode } from "../plugins/registry.ts";
import { findTacticLesson } from "../tactics/puzzles.ts";
import { LessonRunner } from "./lesson/LessonRunner.tsx";
import { MateLesson } from "./mates/MateLesson.tsx";
import { TacticsLesson } from "./tactics/TacticsLesson.tsx";

export function AnyLesson({ id, onExit }: { id: string; onExit: () => void }) {
  const mate = findMateLesson(id);
  if (mate) return <MateLesson key={id} lesson={mate} onExit={onExit} />;
  const tactic = findTacticLesson(id);
  if (tactic) return <TacticsLesson key={id} lesson={tactic} onExit={onExit} />;
  const found = findNode(id);
  return found ? <LessonRunner key={id} plugin={found.plugin} node={found.node} onExit={onExit} /> : null;
}
