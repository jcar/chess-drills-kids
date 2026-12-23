// One tactics lesson: an example to watch (not for the boss), then six puzzles.

import { Check, Play, RotateCcw, Trophy, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { stopSpeaking } from "../../audio/VoiceCoach.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { rngFromUrl } from "../../game/rng.ts";
import { CORE } from "../../lines/core.ts";
import { TACTICS } from "../../lines/tactics.ts";
import { PLUGINS } from "../../plugins/registry.ts";
import { shownOpenings } from "../../store/openings.ts";
import { addXp, recordLessonStars, recordPlayDay, useActiveProfile } from "../../store/useProfileStore.ts";
import { planLesson, starsFor, type TacticLesson } from "../../tactics/puzzles.ts";
import { WarmupShell } from "../warmups/WarmupShell.tsx";
import { TacticBoard } from "./TacticBoard.tsx";
import { WatchTactic } from "./WatchTactic.tsx";

const SOLVE_XP = 3;

export function TacticsLesson({ lesson, onExit }: { lesson: TacticLesson; onExit: () => void }) {
  const [run, setRun] = useState(0);
  useEffect(() => {
    recordPlayDay();
    return stopSpeaking;
  }, []);
  return <Run key={run} lesson={lesson} onExit={onExit} onAgain={() => setRun(run + 1)} />;
}

function Run({ lesson, onExit, onAgain }: { lesson: TacticLesson; onExit: () => void; onAgain: () => void }) {
  const profile = useActiveProfile();
  const [plan] = useState(() => planLesson(lesson, shownOpenings(PLUGINS, profile).map((p) => p.id), profile.nodes[lesson.id]?.plays ?? 0, rngFromUrl() ?? Math.random));
  const [watching, setWatching] = useState(!!plan.example);
  const [index, setIndex] = useState(0);
  /** For each puzzle done: solved first time with no clue? */
  const [results, setResults] = useState<boolean[]>([]);
  const [stars, setStars] = useState<1 | 2 | 3 | null>(null);

  const solved = (clean: boolean) => {
    addXp(SOLVE_XP);
    const all = [...results, clean];
    setResults(all);
    if (all.length < plan.puzzles.length) return setIndex(index + 1);
    const n = starsFor(all.filter(Boolean).length);
    setStars(n);
    recordLessonStars(lesson.id, n);
    void speak(CORE.stars[n]);
  };
  const first = lesson.kind === "boss" ? TACTICS.boss : TACTICS.find[lesson.kind];

  return (
    <WarmupShell
      testId="tactics-lesson"
      title={lesson.title}
      icon={lesson.kind === "boss" ? Trophy : Zap}
      accent="gold"
      score={results.filter(Boolean).length}
      scoreIcon={Check}
      scoreLabel="First try"
      finished={stars !== null}
      stars={stars ?? undefined}
      onExit={onExit}
      onNext={onExit}
      attrs={{ lesson: lesson.id, step: watching ? "watch" : "solve", index }}
      panel={
        <>
          <ol className="flex justify-around rounded-2xl bg-panel/80 px-2 py-3" aria-label="puzzles">
            {plan.puzzles.map((_, i) => (
              <li
                key={i}
                className={`grid h-9 w-9 place-items-center rounded-full text-base font-black ${i < results.length ? (results[i] ? "bg-emerald-500" : "bg-slate-500") : i === index && !watching ? "bg-amber-500 text-slate-900 ring-4 ring-white/70" : "bg-slate-700 text-slate-400"}`}
                aria-current={i === index && !watching ? "step" : undefined}
              >
                {i < results.length ? <Check size={20} /> : i + 1}
              </li>
            ))}
          </ol>
          {watching && (
            <button
              className="btn flex items-center justify-center gap-2 bg-slate-700 text-lg"
              onClick={() => {
                stopSpeaking();
                setWatching(false);
              }}
            >
              <Play size={22} /> My turn
            </button>
          )}
          {stars !== null && (
            <button className="btn flex items-center justify-center gap-2 bg-slate-700 text-lg" onClick={onAgain}>
              <RotateCcw size={22} /> Play new ones
            </button>
          )}
        </>
      }
    >
      {watching ? <WatchTactic puzzle={plan.example!} onDone={() => setWatching(false)} /> : <TacticBoard key={index} puzzle={plan.puzzles[index]} prompt={index ? TACTICS.another : first} onSolved={solved} />}
    </WarmupShell>
  );
}
