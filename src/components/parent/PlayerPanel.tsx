// Everything set or checked for one player in the settings area.

import { Crown, Star, Timer, Trash2 } from "lucide-react";
import { useState } from "react";
import { LEVELS } from "../../game/levels.ts";
import { MATE_LESSONS, MATE_WORLD } from "../../mates/lessons.ts";
import { TACTIC_LESSONS, TACTIC_WORLD } from "../../tactics/puzzles.ts";
import { BOSS_NODE_IDS, PLUGINS } from "../../plugins/registry.ts";
import { nextBeltProgress, type GoalKind } from "../../game/belts.ts";
import { BeltKnot } from "../belts/BeltKnot.tsx";
import {
  CREST_IDS,
  MAX_NAME_LENGTH,
  removeProfile,
  renameProfile,
  setCrest,
  setLevel,
  setUnlockAll,
  switchProfile,
  type Crown as CrownKind,
  type Profile,
} from "../../store/useProfileStore.ts";
import { CrestBadge } from "../profile/CrestBadge.tsx";
import { CRESTS } from "../profile/crests.ts";
import { LEVEL_ORDER, levelBlurb, shortDate } from "./labels.ts";
import { MissedPositions } from "./MissedPositions.tsx";
import { OpeningPicker } from "./OpeningPicker.tsx";
import { isOpeningShown } from "../../store/openings.ts";
import { Section, Toggle, type ConfirmRequest } from "./ui.tsx";

/** Lessons that go with every opening. */
const EXTRAS = [
  { id: TACTIC_WORLD.id, title: TACTIC_WORLD.title, nodes: TACTIC_LESSONS },
  { id: MATE_WORLD.id, title: MATE_WORLD.title, nodes: MATE_LESSONS },
];

const CROWN_COLOR: Record<CrownKind, string> = { none: "text-slate-700", bronze: "text-orange-400", silver: "text-slate-200", gold: "text-amber-300" };

