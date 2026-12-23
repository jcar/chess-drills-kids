// The frame every warm-up, Shield Check and Tournament Warm-up shares: the board
// (biggest square that fits), and a side panel with exit, replay, a shrinking
// time bar (no numbers to read), the score, and a big "next" button at the end.

import confetti from "canvas-confetti";
import { ArrowRight, Hourglass, Star, Volume2, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { replayLast, useSpeaking } from "../../audio/VoiceCoach.ts";
import { sfx } from "../../audio/SoundEngine.ts";
import type { Clock } from "./useClock.ts";
import { ClueSlot } from "../board/clueSlot.ts";
import { CoachCaption } from "../CoachCaption.tsx";
import { IconButton } from "../IconButton.tsx";

const ACCENTS = {
  emerald: { bg: "bg-emerald-500", text: "text-emerald-300", bar: "bg-emerald-400" },
  gold: { bg: "bg-amber-500", text: "text-amber-300", bar: "bg-amber-400" },
  sapphire: { bg: "bg-blue-500", text: "text-blue-300", bar: "bg-blue-400" },
  violet: { bg: "bg-violet-600", text: "text-violet-300", bar: "bg-violet-400" },
  crimson: { bg: "bg-rose-600", text: "text-rose-300", bar: "bg-rose-400" },
} as const;

export interface WarmupShellProps {
  title: string;
  icon: LucideIcon;
  accent: keyof typeof ACCENTS;
  clock?: Clock | null;
  /** Things solved or won so far (leave out where nothing is counted). */
  score?: number;
  scoreIcon?: LucideIcon;
  /** The word under the score. */
  scoreLabel?: string;
  /** Time is up or the run is complete: show the stars and the next button. */
  finished: boolean;
  /** Leave out for a screen that isn't scored (no stars, no fanfare). */
  stars?: number;
  /** Where Exit goes, for screen readers. */
  exitName?: string;
  busy?: boolean;
  onExit: () => void;
  onNext: () => void;
  /** Extra panel content (e.g. Shield Check progress). */
  panel?: ReactNode;
  /** data-* attributes on the root (state for tests). */
  attrs?: Record<string, string | number>;
  testId?: string;
  children: ReactNode;
}

export function WarmupShell(props: WarmupShellProps) {
  const speaking = useSpeaking();
  const a = ACCENTS[props.accent];
  const Icon = props.icon;
  const ScoreIcon = props.scoreIcon ?? Star;
  const celebrated = useRef(false);
  const [clueSlot, setClueSlot] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!props.finished || celebrated.current) return;
    celebrated.current = true;
    if (props.stars === undefined) return;
    sfx.fanfare();
    if (props.stars >= 2) void confetti({ particleCount: 120, spread: 75, origin: { y: 0.6 } });
  }, [props.finished, props.stars]);

  const data = Object.fromEntries(Object.entries(props.attrs ?? {}).map(([k, v]) => [`data-${k}`, String(v)]));
  return (
    <div className="h-app mx-auto landscape:max-w-[calc(100dvh+19.5rem)] flex flex-col landscape:flex-row gap-3 p-3" data-testid={props.testId ?? "warmup"} data-finished={props.finished ? "1" : "0"} data-score={props.score} {...data}>
      <div className="board-stage relative flex-1">
        <div className="board-box relative">
          <ClueSlot.Provider value={clueSlot}>{props.children}</ClueSlot.Provider>
          {props.finished && <div className="absolute inset-0 z-20 rounded-xl bg-slate-950/40" />}
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-3 landscape:w-72">
        <div className="flex items-center gap-2">
          <IconButton icon={X} label="Exit" name={`exit, ${props.exitName ?? "back home"}`} onClick={props.onExit} />
          <div className="flex-1" />
          {/* A board's clue button (see ShellClueButton) lands here. */}
          <div ref={setClueSlot} className="contents" />
          <IconButton icon={Volume2} label="Again" name="say it again" onClick={replayLast} look={speaking ? "bg-sky-500" : "bg-sky-700"} />
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-panel/80 px-4 py-3">
          <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${a.bg} shadow-lg`}>
            <Icon size={32} />
          </div>
          <div className="flex-1 text-lg font-extrabold leading-tight">{props.title}</div>
          {props.score !== undefined && <div className="flex flex-col items-center text-amber-300" aria-label={`score ${props.score}`}>
            <span className="flex items-center gap-1">
              <ScoreIcon size={26} className={props.scoreLabel ? "" : "fill-amber-400/80"} />
              <span className="text-3xl font-black">{props.score}</span>
            </span>
            {props.scoreLabel && <span className="text-[12px] leading-none font-extrabold text-slate-400">{props.scoreLabel}</span>}
          </div>}
        </div>

        <CoachCaption />

        {props.clock && (
          <div className="flex items-center gap-3 px-1" aria-label="time left">
            <Hourglass size={26} className={props.clock.fraction < 0.2 ? "text-rose-400" : "text-slate-300"} />
            <div className="h-5 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div className={`h-full rounded-full transition-[width] duration-300 ${props.clock.fraction < 0.2 ? "bg-rose-500" : a.bar}`} style={{ width: `${props.clock.fraction * 100}%` }} />
            </div>
          </div>
        )}

        {props.panel}

        {props.busy && !props.finished && <div className="text-center text-3xl tracking-widest text-slate-400" aria-label="thinking">• • •</div>}

        {props.finished && (
          <div className="mt-auto flex flex-col gap-3">
            {props.stars !== undefined && (
              <div className="flex justify-center gap-2" aria-label={`${props.stars} stars`}>
                {[1, 2, 3].map((n) => (
                  <Star key={n} size={56} className={n <= props.stars! ? "fill-amber-400 text-amber-400" : "text-slate-600"} />
                ))}
              </div>
            )}
            <button className={`btn flex items-center justify-center gap-3 text-2xl ${a.bg}`} onClick={props.onNext} aria-label="next">
              Next <ArrowRight size={30} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
