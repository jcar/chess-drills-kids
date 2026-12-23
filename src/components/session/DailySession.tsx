// "Play today" (SPEC §12, round 2): warm-up → Shield Check (if anything is due)
// → the player taps an opening's big emblem, "Tactics" or "Finish the Game" → its next
// lesson → "Great practice today!" with stars and XP. About ten minutes.

import confetti from "canvas-confetti";
import { BookOpen, Castle, ChessKing, Crown, Flame, Home, Shield, Star, Swords, X, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { speak } from "../../audio/VoiceCoach.ts";
import { sfx } from "../../audio/SoundEngine.ts";
import { SESSION } from "../../lines/warmups.ts";
import { MATE_LESSONS, MATE_WORLD } from "../../mates/lessons.ts";
import { PLUGINS } from "../../plugins/registry.ts";
import type { OpeningPlugin } from "../../plugins/types.ts";
import { shownCards, shownMissed, shownOpenings } from "../../store/openings.ts";
import { DAILY_LIMIT, dueToday, refreshCards, reviewedToday, withComeback } from "../../store/review.ts";
import { profilesStore, useActiveProfile, type MissedPosition, type ReviewCard } from "../../store/useProfileStore.ts";
import { TACTIC_LESSONS, TACTIC_WORLD } from "../../tactics/puzzles.ts";
import type { WarmupId } from "../../warmups/schedule.ts";
import { AnyLesson } from "../AnyLesson.tsx";
import { WarmupRunner } from "../warmups/WarmupRunner.tsx";
import { nextLesson, nextStep, sessionStars, type SessionStep } from "./plan.ts";
import { ShieldCheck } from "./ShieldCheck.tsx";

const ICONS: Record<OpeningPlugin["fallbackIcon"], LucideIcon> = { castle: Castle, shield: Shield, swords: Swords, crown: Crown, star: Star };
const ACCENT_BG: Record<OpeningPlugin["accentTheme"], string> = { emerald: "bg-emerald-500 ring-emerald-300", amber: "bg-amber-500 ring-amber-300", sapphire: "bg-blue-500 ring-blue-300", crimson: "bg-rose-600 ring-rose-300" };

/** What a player can pick besides an opening: the same two, in the same colours, as on the home screen. */
const EXTRAS = [
  { ...TACTIC_WORLD, lessons: TACTIC_LESSONS, icon: Zap, look: "bg-orange-700 ring-orange-400" },
  { ...MATE_WORLD, lessons: MATE_LESSONS, icon: ChessKing, look: "bg-violet-700 ring-violet-400" },
];

const PIPS: { step: SessionStep[]; icon: LucideIcon; label: string }[] = [
  { step: ["warmup"], icon: Flame, label: "warm-up" },
  { step: ["shield"], icon: Shield, label: "shield check" },
  { step: ["pick-world", "lesson"], icon: BookOpen, label: "lesson" },
  { step: ["done"], icon: Star, label: "done" },
];

function activeSnapshot() {
  const s = profilesStore.getSnapshot();
  return s.profiles.find((p) => p.id === s.activeId) ?? s.profiles[0];
}

export function DailySession({ warmup, startXp, onExit }: { warmup: WarmupId; startXp: number; onExit: () => void }) {
  const profile = useActiveProfile();
  const [step, setStep] = useState<SessionStep>("warmup");
  const [due, setDue] = useState<ReviewCard[]>([]);
  const [comeback, setComeback] = useState<MissedPosition | null>(null);
  const [parts, setParts] = useState({ warmup: false, shield: false, lesson: false });
  const [lesson, setLesson] = useState<{ id: string; playsBefore: number } | null>(null);

  const afterWarmup = () => {
    // Handlers may read the store; render never does.
    refreshCards(activeSnapshot().id, PLUGINS);
    const now = new Date();
    const snap = activeSnapshot();
    // Cards of an opening this player has put away wait; they still count toward today's cap if already done.
    const showing = shownCards(snap.cards, PLUGINS, snap);
    const limit = DAILY_LIMIT - (reviewedToday(snap.cards, now) - reviewedToday(showing, now));
    const { cards, comeback: cb } = withComeback(dueToday(showing, now, limit), showing, shownMissed(snap.missed, PLUGINS, snap), now, limit);
    setDue(cards);
    setComeback(cb);
    setParts((p) => ({ ...p, warmup: true, shield: cards.length === 0 }));
    setStep(nextStep("warmup", cards.length));
  };

  const pick = (lessons: readonly { id: string; kind: string }[]) => {
    const { id } = nextLesson(lessons, profile);
    setLesson({ id, playsBefore: profile.nodes[id]?.plays ?? 0 });
    setStep("lesson");
  };

  const afterLesson = () => {
    const played = lesson ? (activeSnapshot().nodes[lesson.id]?.plays ?? 0) > lesson.playsBefore : false;
    setParts((p) => ({ ...p, lesson: played }));
    setStep("done");
  };

  if (step === "warmup") return <WarmupRunner id={warmup} lead={SESSION.start} onDone={afterWarmup} onExit={onExit} />;
  if (step === "shield")
    return (
      <ShieldCheck
        cards={due}
        comeback={comeback}
        profileId={profile.id}
        onExit={onExit}
        onDone={() => {
          setParts((p) => ({ ...p, shield: true }));
          setStep(nextStep("shield", 0));
        }}
      />
    );
  if (step === "lesson" && lesson) return <AnyLesson id={lesson.id} onExit={afterLesson} />;

  return (
    <div className="h-app flex flex-col gap-4 overflow-y-auto p-4" data-testid="session" data-step={step}>
      <div className="flex items-center gap-2">
        <button className="btn grid h-[60px] w-[60px] place-items-center bg-slate-700" onClick={onExit} aria-label="back home">
          <X size={30} />
        </button>
        <div className="flex flex-1 justify-center gap-3" aria-label="today's steps">
          {PIPS.map((pip) => {
            const i = PIPS.indexOf(pip);
            const at = PIPS.findIndex((x) => x.step.includes(step));
            const Icon = pip.icon;
            return (
              <div key={pip.label} title={pip.label} className={`grid h-12 w-12 place-items-center rounded-full ${i < at ? "bg-amber-500" : i === at ? "bg-amber-500 ring-4 ring-white/70" : "bg-slate-700/70"}`}>
                <Icon size={24} />
              </div>
            );
          })}
        </div>
        <div className="w-[60px]" />
      </div>
      {step === "pick-world" && <WorldPick plugins={shownOpenings(PLUGINS, profile)} onPick={pick} />}
      {step === "done" && <SessionDone stars={sessionStars(parts)} xp={Math.max(0, profile.xp - startXp)} onHome={onExit} />}
    </div>
  );
}

function WorldPick({ plugins, onPick }: { plugins: OpeningPlugin[]; onPick: (lessons: readonly { id: string; kind: string }[]) => void }) {
  useEffect(() => {
    void speak(SESSION.pickWorld);
  }, []);
  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] content-center gap-5 md:px-8">
      {plugins.map((plugin) => (
        <Choice key={plugin.id} testId="today-opening" title={plugin.title} icon={ICONS[plugin.fallbackIcon]} look={ACCENT_BG[plugin.accentTheme]} side={plugin.playerColor} onTap={() => onPick(plugin.nodes)} />
      ))}
      {EXTRAS.map(({ id, title, lessons, icon, look }) => (
        <Choice key={id} testId={`today-${id}`} title={title} icon={icon} look={look} onTap={() => onPick(lessons)} />
      ))}
    </div>
  );
}

