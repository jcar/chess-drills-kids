// Which openings one player sees (parent area). Putting an opening away takes it off
// that player's home screen, "Play today" and daily review; nothing is deleted.

import { ArtImage } from "../ArtImage.tsx";
import { ACCENT_BG, FALLBACK_ICONS, SIDE_LABEL } from "../map/openingMeta.ts";
import { PLUGINS } from "../../plugins/registry.ts";
import { shownOpenings } from "../../store/openings.ts";
import { setOpeningHidden, type Profile } from "../../store/useProfileStore.ts";
import { Section } from "./ui.tsx";

const ALL_IDS = PLUGINS.map((p) => p.id);

export function OpeningPicker({ profile }: { profile: Profile }) {
  const shown = new Set(shownOpenings(PLUGINS, profile).map((p) => p.id));
  return (
    <Section title="Openings" testId="player-openings" aside={<span className="text-sm font-bold text-slate-400">{shown.size} of {PLUGINS.length} showing</span>}>
      <div className="grid gap-3 md:grid-cols-2">
        {PLUGINS.map((plugin) => {
          const on = shown.has(plugin.id);
          const last = on && shown.size === 1;
          const Icon = FALLBACK_ICONS[plugin.fallbackIcon];
          const done = plugin.nodes.filter((n) => profile.nodes[n.id]?.completed).length;
          return (
            <button
              key={plugin.id}
              role="switch"
              aria-checked={on}
              aria-label={`Show ${plugin.title}`}
              disabled={last}
              onClick={() => setOpeningHidden(profile.id, plugin.id, on, ALL_IDS)}
              className={`flex min-h-[76px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ${on ? "bg-slate-800/70" : "bg-slate-800/30"} disabled:cursor-default`}
              data-testid="opening-toggle"
              data-opening={plugin.id}
            >
              <span className={on ? "" : "opacity-40 grayscale"}>
                <ArtImage
                  name={plugin.assets.badge.id}
                  size={56}
                  className="shrink-0"
                  fallback={
                    <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${ACCENT_BG[plugin.accentTheme]}`}>
                      <Icon size={32} />
                    </span>
                  }
                />
              </span>
              <span className={`min-w-0 flex-1 ${on ? "" : "text-slate-400"}`}>
                <span className="block truncate text-lg font-bold">{plugin.title}</span>
                <span className="flex flex-wrap items-center gap-x-2 text-sm text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`h-3 w-3 rounded-full ${plugin.playerColor === "w" ? "bg-white" : "bg-slate-950 ring-2 ring-white/60"}`} />
                    {SIDE_LABEL[plugin.repertoireSlot]}
                  </span>
                  <span>
                    {done}/{plugin.nodes.length} lessons done
                  </span>
                  {last && <span>Last one showing</span>}
                </span>
              </span>
              <span className={`relative h-8 w-14 shrink-0 rounded-full transition ${on ? (last ? "bg-emerald-800" : "bg-emerald-500") : "bg-slate-600"}`}>
                <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${on ? "left-7" : "left-1"}`} />
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-slate-400">
        Turn off an opening {profile.name} isn't studying now. It leaves the home screen, "Play today" and the daily review for this player only. Lessons, stars, crowns and review
        cards are kept, and come back when you turn it on again.
      </p>
    </Section>
  );
}
