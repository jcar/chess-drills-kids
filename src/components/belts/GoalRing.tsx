// A goal on the belt screen: its picture inside a ring that fills as the player
// gets closer. Tap to hear what it asks.
import { Check } from "lucide-react";
import type { GoalProgress } from "../../game/belts.ts";
import { GOAL_ICON } from "./goalIcons.ts";

export function GoalRing({ goal, onTap, size = 128 }: { goal: GoalProgress; onTap: () => void; size?: number }) {
  const { icon: Icon, color } = GOAL_ICON[goal.kind];
  const r = 44;
  const c = 2 * Math.PI * r;
  const frac = goal.n ? goal.have / goal.n : 1;
  return (
    <button className="flex flex-col items-center gap-1 rounded-3xl p-2 active:bg-white/10" onClick={onTap} aria-label={`${goal.kind}: ${goal.have} of ${goal.n}`} data-testid="belt-goal" data-done={goal.done}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
          <circle cx="50" cy="50" r={r} fill="rgba(15,23,42,0.6)" stroke="rgba(148,163,184,0.25)" strokeWidth="9" />
          {frac > 0 && <circle cx="50" cy="50" r={r} fill="none" stroke={goal.done ? "#34d399" : "#fbbf24"} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} className="transition-[stroke-dasharray] duration-700" />}
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <Icon size={size * 0.38} className={color} />
        </div>
        {goal.done && (
          <div className="absolute -right-1 -top-1 grid h-10 w-10 place-items-center rounded-full bg-emerald-500 text-white shadow-lg">
            <Check size={26} strokeWidth={3.5} />
          </div>
        )}
      </div>
      {/* Small numbers are fine for this age; the ring carries the meaning. */}
      <div className="text-xl font-black tabular-nums">
        {goal.have}
        <span className="text-slate-400">/{goal.n}</span>
      </div>
    </button>
  );
}
