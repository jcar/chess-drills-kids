// Home: one row per installed opening (all open from day 1, since the players
// play both colours every tournament): its name and progress, then its lessons
// as a path of tiles. Four openings fit one iPad screen; more scroll. A player sees
// the openings they have not put away in the parent area (store/openings.ts).

import { ArtImage } from "../ArtImage.tsx";
import { ChessKing, ChevronRight, CircleHelp, Crown, Lock, Star, Swords, Zap, type LucideIcon } from "lucide-react";
import { PLUGINS } from "../../plugins/registry.ts";
import type { OpeningPlugin } from "../../plugins/types.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { ProfileBar } from "../profile/ProfileBar.tsx";
import { shownOpenings } from "../../store/openings.ts";
import { FALLBACK_ICONS, SIDE_LABEL } from "./openingMeta.ts";
import { clearBeltPending, isNodeUnlocked, useActiveProfile, useLevelConfig, type Crown as CrownKind, type Profile } from "../../store/useProfileStore.ts";
import { useCallback, useState } from "react";
import { nextBeltProgress } from "../../game/belts.ts";
import { BOSS_NODE_IDS } from "../../plugins/registry.ts";
import { BeltCeremony } from "../belts/BeltCeremony.tsx";
import { BeltKnot } from "../belts/BeltKnot.tsx";
import { BeltScreen } from "../belts/BeltScreen.tsx";
import { BELT_NAME } from "../belts/goalText.ts";
import { KeySheet } from "../key/KeySheet.tsx";
import { homeKey } from "../key/homeKey.tsx";
import { UpdateToast } from "../../pwa/UpdateToast.tsx";
import { BUILD, buildDate, versionLabel } from "../../pwa/version.ts";
import { MATE_LESSONS, MATE_WORLD } from "../../mates/lessons.ts";
import { TACTIC_LESSONS, TACTIC_WORLD } from "../../tactics/puzzles.ts";
import { TodayButton } from "../session/TodayButton.tsx";

const ACCENT = {
  emerald: { ring: "ring-emerald-400", bg: "bg-emerald-500", grad: "from-emerald-600/40", bar: "bg-emerald-400" },
  amber: { ring: "ring-amber-400", bg: "bg-amber-500", grad: "from-amber-600/40", bar: "bg-amber-400" },
  sapphire: { ring: "ring-blue-400", bg: "bg-blue-500", grad: "from-blue-600/40", bar: "bg-blue-400" },
  crimson: { ring: "ring-rose-400", bg: "bg-rose-600", grad: "from-rose-600/40", bar: "bg-rose-400" },
} as const;

const CROWN_COLOR: Record<CrownKind, string> = { none: "", bronze: "text-orange-400", silver: "text-slate-200", gold: "text-amber-300" };