function Choice({ testId, title, icon: Icon, look, side, onTap }: { testId: string; title: string; icon: LucideIcon; look: string; side?: "w" | "b"; onTap: () => void }) {
  return (
    <button className={`btn flex flex-col items-center justify-center gap-4 rounded-3xl px-4 py-6 ring-4 ${look}`} onClick={onTap} data-testid={testId} aria-label={title}>
      <Icon size={110} strokeWidth={1.75} />
      <span className="flex items-center gap-3 text-3xl font-black">
        {side && <span className={`h-6 w-6 shrink-0 rounded-full ${side === "w" ? "bg-white" : "bg-slate-950 ring-2 ring-white/70"}`} />}
        {title}
      </span>
    </button>
  );
}

function SessionDone({ stars, xp, onHome }: { stars: number; xp: number; onHome: () => void }) {
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    sfx.fanfare();
    void confetti({ particleCount: 160, spread: 90, origin: { y: 0.55 } });
    void speak(SESSION.done);
  }, []);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8">
      <div className="text-center text-4xl font-black">Great practice today!</div>
      <div className="flex gap-3" aria-label={`${stars} stars`}>
        {[1, 2, 3].map((n) => (
          <Star key={n} size={88} className={n <= stars ? "fill-amber-400 text-amber-400" : "text-slate-600"} />
        ))}
      </div>
      <div className="flex items-center gap-3 rounded-full bg-slate-800 px-6 py-3 text-3xl font-black" aria-label={`${xp} experience points today`}>
        <Star size={34} className="fill-amber-400 text-amber-400" /> +{xp}
      </div>
      <button className="btn flex w-72 items-center justify-center gap-3 bg-emerald-500 text-2xl" onClick={onHome} aria-label="home">
        <Home size={30} /> Home
      </button>
    </div>
  );
}
