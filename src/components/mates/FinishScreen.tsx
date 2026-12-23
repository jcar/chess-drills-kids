// The "Finish the Game" lessons, one big card each with a picture of the pieces you win with.

import { ArrowLeft, ChessKing, ChessQueen, ChessRook, CircleHelp, Lock, Star, Swords } from "lucide-react";
import { useEffect } from "react";
import { speak, stopSpeaking } from "../../audio/VoiceCoach.ts";
import type { Heavy } from "../../mates/board.ts";
import { MATE_LESSONS, MATE_WORLD, type MateLesson } from "../../mates/lessons.ts";
import { isNodeUnlocked, useActiveProfile } from "../../store/useProfileStore.ts";
import { IconButton } from "../IconButton.tsx";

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

export function FinishScreen({ onOpen, onExit }: { onOpen: (id: string) => void; onExit: () => void }) {
  const profile = useActiveProfile();
  useEffect(() => {
    void speak(MATE_WORLD.intro);
    return stopSpeaking;
  }, []);
  const next = MATE_LESSONS.findIndex((l, i) => isNodeUnlocked({ nodes: MATE_LESSONS }, i, profile) && !profile.nodes[l.id]?.completed);
  return (
    <div className="h-app overflow-y-auto" data-testid="finish-screen">
      <div className="mx-auto flex min-h-full max-w-[1100px] flex-col gap-4 p-4">
        <header className="flex items-center gap-4">
          <IconButton icon={ArrowLeft} label="Home" name="back home" onClick={onExit} />
          <div>
            <h1 className="text-3xl leading-tight font-black">{MATE_WORLD.title}</h1>
            <p className="text-base font-bold text-slate-300">How to checkmate when you are far ahead</p>
          </div>
        </header>
        <ol className="grid flex-1 content-center gap-4 portrait:grid-cols-2 landscape:grid-cols-3">
          {MATE_LESSONS.map((l, i) => {
            const open = isNodeUnlocked({ nodes: MATE_LESSONS }, i, profile);
            const prog = profile.nodes[l.id];
            return (
              <li key={l.id}>
                <button
                  className={`btn flex h-52 w-full flex-col items-center justify-center gap-3 rounded-3xl px-3 ${open ? "bg-violet-700" : "bg-slate-700 text-slate-400"} ${i === next ? "next-lesson" : ""}`}
                  disabled={!open}
                  onClick={() => onOpen(l.id)}
                  aria-label={`${l.title}${open ? "" : " (locked)"}`}
                  data-next={i === next ? "1" : undefined}
                >
                  {open ? <Picture lesson={l} /> : <Lock size={44} />}
                  <span className="text-xl leading-tight font-black">
                    {i + 1}. {l.title}
                  </span>
                  <span className="flex gap-1" aria-hidden>
                    {[1, 2, 3].map((n) => (
                      <Star key={n} size={22} className={n <= (prog?.bestStars ?? 0) ? "fill-amber-400 text-amber-400" : "text-white/30"} />
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
