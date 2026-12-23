// The "Finish the Game" lessons, one big card each with a picture of the pieces you win with.

import { ChessKing, ChessQueen, ChessRook, CircleHelp, Swords } from "lucide-react";
import type { Heavy } from "../../mates/board.ts";
import { MATE_LESSONS, MATE_WORLD, type MateLesson } from "../../mates/lessons.ts";
import { LessonCards } from "../LessonCards.tsx";

const PIECE = { q: ChessQueen, r: ChessRook } as const;

function Picture({ lesson }: { lesson: MateLesson }) {
  if (lesson.kind === "sort") return <CircleHelp size={52} />;
  if (lesson.kind === "boss") return <Swords size={52} />;
  return (
    <span className="flex items-center">
      {lesson.pieces[0].map((t: Heavy, i) => {
        const Icon = PIECE[t];
        return <Icon key={i} size={50} />;
      })}
      <ChessKing size={38} className="self-end opacity-70" />
    </span>
  );
}

export function FinishScreen(props: { onOpen: (id: string) => void; onExit: () => void }) {
  return (
    <LessonCards
      testId="finish-screen"
      title={MATE_WORLD.title}
      about="How to checkmate when you are far ahead"
      intro={MATE_WORLD.intro}
      lessons={MATE_LESSONS}
      look="bg-violet-700"
      columns="landscape:grid-cols-3"
      picture={(l) => <Picture lesson={l} />}
      {...props}
    />
  );
}