export function PlayerPanel({
  profile,
  canRemove,
  ask,
  onTournamentWarmup,
}: {
  profile: Profile;
  canRemove: boolean;
  ask: (r: ConfirmRequest) => void;
  onTournamentWarmup?: () => void;
}) {
  const [draft, setDraft] = useState(profile.name);
  const dirty = draft.trim() !== profile.name;
  const nodesDone = Object.values(profile.nodes).filter((n) => n.completed).length;
  const next = nextBeltProgress(profile, BOSS_NODE_IDS);

  return (
    <div className="flex flex-col gap-5">
      <Section title="Name and crest" testId="player-identity">
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (renameProfile(profile.id, draft)) setDraft(draft.trim());
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            spellCheck={false}
            aria-label="Name"
            className="h-[60px] min-w-0 flex-1 rounded-2xl bg-slate-800 px-4 text-xl font-bold select-text ring-2 ring-white/10 focus:ring-amber-300 focus:outline-none"
            data-testid="rename-input"
          />
          <button type="submit" className="btn bg-emerald-600 px-6 disabled:opacity-40" disabled={!dirty || !draft.trim()}>
            Save name
          </button>
        </form>
        <div className="mt-4 flex flex-wrap gap-3" role="radiogroup" aria-label="Crest">
          {CREST_IDS.map((c) => {
            const on = profile.crest === c;
            return (
              <button
                key={c}
                role="radio"
                aria-checked={on}
                aria-label={`Crest ${CRESTS[c].label}`}
                onClick={() => setCrest(profile.id, c)}
                className={`grid h-[76px] w-[76px] place-items-center rounded-2xl ${on ? "bg-white/15 ring-4 ring-amber-300" : "bg-slate-800/70"}`}
              >
                <CrestBadge crest={c} size={56} />
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Level" testId="player-level">
        <div className="grid gap-3 md:grid-cols-3" role="radiogroup" aria-label="Level">
          {LEVEL_ORDER.map((lv) => {
            const on = profile.level === lv;
            return (
              <button
                key={lv}
                role="radio"
                aria-checked={on}
                onClick={() => setLevel(profile.id, lv)}
                data-testid={`level-${lv}`}
                className={`min-h-[60px] rounded-2xl px-4 py-3 text-left ${on ? "bg-emerald-700/60 ring-4 ring-emerald-400" : "bg-slate-800/70"}`}
              >
                <span className="flex items-center gap-2 text-lg font-black">
                  {LEVELS[lv].label}
                  {on && <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-xs font-bold">Current</span>}
                </span>
                <span className="mt-1 block text-sm text-slate-300">{levelBlurb(LEVELS[lv])}.</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-slate-400">
          {profile.name} is on <b className="text-slate-200">{LEVELS[profile.level].label}</b> now. Starter and Club are for young players who don't read yet: the app moves a player up
          to Club after three strong boss games and back to Starter after three rough ones, so that can change on its own. Advanced is for players who read, and only changes here.
          {profile.recentBoss.length > 0 && ` Recent boss stars: ${profile.recentBoss.join(", ")}.`}
        </p>
      </Section>

      <OpeningPicker profile={profile} />

      <Section title="Lessons and warm-up">
        <div className="flex flex-col gap-3">
          <Toggle
            label="Unlock everything"
            hint="Every lesson open, not just the next one in each world."
            on={profile.unlockAll}
            onChange={(on) => setUnlockAll(profile.id, on)}
            testId="unlock-all"
          />
          <button
            className="btn flex items-center justify-center gap-2 bg-amber-500 px-5 text-lg text-slate-950 disabled:opacity-40"
            disabled={!onTournamentWarmup}
            onClick={() => {
              switchProfile(profile.id);
              onTournamentWarmup?.();
            }}
            data-testid="tournament-warmup"
          >
            <Timer size={24} /> Tournament warm-up for {profile.name} (3 minutes){onTournamentWarmup ? "" : ": coming soon"}
          </button>
        </div>
      </Section>

      <Section title="Belt and skills" testId="player-belt">
        <div className="flex flex-wrap items-center gap-4">
          <BeltKnot belt={profile.belt} size={64} />
          <div className="text-lg">
            <b className="capitalize">{profile.belt} belt</b>
            {profile.beltHistory.at(-1) && <span className="text-slate-400"> since {shortDate(profile.beltHistory.at(-1)!.at)}</span>}
          </div>
        </div>
        {next ? (
          <p className="mt-3 text-sm text-slate-300">
            Next, <b className="capitalize">{next.belt.id}</b>:{" "}
            {next.goals.map((g, i) => (
              <span key={g.kind} className={g.done ? "text-emerald-300" : ""}>
                {i ? "; " : ""}
                {GOAL_LABEL[g.kind]} {g.have}/{g.n}
                {g.done ? " ✓" : ""}
              </span>
            ))}
            .
          </p>
        ) : (
          <p className="mt-3 text-sm text-slate-300">Every belt earned.</p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Pieces in danger spotted" value={profile.stats.threats} />
          <Stat label="Free pieces found" value={profile.stats.free} />
          <Stat label="Checkmates found" value={profile.stats.mates} />
          <Stat label="Old mistakes beaten" value={profile.stats.comebacks} />
          <Stat label="Clean boss games" value={profile.stats.cleanBoss} />
          <Stat label="No-clue boss games" value={profile.stats.soloBoss} />
          <Stat label="Real-board setups" value={profile.stats.realBoard} />
          <Stat label="Clues used" value={profile.stats.clues} />
        </div>
        <p className="mt-3 text-sm text-slate-400">
          Belts come only from skills the app saw. Clues never cost anything; from blue belt on, some goals ask for a boss game with no clues.
        </p>
      </Section>

      <Section title="Progress" testId="player-progress">
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="XP" value={profile.xp} />
          <Stat label="Days played" value={profile.days.length} />
          <Stat label="Last played" value={profile.days.at(-1) ? shortDate(`${profile.days.at(-1)}T12:00:00`) : "Not yet"} />
          <Stat label="Lessons done" value={nodesDone} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[...PLUGINS, ...EXTRAS].map((plugin) => (
            <div key={plugin.id}>
              <h3 className="mb-2 text-lg font-black">
                {plugin.title}
                {!EXTRAS.some((x) => x.id === plugin.id) && !isOpeningShown(PLUGINS, profile, plugin.id) && <span className="ml-2 text-sm font-bold text-slate-400">(turned off)</span>}
              </h3>
              <ol className="flex flex-col gap-1">
                {plugin.nodes.map((node, i) => {
                  const n = profile.nodes[node.id];
                  return (
                    <li key={node.id} className="flex items-center gap-3 rounded-xl bg-slate-800/60 px-3 py-2">
                      <span className="w-6 text-right font-bold text-slate-400">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate">{node.title}</span>
                      <Crown size={20} className={`${CROWN_COLOR[n?.crown ?? "none"]} ${n && n.crown !== "none" ? "fill-current" : ""}`} aria-label={`crown: ${n?.crown ?? "none"}`} />
                      <span className="flex" aria-label={`${n?.bestStars ?? 0} stars`}>
                        {[1, 2, 3].map((s) => (
                          <Star key={s} size={16} className={s <= (n?.bestStars ?? 0) ? "fill-amber-400 text-amber-400" : "text-slate-600"} />
                        ))}
                      </span>
                      <span className="w-14 text-right text-sm text-slate-400">{n ? `${n.plays} play${n.plays === 1 ? "" : "s"}` : "-"}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      </Section>

      <MissedPositions profile={profile} ask={ask} />

      {canRemove && (
        <button
          className="btn flex items-center justify-center gap-2 self-start bg-rose-700 px-5"
          onClick={() =>
            ask({ text: `Remove ${profile.name} and all of their progress from this iPad? Save a backup first if you might want it back.`, yes: "Remove", danger: true, onYes: () => removeProfile(profile.id) })
          }
          data-testid="remove-profile"
        >
          <Trash2 size={20} /> Remove {profile.name}
        </button>
      )}
    </div>
  );
}

const GOAL_LABEL: Record<GoalKind, string> = {
  lessons: "lessons done",
  threats: "dangers spotted",
  free: "free pieces found",
  mates: "checkmates found",
  cleanBoss: "boss games (2+ stars) with no big mistake",
  soloBoss: "boss games (2+ stars) with no clues",
  realBoard: "real-board setups",
  comebacks: "old mistakes beaten",
  bossCrowns: "world bosses with silver",
  goldCrowns: "world bosses with gold",
  playDays: "days played",
};

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-slate-800/70 px-4 py-3">
      <div className="text-sm text-slate-400">{label}</div>
      <div className="text-2xl font-black">{value}</div>
    </div>
  );
}
