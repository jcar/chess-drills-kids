// The player's belt and what the next one needs, as picture goals with rings.
// Tapping a goal reads it aloud, so a pre-reader knows what to go do.
import { ArrowLeft, ChevronRight } from "lucide-react";
import { useEffect } from "react";
import { speak } from "../../audio/VoiceCoach.ts";
import { nextBeltProgress, type GoalProgress } from "../../game/belts.ts";
import { GOAL_LINES, PROGRESS } from "../../lines/progress.ts";
import { BOSS_NODE_IDS } from "../../plugins/registry.ts";
import { useActiveProfile } from "../../store/useProfileStore.ts";
import { ArtImage } from "../ArtImage.tsx";
import { CoachCaption } from "../CoachCaption.tsx";
import { BeltKnot } from "./BeltKnot.tsx";
import { GoalRing } from "./GoalRing.tsx";

export function BeltScreen({ onExit }: { onExit: () => void }) {
  const profile = useActiveProfile();
  const next = nextBeltProgress(profile, BOSS_NODE_IDS);
  const hasNext = !!next;
  useEffect(() => {
    if (hasNext) void speak(PROGRESS.beltScreen);
  }, [hasNext]);
  return (
    <div className="h-app flex flex-col overflow-y-auto" data-testid="belt-screen" data-belt={profile.belt}>
      <header className="flex items-center gap-3 px-5 pt-4">
        <button className="btn grid h-[60px] w-[60px] place-items-center bg-slate-700" onClick={onExit} aria-label="back to map">
          <ArrowLeft size={30} />
        </button>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-5 pb-8 landscape:flex-row landscape:gap-12">
        <div className="flex flex-col items-center gap-2">
          <ArtImage name={`coach.belt-${profile.belt}`} size={260} className="drop-shadow-2xl" fallback={<BeltKnot belt={profile.belt} size={160} />} alt={`${profile.belt} belt`} />
          {next && (
            <div className="flex items-center gap-3 rounded-full bg-slate-800/80 px-5 py-2" aria-label={`next: ${next.belt.id} belt`}>
              <BeltKnot belt={profile.belt} size={52} />
              <ChevronRight size={32} className="text-slate-400" />
              <BeltKnot belt={next.belt.id} size={52} />
            </div>
          )}
        </div>
        {next ? (
          <div className="flex flex-col items-center gap-4">
            <div className="grid grid-cols-2 gap-4" aria-label="goals for the next belt">
              {next.goals.map((g) => (
                <GoalButton key={g.kind} goal={g} />
              ))}
            </div>
            {/* Readers see what a tapped goal means; everyone hears it. */}
            <CoachCaption className="w-full max-w-sm text-center" />
          </div>
        ) : (
          <div className="text-3xl font-black text-amber-300">Black belt!</div>
        )}
      </div>
    </div>
  );
}

function GoalButton({ goal }: { goal: GoalProgress }) {
  return <GoalRing goal={goal} onTap={() => void speak(goal.done ? [GOAL_LINES[goal.kind], PROGRESS.goalDone] : GOAL_LINES[goal.kind])} />;
}
