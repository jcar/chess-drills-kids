// The belt screen: every belt from white to black, where this player stands, and for
// the belt they pick what it stands for, what it asks and where in the app that happens.
// Words are for readers and parents; each goal also has its picture, a bar that fills,
// and reads itself aloud when tapped, so a player who can't read yet can still use it.
import { ArrowLeft, Check, Lock, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { speak } from "../../audio/VoiceCoach.ts";
import { BELTS, beltIndex, beltProgress, type BeltId, type BeltProgress, type GoalProgress } from "../../game/belts.ts";
import { GOAL_LINES, PROGRESS } from "../../lines/progress.ts";
import { BOSS_NODE_IDS } from "../../plugins/registry.ts";
import { useActiveProfile } from "../../store/useProfileStore.ts";
import { ArtImage } from "../ArtImage.tsx";
import { CoachCaption } from "../CoachCaption.tsx";
import { shortDate } from "../parent/labels.ts";
import { BeltKnot } from "./BeltKnot.tsx";
import { GOAL_ICON } from "./goalIcons.ts";
import { BELT_MEANS, BELT_NAME, GOAL_HOW, goalTitle } from "./goalText.ts";

export function BeltScreen({ onExit }: { onExit: () => void }) {
  const profile = useActiveProfile();
  const now = beltIndex(profile.belt);
  const nextId = BELTS[now + 1]?.id ?? null;
  // Opens on the belt being worked on (at black: on black).
  const [picked, setPicked] = useState<BeltId>(nextId ?? profile.belt);
  const hasNext = !!nextId;
  useEffect(() => {
    if (hasNext) void speak(PROGRESS.beltScreen);
  }, [hasNext]);
  const all = BELTS.map((b) => beltProgress(profile, b.id, BOSS_NODE_IDS));
  const shown = all[beltIndex(picked)];
  return (
    <div className="h-app overflow-y-auto" data-testid="belt-screen" data-belt={profile.belt}>
      <div className="mx-auto flex max-w-[1100px] flex-col gap-4 px-3 pb-8 pt-3 md:px-5">
        <header className="flex items-center gap-4">
          <button className="btn grid h-[60px] w-[60px] shrink-0 place-items-center bg-slate-700" onClick={onExit} aria-label="back to map">
            <ArrowLeft size={30} />
          </button>
          <div className="min-w-0">
            <h1 className="text-2xl font-black tracking-tight md:text-3xl">Belts</h1>
            <p className="text-sm leading-snug text-slate-300 md:text-base">
              {profile.name} wears the <b className="text-white">{BELT_NAME[profile.belt]} belt</b>. Belts come from what you do in the game, and are never taken away.
            </p>
          </div>
        </header>

        <nav className="grid grid-cols-4 gap-2 sm:grid-cols-8" aria-label="all belts">
          {all.map((b) => (
            <BeltStep key={b.belt.id} progress={b} picked={b.belt.id === picked} onPick={() => setPicked(b.belt.id)} />
          ))}
        </nav>

        <section className="grid gap-4 landscape:grid-cols-[minmax(240px,300px)_1fr] landscape:items-start" data-testid="belt-detail" data-shown={shown.belt.id} data-state={shown.state}>
          <BeltCard progress={shown} before={shown.state === "later" ? BELTS[beltIndex(shown.belt.id) - 1].id : null} />
          <div className="flex flex-col gap-2.5">
            {shown.goals.length ? (
              <>
                <h2 className="px-1 text-lg font-extrabold text-slate-200">
                  {shown.state === "next" || shown.state === "later" ? `To earn the ${BELT_NAME[shown.belt.id]} belt` : `What the ${BELT_NAME[shown.belt.id]} belt took`}
                </h2>
                <ul key={shown.belt.id} className="flex flex-col gap-2.5" aria-label="goals for this belt">
                  {shown.goals.map((g) => (
                    <li key={g.kind}>
                      <GoalRow goal={g} />
                    </li>
                  ))}
                </ul>
                <p className="flex items-center gap-2 px-1 text-sm text-slate-400">
                  <Volume2 size={18} className="shrink-0" /> Tap a goal to hear it.
                </p>
              </>
            ) : (
              <p className="rounded-2xl bg-slate-800/60 p-5 text-lg text-slate-200">Nothing to do for this one: everybody starts with a white belt. Tap the next belt to see what it asks.</p>
            )}
            {/* The coach's words as text, at levels with captions. */}
            <CoachCaption className="text-center" />
          </div>
        </section>
      </div>
    </div>
  );
}

const STATE_LABEL: Record<BeltProgress["state"], string> = { earned: "Earned", current: "Wearing now", next: "Next belt", later: "Later" };

/** One belt on the path. */
function BeltStep({ progress, picked, onPick }: { progress: BeltProgress; picked: boolean; onPick: () => void }) {
  const { belt, state, goals, done } = progress;
  const later = state === "later";
  return (
    <button
      className={`relative flex min-h-[104px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 transition-colors ${
        picked ? "bg-slate-700 ring-4 ring-amber-300" : "bg-slate-800/70 hover:bg-slate-700/70"
      }`}
      onClick={onPick}
      aria-pressed={picked}
      aria-label={`${BELT_NAME[belt.id]} belt: ${STATE_LABEL[state]}`}
      data-testid="belt-step"
      data-belt={belt.id}
      data-state={state}
    >
      <div className={later ? "opacity-45" : ""}>
        <BeltKnot belt={belt.id} size={56} />
      </div>
      <div className={`text-base font-extrabold leading-none ${later ? "text-slate-400" : ""}`}>{BELT_NAME[belt.id]}</div>
      <div className="flex h-5 items-center gap-1 text-xs font-bold leading-none">
        {state === "earned" && (
          <span className="flex items-center gap-0.5 text-emerald-300">
            <Check size={14} strokeWidth={3.5} /> Earned
          </span>
        )}
        {state === "current" && <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-slate-950">You</span>}
        {state === "next" && (
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-slate-950">
            Next {done}/{goals.length}
          </span>
        )}
        {later && <Lock size={14} className="text-slate-500" />}
      </div>
    </button>
  );
}

/** The picked belt: the coach wearing it, what it stands for and how far along it is. */
function BeltCard({ progress, before }: { progress: BeltProgress; before: BeltId | null }) {
  const { belt, state, goals, done, earnedAt } = progress;
  const when = earnedAt ? shortDate(earnedAt) : "";
  const status =
    state === "next"
      ? `${done} of ${goals.length} goals done`
      : state === "later"
        ? `Comes after the ${BELT_NAME[before!]} belt`
        : state === "current"
          ? `Wearing it now${when ? `, since ${when}` : ""}`
          : `Earned${when ? ` ${when}` : ""}`;
  const working = state === "next" || state === "later";
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-slate-800/70 p-4 landscape:flex-col landscape:text-center">
      {/* Keyed, so picking another belt never shows the last one's picture while the new one loads. */}
      <ArtImage key={belt.id} name={`coach.belt-${belt.id}`} size={170} className={`shrink-0 drop-shadow-2xl max-sm:h-24 max-sm:w-24 ${state === "later" ? "opacity-60 grayscale-[35%]" : ""}`} fallback={<BeltKnot belt={belt.id} size={120} />} alt="" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 landscape:items-center">
        <h2 className="flex items-center gap-2 text-2xl font-black">
          <BeltKnot belt={belt.id} size={40} /> {BELT_NAME[belt.id]} belt
        </h2>
        <p className="text-base leading-snug text-slate-200">{BELT_MEANS[belt.id]}</p>
        <p className={`text-base font-extrabold ${working ? "text-amber-300" : "text-emerald-300"}`} data-testid="belt-status">
          {status}
        </p>
        {working && goals.length > 0 && (
          <div className="flex w-full max-w-[220px] gap-1.5" aria-hidden>
            {goals.map((g) => (
              <div key={g.kind} className={`h-2.5 flex-1 rounded-full ${g.done ? "bg-emerald-400" : "bg-slate-600"}`} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** One goal: picture, what it asks, where it happens, and how far along. Tap to hear it. */
function GoalRow({ goal }: { goal: GoalProgress }) {
  const { icon: Icon, color } = GOAL_ICON[goal.kind];
  const frac = goal.n ? goal.have / goal.n : 1;
  return (
    <button
      className="flex w-full items-center gap-3 rounded-2xl bg-slate-800/70 p-3 text-left hover:bg-slate-700/70 active:bg-slate-700 md:gap-4"
      onClick={() => void speak(goal.done ? [GOAL_LINES[goal.kind], PROGRESS.goalDone] : GOAL_LINES[goal.kind])}
      aria-label={`${goalTitle(goal.kind, goal.n)}: ${goal.have} of ${goal.n}`}
      data-testid="belt-goal"
      data-kind={goal.kind}
      data-done={goal.done}
    >
      <div className={`relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl ${goal.done ? "bg-emerald-900/60" : "bg-slate-900/80"}`}>
        <Icon size={34} className={color} />
        {goal.done && (
          <div className="absolute -right-1.5 -top-1.5 grid h-7 w-7 place-items-center rounded-full bg-emerald-500 text-white shadow-lg">
            <Check size={18} strokeWidth={3.5} />
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="text-lg font-extrabold leading-tight">{goalTitle(goal.kind, goal.n)}</div>
        <div className="text-sm leading-snug text-slate-300">{GOAL_HOW[goal.kind]}</div>
        <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-900/80" aria-hidden>
          <div className={`h-full rounded-full transition-[width] duration-700 ${goal.done ? "bg-emerald-400" : "bg-amber-400"}`} style={{ width: `${Math.round(frac * 100)}%` }} />
        </div>
      </div>
      <div className="w-[72px] shrink-0 text-right">
        {goal.done ? (
          <div className="text-lg font-black text-emerald-300">Done</div>
        ) : (
          <div className="text-2xl font-black tabular-nums">
            {goal.have}
            <span className="text-base text-slate-400"> of {goal.n}</span>
          </div>
        )}
      </div>
    </button>
  );
}
