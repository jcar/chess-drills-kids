// The big "Play today" button on the home screen: starts the daily session with
// the next warm-up in this player's rotation.

import { Play } from "lucide-react";
import { useLocalStore } from "../../store/localStore.ts";
import { recordPlayDay, useActiveProfile } from "../../store/useProfileStore.ts";
import { pickWarmup } from "../../warmups/schedule.ts";
import { playerWarmups, updatePlayerWarmups, warmupStore } from "../../warmups/store.ts";
import { openDailySession } from "./nav.ts";

export function TodayButton() {
  const profile = useActiveProfile();
  const progress = playerWarmups(useLocalStore(warmupStore), profile.id);
  const start = () => {
    const warmup = pickWarmup(profile.level, progress.sessions);
    updatePlayerWarmups(profile.id, (k) => ({ ...k, sessions: k.sessions + 1 }));
    recordPlayDay();
    openDailySession(warmup, profile.xp);
  };
  return (
    <button className="btn flex h-[72px] items-center gap-3 bg-amber-400 px-6 text-2xl text-slate-900" onClick={start} aria-label="Play today">
      <Play size={32} className="fill-slate-900" /> Play today
    </button>
  );
}
