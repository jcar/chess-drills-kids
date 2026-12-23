// The "Tactics" lessons.

import { Swords } from "lucide-react";
import { TACTIC_LESSONS, TACTIC_WORLD } from "../../tactics/puzzles.ts";
import { LessonCards } from "../LessonCards.tsx";
import { MotifIcon } from "./MotifIcon.tsx";

export function TacticsScreen(props: { onOpen: (id: string) => void; onExit: () => void }) {
  return (
    <LessonCards
      testId="tactics-screen"
      title={TACTIC_WORLD.title}
      about="Two-move tricks that win pieces, from your openings"
      intro={TACTIC_WORLD.intro}
      lessons={TACTIC_LESSONS}
      look="bg-orange-700"
      columns="landscape:grid-cols-2"
      picture={(l) => (l.kind === "boss" ? <Swords size={52} /> : <MotifIcon motif={l.kind} size={64} />)}
      {...props}
    />
  );
}
