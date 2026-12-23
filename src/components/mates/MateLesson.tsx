// One "Finish the Game" lesson, start to stars: Watch, Build and On your own for an
// ending; three endings in a row for the boss; the sorting game and three endings with a
// stalemate trap for the first lesson.

import { Check, Crown, Eye, Hammer, Minus, Play, RotateCcw, Trophy, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import { speak, stopSpeaking } from "../../audio/VoiceCoach.ts";
import { rngFromUrl } from "../../game/rng.ts";
import { CORE } from "../../lines/core.ts";
import { MATES } from "../../lines/mates.ts";
import type { Pos } from "../../mates/board.ts";
import { randomStart, trapPuzzle, type MateLesson as Lesson } from "../../mates/lessons.ts";
import { loadTables } from "../../mates/loadTables.ts";
import type { VoiceLine } from "../../plugins/types.ts";
import { addXp, recordLessonStars, recordPlayDay } from "../../store/useProfileStore.ts";
import { IconButton } from "../IconButton.tsx";
import { WarmupShell } from "../warmups/WarmupShell.tsx";
import { PlayOut, type WinInfo } from "./PlayOut.tsx";
import { SortGame } from "./SortGame.tsx";
import { WatchMate } from "./WatchMate.tsx";

const WIN_XP = 5;

type Step = { kind: "watch" | "build" | "solo"; start: Pos; say?: VoiceLine } | { kind: "sort" };

function plan(lesson: Lesson): Step[] {
  const rng = rngFromUrl() ?? Math.random;
  if (lesson.kind === "sort") return [{ kind: "sort" }, ...[MATES.finish, MATES.another, MATES.another].map((say) => ({ kind: "solo" as const, start: trapPuzzle(rng), say }))];
  if (lesson.kind === "boss") return lesson.pieces.map((men, i) => ({ kind: "solo", start: randomStart(men, rng), say: i ? MATES.another : MATES.boss }));
  return [
    { kind: "watch", start: lesson.start!, say: lesson.watch },
    { kind: "build", start: lesson.start!, say: MATES.build },
    { kind: "solo", start: randomStart(lesson.pieces[0], rng), say: MATES.solo },
  ];
}

const STEP = { watch: { icon: Eye, label: "Watch" }, build: { icon: Hammer, label: "Build" }, solo: { icon: User, label: "On your own" }, sort: { icon: Crown, label: "Which is it?" } } as const;

export function MateLesson({ lesson, onExit }: { lesson: Lesson; onExit: () => void }) {
  const [ready, setReady] = useState(false);
  const [run, setRun] = useState(0);
  useEffect(() => {
    let on = true;
    recordPlayDay();
    void loadTables(() => !on).then(() => on && setReady(true));
    return () => {
      on = false;
      stopSpeaking();
    };
  }, []);
  if (!ready)
    return (
      <div className="h-app flex flex-col p-4" data-testid="mate-lesson-loading">
        <IconButton icon={X} label="Exit" name="exit, back home" onClick={onExit} />
        <Crown size={96} className="m-auto animate-pulse text-violet-400" aria-hidden />
      </div>
    );
  return <Run key={run} lesson={lesson} onExit={onExit} onAgain={() => setRun(run + 1)} />;
}

function Run({ lesson, onExit, onAgain }: { lesson: Lesson; onExit: () => void; onAgain: () => void }) {
  const [steps] = useState(() => plan(lesson));
  const [index, setIndex] = useState(0);
  const [sum, setSum] = useState<WinInfo>({ slips: 0, clues: 0 });
  const [sorted, setSorted] = useState({ asked: 0, right: 0 });
  /** Trap endings won with nothing taken back and no clue. */
  const [clean, setClean] = useState(0);
  const [stars, setStars] = useState<1 | 2 | 3 | null>(null);
  const [answers, setAnswers] = useState<HTMLDivElement | null>(null);
  const step = steps[index];
  const sort = lesson.kind === "sort";
  const say = step.kind === "build" || step.kind === "solo" ? step.say : undefined;
  useEffect(() => {
    if (say) void speak(say);
  }, [index, say]);

  const finish = (n: 1 | 2 | 3) => {
    setStars(n);
    recordLessonStars(lesson.id, n);
    void speak(CORE.stars[n]);
  };
  const next = () => setIndex(index + 1);
  const won = (w: WinInfo) => {
    addXp(WIN_XP);
    // Only what the player did alone counts: in Build the arrows are always there.
    const total = step.kind === "solo" ? { slips: sum.slips + w.slips, clues: sum.clues + w.clues } : sum;
    const good = clean + Number(!w.slips && !w.clues);
    setSum(total);
    setClean(good);
    if (index + 1 < steps.length) return next();
    if (sort) {
      const right = sorted.right + good;
      finish(right >= 10 ? 3 : right >= 7 ? 2 : 1);
    } else finish((1 + Number(!total.slips) + Number(!total.clues)) as 1 | 2 | 3);
  };

  const Icon = lesson.kind === "boss" ? Trophy : Crown;
  return (
    <WarmupShell
      testId="mate-lesson"
      title={lesson.title}
      icon={Icon}
      accent="violet"
      score={sort ? sorted.right : undefined}
      scoreIcon={Check}
      scoreLabel="Right"
      finished={stars !== null}
      stars={stars ?? undefined}
      onExit={onExit}
      onNext={onExit}
      attrs={{ lesson: lesson.id, step: step.kind, index }}
      panel={
        <>
          <ol className="flex justify-around rounded-2xl bg-panel/80 px-2 py-2.5" aria-label="steps">
            {steps.map((s, i) => {
              const at = STEP[s.kind];
              const label = lesson.kind === "boss" || (sort && i) ? `${lesson.kind === "boss" ? "Game" : "Win"} ${lesson.kind === "boss" ? i + 1 : i}` : at.label;
              const done = i < index || stars !== null;
              return (
                <li key={i} className="flex flex-1 flex-col items-center gap-1" aria-current={i === index ? "step" : undefined}>
                  <span className={`grid h-10 w-10 place-items-center rounded-full ${done ? "bg-emerald-500" : i === index ? "bg-violet-600 ring-4 ring-white/70" : "bg-slate-700 text-slate-400"}`}>{done ? <Check size={22} /> : <at.icon size={22} />}</span>
                  <span className="text-center text-[12px] leading-tight font-extrabold text-slate-300">{label}</span>
                </li>
              );
            })}
          </ol>
          {step.kind === "watch" && (
            <button
              className="btn flex items-center justify-center gap-2 bg-slate-700 text-lg"
              onClick={() => {
                stopSpeaking();
                next();
              }}
            >
              <Play size={22} /> My turn
            </button>
          )}
          <div ref={setAnswers} className={step.kind === "sort" ? "" : "hidden"} />
          {stars !== null && (
            <>
              {!sort && (
                <ul className="flex flex-col gap-1.5 rounded-2xl bg-panel/80 px-4 py-3 text-base font-bold" data-testid="mate-stars">
                  <Earned got text="Checkmate" />
                  <Earned got={!sum.slips} text="Nothing taken back" />
                  <Earned got={!sum.clues} text="No clues" />
                </ul>
              )}
              <button className="btn flex items-center justify-center gap-2 bg-slate-700 text-lg" onClick={onAgain}>
                <RotateCcw size={22} /> Play it again
              </button>
            </>
          )}
        </>
      }
    >
      {step.kind === "sort" ? (
        <SortGame panel={answers} onProgress={(asked, right) => setSorted({ asked, right })} onDone={next} />
      ) : step.kind === "watch" ? (
        <WatchMate start={step.start} intro={step.say} onDone={next} />
      ) : (
        <PlayOut key={index} start={step.start} arrows={step.kind === "build"} helpAfter={step.start.men.length === 1 && step.start.men[0].t === "r" ? 32 : 20} onWon={won} />
      )}
    </WarmupShell>
  );
}

function Earned({ got, text }: { got: boolean; text: string }) {
  return (
    <li className={`flex items-center gap-2 ${got ? "text-emerald-300" : "text-slate-400"}`}>
      {got ? <Check size={20} /> : <Minus size={20} />} {text}
    </li>
  );
}
