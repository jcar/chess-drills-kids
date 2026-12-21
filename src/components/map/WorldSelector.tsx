// Home: one card per installed opening (all open from day 1, since the players
// play both colours every tournament), each with its winding lesson path.

import { ArtImage } from "../ArtImage.tsx";
import { Castle, Crown, Lock, Shield, Star, Swords, type LucideIcon } from "lucide-react";
import { PLUGINS } from "../../plugins/registry.ts";
import type { OpeningPlugin } from "../../plugins/types.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { ProfileBar } from "../profile/ProfileBar.tsx";
import { clearBeltPending, isNodeUnlocked, useActiveProfile, useLevelConfig, type Crown as CrownKind } from "../../store/useProfileStore.ts";
import { useState } from "react";
import { nextBeltProgress } from "../../game/belts.ts";
import { BOSS_NODE_IDS } from "../../plugins/registry.ts";
import { BeltCeremony } from "../belts/BeltCeremony.tsx";
import { BeltKnot } from "../belts/BeltKnot.tsx";
import { BeltScreen } from "../belts/BeltScreen.tsx";
import { TodayButton } from "../session/TodayButton.tsx";

const FALLBACK_ICONS: Record<OpeningPlugin["fallbackIcon"], LucideIcon> = { castle: Castle, shield: Shield, swords: Swords, crown: Crown, star: Star };

const ACCENT = {
  emerald: { ring: "ring-emerald-400", bg: "bg-emerald-500", grad: "from-emerald-600/40" },
  amber: { ring: "ring-amber-400", bg: "bg-amber-500", grad: "from-amber-600/40" },
  sapphire: { ring: "ring-blue-400", bg: "bg-blue-500", grad: "from-blue-600/40" },
  crimson: { ring: "ring-rose-400", bg: "bg-rose-600", grad: "from-rose-600/40" },
} as const;

const CROWN_COLOR: Record<CrownKind, string> = { none: "", bronze: "text-orange-400", silver: "text-slate-200", gold: "text-amber-300" };

const SIDE_LABEL: Record<OpeningPlugin["repertoireSlot"], string> = {
  "white-main": "White",
  "black-vs-e4": "Black vs e4",
  "black-vs-d4": "Black vs d4",
  bonus: "Bonus",
};

export function WorldSelector({ onOpen }: { onOpen: (nodeId: string) => void }) {
  const profile = useActiveProfile();
  const notation = useLevelConfig().notation;
  const [beltOpen, setBeltOpen] = useState(false);
  if (beltOpen) return <BeltScreen onExit={() => setBeltOpen(false)} />;
  const next = nextBeltProgress(profile, BOSS_NODE_IDS);
  const doneGoals = next ? next.goals.filter((g) => g.done).length : 0;
  return (
    <div className="h-app overflow-y-auto">
      {profile.beltPending && <BeltCeremony belt={profile.beltPending} onDone={() => clearBeltPending(profile.id)} />}
      <header className="flex items-center justify-between gap-2 px-5 pt-4">
        <div className="hidden text-2xl font-black tracking-tight lg:block">Opening Quest</div>
        <button
          className="flex min-h-[64px] shrink-0 items-center gap-2 rounded-2xl bg-slate-800/80 px-3 py-1 active:bg-slate-700"
          onClick={() => setBeltOpen(true)}
          aria-label={`${profile.belt} belt`}
          data-testid="belt-chip"
        >
          <BeltKnot belt={profile.belt} size={48} />
          {next && (
            <div className="flex gap-1" aria-hidden>
              {next.goals.map((g) => (
                <div key={g.kind} className={`h-3 w-3 rounded-full ${g.done ? "bg-emerald-400" : "bg-slate-600"}`} />
              ))}
            </div>
          )}
          <span className="sr-only">{doneGoals} goals done</span>
        </button>
        <ProfileBar />
        <TodayButton />
        <div className="flex items-center gap-2 rounded-full bg-slate-800 px-4 py-2 text-lg font-extrabold" aria-label="experience points">
          <Star size={22} className="fill-amber-400 text-amber-400" /> {profile.xp}
        </div>
      </header>
      <div className="grid gap-5 p-5 md:grid-cols-2">
        {PLUGINS.map((plugin) => {
          const a = ACCENT[plugin.accentTheme];
          const Icon = FALLBACK_ICONS[plugin.fallbackIcon];
          return (
            <section key={plugin.id} className={`rounded-3xl bg-gradient-to-b ${a.grad} to-slate-900/60 p-5 ring-1 ring-white/10`}>
              <button className="flex w-full items-center gap-4 text-left" onClick={() => void speak(plugin.introVoice)}>
                <ArtImage
                  name={plugin.assets.badge.id}
                  size={88}
                  className="shrink-0 drop-shadow-xl"
                  fallback={
                    <div className={`grid h-20 w-20 shrink-0 place-items-center rounded-2xl ${a.bg} shadow-lg`}>
                      <Icon size={44} />
                    </div>
                  }
                />
                <div>
                  <div className="text-2xl font-black">{plugin.title}</div>
                  {notation && plugin.bookName && (
                    <div className="text-base font-semibold text-slate-300" data-testid="world-book-name">
                      {plugin.bookName}
                    </div>
                  )}
                  <div className="mt-1 inline-flex items-center gap-2 rounded-full bg-black/30 px-3 py-1 text-base font-bold">
                    <span className={`h-4 w-4 rounded-full ${plugin.playerColor === "w" ? "bg-white" : "bg-slate-950 ring-2 ring-white/60"}`} />
                    {SIDE_LABEL[plugin.repertoireSlot]}
                  </div>
                </div>
              </button>
              <ol className="mt-5 flex flex-col items-center gap-4">
                {plugin.nodes.map((node, i) => {
                  const open = isNodeUnlocked(plugin, i, profile);
                  const prog = profile.nodes[node.id];
                  const offset = ["translate-x-0", "translate-x-10", "translate-x-0", "-translate-x-10"][i % 4];
                  return (
                    <li key={node.id} className={`${offset} flex flex-col items-center`}>
                      <button
                        className={`btn relative grid h-24 w-24 place-items-center rounded-full ${open ? `${a.bg} ring-4 ${a.ring}` : "bg-slate-700 text-slate-400"}`}
                        disabled={!open}
                        onClick={() => onOpen(node.id)}
                        aria-label={`${node.title}${open ? "" : " (locked)"}`}
                      >
                        {open ? node.kind === "boss" ? <Swords size={40} /> : <span className="text-3xl font-black">{i + 1}</span> : <Lock size={34} />}
                        {prog && prog.crown !== "none" && <Crown size={30} className={`absolute -top-4 ${CROWN_COLOR[prog.crown]} fill-current`} />}
                      </button>
                      <div className="mt-2 text-base font-bold">{node.shortLabel}</div>
                      {prog && (
                        <div className="flex gap-0.5">
                          {[1, 2, 3].map((n) => (
                            <Star key={n} size={16} className={n <= prog.bestStars ? "fill-amber-400 text-amber-400" : "text-slate-600"} />
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
