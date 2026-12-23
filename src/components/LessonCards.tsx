// A page of lessons that go with every opening ("Finish the Game", "Tactics"): one big card
// each, with a picture for players who don't read.

import { ArrowLeft, Lock, Star } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { speak, stopSpeaking } from "../audio/VoiceCoach.ts";
import type { VoiceLine } from "../plugins/types.ts";
import { isNodeUnlocked, useActiveProfile } from "../store/useProfileStore.ts";
import { IconButton } from "./IconButton.tsx";

export interface LessonCardsProps<L extends { id: string; title: string }> {
  testId: string;
  title: string;
  about: string;
  intro: VoiceLine;
  lessons: L[];
  /** Card colour, and the grid's columns in landscape. */
  look: string;
  columns: string;
  picture: (lesson: L) => ReactNode;
  onOpen: (id: string) => void;
  onExit: () => void;
}

export function LessonCards<L extends { id: string; title: string }>({ testId, title, about, intro, lessons, look, columns, picture, onOpen, onExit }: LessonCardsProps<L>) {
  const profile = useActiveProfile();
  useEffect(() => {
    void speak(intro);
    return stopSpeaking;
  }, [intro]);
  const isOpen = (i: number) => isNodeUnlocked({ nodes: lessons }, i, profile);
  const next = lessons.findIndex((l, i) => isOpen(i) && !profile.nodes[l.id]?.completed);
  return (
    <div className="h-app overflow-y-auto" data-testid={testId}>
      <div className="mx-auto flex min-h-full max-w-[1100px] flex-col gap-4 p-4">
        <header className="flex items-center gap-4">
          <IconButton icon={ArrowLeft} label="Home" name="back home" onClick={onExit} />
          <div>
            <h1 className="text-3xl leading-tight font-black">{title}</h1>
            <p className="text-base font-bold text-slate-300">{about}</p>
          </div>
        </header>
        <ol className={`grid flex-1 content-center gap-4 portrait:grid-cols-2 ${columns}`}>
          {lessons.map((l, i) => {
            const open = isOpen(i);
            return (
              <li key={l.id}>
                <button
                  className={`btn flex h-52 w-full flex-col items-center justify-center gap-3 rounded-3xl px-3 ${open ? look : "bg-slate-700 text-slate-400"} ${i === next ? "next-lesson" : ""}`}
                  disabled={!open}
                  onClick={() => onOpen(l.id)}
                  aria-label={`${l.title}${open ? "" : " (locked)"}`}
                  data-next={i === next ? "1" : undefined}
                >
                  {open ? picture(l) : <Lock size={44} />}
                  <span className="text-xl leading-tight font-black">
                    {i + 1}. {l.title}
                  </span>
                  <span className="flex gap-1" aria-hidden>
                    {[1, 2, 3].map((n) => (
                      <Star key={n} size={22} className={n <= (profile.nodes[l.id]?.bestStars ?? 0) ? "fill-amber-400 text-amber-400" : "text-white/30"} />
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
