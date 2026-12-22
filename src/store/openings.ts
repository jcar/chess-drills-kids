// Which openings a player sees. Each player can put openings away in the parent area
// (Profile.hiddenOpenings); the home screen, "Play today" and the daily review then
// leave them out. Progress, crowns and review cards of a hidden opening are kept and
// come back with it. Pure: callers pass the installed openings, so nothing here names one.

import type { OpeningPlugin } from "../plugins/types.ts";
import type { MissedPosition, Profile, ReviewCard } from "./useProfileStore.ts";

type Hidden = Pick<Profile, "hiddenOpenings">;

/** The installed openings this player has not put away. Never empty: if every one is listed as hidden, all show. */
export function shownOpenings(plugins: OpeningPlugin[], profile: Hidden): OpeningPlugin[] {
  const hidden = new Set(profile.hiddenOpenings);
  const shown = plugins.filter((p) => !hidden.has(p.id));
  return shown.length ? shown : plugins;
}

export function isOpeningShown(plugins: OpeningPlugin[], profile: Hidden, openingId: string): boolean {
  return shownOpenings(plugins, profile).some((p) => p.id === openingId);
}

/** Lesson ids of the openings that are put away. */
function hiddenNodeIds(plugins: OpeningPlugin[], profile: Hidden): Set<string> {
  const shown = new Set(shownOpenings(plugins, profile).map((p) => p.id));
  return new Set(plugins.filter((p) => !shown.has(p.id)).flatMap((p) => p.nodes.map((n) => n.id)));
}

/**
 * The review cards for today's Shield Check: cards from a hidden opening wait (their
 * schedule is untouched, so they are simply due when it is shown again). A card whose
 * lesson is unknown (an older plugin version) still shows.
 */
export function shownCards(cards: Record<string, ReviewCard>, plugins: OpeningPlugin[], profile: Hidden): Record<string, ReviewCard> {
  const away = hiddenNodeIds(plugins, profile);
  if (!away.size) return cards;
  return Object.fromEntries(Object.entries(cards).filter(([, c]) => !away.has(c.nodeId)));
}

/** Missed positions from openings that are showing (the "you used to miss this" comeback picks from these). */
export function shownMissed(missed: MissedPosition[], plugins: OpeningPlugin[], profile: Hidden): MissedPosition[] {
  const away = hiddenNodeIds(plugins, profile);
  return away.size ? missed.filter((m) => !away.has(m.nodeId)) : missed;
}