export function WorldSelector({ onOpen, onExtra }: { onOpen: (nodeId: string) => void; onExtra: (page: "tactics" | "finish") => void }) {
  const profile = useActiveProfile();
  const notation = useLevelConfig().notation;
  const [beltOpen, setBeltOpen] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const closeKey = useCallback(() => setKeyOpen(false), []);
  if (beltOpen) return <BeltScreen onExit={() => setBeltOpen(false)} />;
  const next = nextBeltProgress(profile, BOSS_NODE_IDS);
  const doneGoals = next ? next.goals.filter((g) => g.done).length : 0;
  return (
    <div className="h-app overflow-y-auto">
      {profile.beltPending && <BeltCeremony belt={profile.beltPending} onDone={() => clearBeltPending(profile.id)} />}
      <UpdateToast />
      {keyOpen && <KeySheet title="What everything means" groups={homeKey()} onClose={closeKey} />}
      <div className="mx-auto max-w-[1240px]">
        <header className="flex items-center gap-2 px-2 pt-1 md:px-4">
          <div className="hidden pr-2 text-2xl font-black tracking-tight lg:block">Opening Quest</div>
          <button
            className="flex min-h-[64px] shrink-0 items-center gap-2 rounded-2xl bg-slate-800/80 px-3 py-1 hover:bg-slate-700/80 active:bg-slate-700"
            onClick={() => setBeltOpen(true)}
            aria-label={`${profile.belt} belt`}
            data-testid="belt-chip"
          >
            <BeltKnot belt={profile.belt} size={48} />
            {/* For readers: which belt this is and how far the next one is. The dots say the same in pictures. */}
            <span className="flex flex-col items-start gap-1 leading-none" aria-hidden>
              <span className="text-sm font-extrabold lg:text-base">{BELT_NAME[profile.belt]} belt</span>
              {next && (
                <span className="flex items-center gap-1.5">
                  <span className="flex gap-1">
                    {next.goals.map((g) => (
                      <span key={g.kind} className={`h-2.5 w-2.5 rounded-full ${g.done ? "bg-emerald-400" : "bg-slate-600"}`} />
                    ))}
                  </span>
                  <span className="hidden text-xs font-bold text-slate-300 lg:inline">
                    {doneGoals} of {next.goals.length} to {BELT_NAME[next.belt.id]}
                  </span>
                </span>
              )}
            </span>
            <span className="sr-only">{doneGoals} goals done</span>
            <span className="flex items-center gap-1 border-l border-white/15 pl-2 text-lg font-extrabold lg:ml-1 lg:pl-3" aria-label="experience points">
              <Star size={20} className="fill-amber-400 text-amber-400" /> {profile.xp}
            </span>
          </button>
          <ProfileBar />
          <TodayButton />
        </header>
        <div className="grid gap-2 px-2 py-2 md:px-4">
          {shownOpenings(PLUGINS, profile).map((plugin) => (
            <OpeningRow key={plugin.id} plugin={plugin} profile={profile} notation={notation} onOpen={onOpen} />
          ))}
          <div className="flex gap-2">
            <ExtraBar testId="tactics-bar" icon={Zap} title={TACTIC_WORLD.title} lessons={TACTIC_LESSONS} look="bg-orange-700" profile={profile} onTap={() => onExtra("tactics")} />
            <ExtraBar testId="finish-bar" icon={ChessKing} title={MATE_WORLD.title} lessons={MATE_LESSONS} look="bg-violet-700" profile={profile} onTap={() => onExtra("finish")} />
          </div>
        </div>
        {/* Which version this is. The updater is in Settings, and shows a card here when a new one is ready. */}
        <footer className="-mt-2.5 flex flex-wrap items-center justify-center gap-x-4 px-4 font-bold">
          <button className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm text-slate-300 active:bg-white/10" onClick={() => setKeyOpen(true)} data-testid="open-key">
            <CircleHelp size={18} /> What everything means
          </button>
          <span className="text-[11px] leading-4 text-slate-500" data-testid="home-version">
            Opening Quest · {versionLabel(BUILD)}
            {buildDate(BUILD) ? ` · ${buildDate(BUILD)}` : ""}
          </span>
        </footer>
      </div>
    </div>
  );
}

