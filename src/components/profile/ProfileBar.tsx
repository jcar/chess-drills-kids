// Home-screen profile switcher: one big crest per player (the picture is what a
// pre-reader recognises), one tap to switch, plus a small settings door.

import { Lock } from "lucide-react";
import { switchProfile, useProfiles } from "../../store/useProfileStore.ts";
import { goParentRoute } from "../parent/route.ts";
import { CrestBadge } from "./CrestBadge.tsx";

export function ProfileBar() {
  const { profiles, activeId } = useProfiles();
  return (
    <nav className="flex min-w-0 flex-1 items-center justify-end gap-2 overflow-x-auto p-2" aria-label="players">
      {profiles.length > 1 &&
        profiles.map((p) => {
          const active = p.id === activeId;
          return (
            <button
              key={p.id}
              className={`flex min-h-[72px] min-w-[72px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 transition ${
                active ? "bg-white/15 ring-4 ring-amber-300" : "opacity-70 active:bg-white/10"
              }`}
              onClick={() => switchProfile(p.id)}
              aria-pressed={active}
              aria-label={`Player ${p.name}`}
              data-testid="profile-switch"
            >
              <CrestBadge crest={p.crest} size={active ? 48 : 42} />
              <span className="max-w-[88px] truncate text-sm font-extrabold">{p.name}</span>
            </button>
          );
        })}
      {profiles.length === 1 && (
        <div className="flex shrink-0 items-center gap-2 rounded-2xl px-2 py-1" aria-label={`Player ${profiles[0].name}`}>
          <CrestBadge crest={profiles[0].crest} size={48} />
          <span className="max-w-[120px] truncate text-base font-extrabold">{profiles[0].name}</span>
        </div>
      )}
      <button
        className="flex h-[60px] w-[60px] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl text-slate-400 active:bg-white/10"
        onClick={() => goParentRoute("parent")}
        aria-label="Settings"
        data-testid="open-parent"
      >
        <Lock size={24} />
        <span className="text-[12px] leading-none font-extrabold">Settings</span>
      </button>
    </nav>
  );
}