/** One opening: who it is and how far along, then its lessons left to right. */
function OpeningRow({ plugin, profile, notation, onOpen }: { plugin: OpeningPlugin; profile: Profile; notation: boolean; onOpen: (nodeId: string) => void }) {
  const a = ACCENT[plugin.accentTheme];
  const Icon = FALLBACK_ICONS[plugin.fallbackIcon];
  const done = plugin.nodes.filter((n) => profile.nodes[n.id]?.completed).length;
  // The lesson to play next: the first one that is open and not finished yet.
  const nextIndex = plugin.nodes.findIndex((n, i) => isNodeUnlocked(plugin, i, profile) && !profile.nodes[n.id]?.completed);
  return (
    <section
      className={`rounded-3xl bg-gradient-to-r ${a.grad} to-slate-900/60 px-3 py-1.5 ring-1 ring-white/10 lg:grid lg:grid-cols-[17.5rem_1fr] lg:items-center lg:gap-3 lg:px-4 lg:py-1.5`}
      data-testid="world"
      data-world={plugin.id}
    >
      <button className="flex w-full items-center gap-3 rounded-2xl text-left" onClick={() => void speak(plugin.introVoice)}>
        <ArtImage
          name={plugin.assets.badge.id}
          size={72}
          className="shrink-0 drop-shadow-xl"
          fallback={
            <div className={`grid h-[72px] w-[72px] shrink-0 place-items-center rounded-2xl ${a.bg} shadow-lg`}>
              <Icon size={40} />
            </div>
          }
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xl font-black leading-tight" data-testid="world-title">
            {plugin.title}
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-0.5 text-sm font-bold">
              <span className={`h-3.5 w-3.5 rounded-full ${plugin.playerColor === "w" ? "bg-white" : "bg-slate-950 ring-2 ring-white/60"}`} />
              {SIDE_LABEL[plugin.repertoireSlot]}
            </span>
            <span className="flex min-w-0 flex-1 items-center gap-2 lg:max-w-[7rem]" aria-label={`${done} of ${plugin.nodes.length} lessons done`} data-testid="world-progress">
              <span className="h-2 min-w-8 flex-1 overflow-hidden rounded-full bg-black/40">
                <span className={`block h-full rounded-full ${a.bar}`} style={{ width: `${(100 * done) / plugin.nodes.length}%` }} />
              </span>
              <span className="shrink-0 text-sm font-extrabold tabular-nums text-slate-200">
                {done}/{plugin.nodes.length}
              </span>
            </span>
          </div>
        </div>
      </button>
      <ol className="mt-1 flex flex-wrap gap-x-2 gap-y-3 pt-3 lg:mt-0">
        {plugin.nodes.map((node, i) => {
          const open = isNodeUnlocked(plugin, i, profile);
          const prog = profile.nodes[node.id];
          const isNext = i === nextIndex;
          const look = !open ? "bg-slate-700 text-slate-400" : isNext ? `${a.bg} next-lesson` : prog?.completed ? a.bg : `${a.bg} ring-4 ${a.ring}`;
          return (
            <li key={node.id} className="relative flex min-w-[66px] max-w-[84px] flex-1 basis-0 flex-col items-center xl:min-w-[72px]">
              {/* The path: a line from the lesson before, bright once this one is open. */}
              {i > 0 && <span className={`absolute right-1/2 top-[33px] h-1.5 xl:top-9 w-[calc(100%+0.5rem)] -translate-y-1/2 rounded-full ${open ? a.bar : "bg-slate-700"}`} aria-hidden />}
              <button
                className={`btn relative z-10 grid h-[66px] w-[66px] place-items-center xl:h-[72px] xl:w-[72px] rounded-2xl enabled:hover:brightness-110 ${look}`}
                disabled={!open}
                onClick={() => onOpen(node.id)}
                aria-label={`${node.title}${open ? "" : " (locked)"}`}
                title={notation && node.bookName ? `${node.title}: ${node.bookName}` : node.title}
                data-next={isNext ? "1" : undefined}
              >
                {open ? node.kind === "boss" ? <Swords size={34} /> : <span className="text-3xl font-black">{i + 1}</span> : <Lock size={28} />}
                {prog && prog.crown !== "none" && <Crown size={26} className={`absolute -top-4 ${CROWN_COLOR[prog.crown]} fill-current drop-shadow`} />}
              </button>
              <div className="mt-2 w-full truncate text-center text-sm font-bold">{node.shortLabel}</div>
              <div className="flex h-4 gap-0.5" aria-hidden={!prog}>
                {prog && [1, 2, 3].map((n) => <Star key={n} size={14} className={n <= prog.bestStars ? "fill-amber-400 text-amber-400" : "text-slate-600"} />)}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Lessons that go with every opening, in a slim bar under them so that home stays one screen. */
function ExtraBar({ testId, icon: Icon, title, lessons, look, profile, onTap }: { testId: string; icon: LucideIcon; title: string; lessons: { id: string }[]; look: string; profile: Profile; onTap: () => void }) {
  const done = lessons.filter((l) => profile.nodes[l.id]?.completed).length;
  return (
    <button className={`btn flex min-h-[60px] flex-1 items-center gap-3 rounded-2xl px-4 text-left ${look}`} onClick={onTap} data-testid={testId}>
      <Icon size={32} className="shrink-0" />
      <span className="text-xl leading-tight font-black">{title}</span>
      <span className="ml-auto text-sm font-extrabold tabular-nums" aria-label={`${done} of ${lessons.length} lessons done`}>
        {done}/{lessons.length}
      </span>
      <ChevronRight size={26} className="shrink-0" />
    </button>
  );
}
