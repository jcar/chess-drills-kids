// Shield Check scheduling (SPEC §7.4) with ts-fsrs. Cards come from
//   (a) every completed node's `reviewDrills` (plan positions), and
//   (b) the player's Missed Positions (recorded by the coach during play).
// Up to DAILY_LIMIT cards per player per day. A sound move (coach verdict "great" or
// "gift") rates Good, anything else Again. Scheduling is in whole days: no
// minute-long learning steps, because a player plays once a day at most.
// Cards live in Profile.cards with the FSRS state stored as plain JSON (ISO dates).

import { createEmptyCard, fsrs, Rating, type Card } from "ts-fsrs";
import { after } from "../chess/position.ts";
import type { OpeningPlugin } from "../plugins/types.ts";
import { updateProfile, type MissedPosition, type Profile, type ReviewCard } from "./useProfileStore.ts";

export const DAILY_LIMIT = 5;
/** Smaller mistakes among them, so they never crowd out the plan and the big ones. */
export const DAILY_SLIPS = 2;

const scheduler = fsrs({ enable_fuzz: false, enable_short_term: false, learning_steps: [], relearning_steps: [] });

/** ts-fsrs Card → JSON-safe record (dates as ISO strings). */
export function toStored(card: Card): Record<string, unknown> {
  return {
    ...card,
    due: card.due.toISOString(),
    last_review: card.last_review ? card.last_review.toISOString() : null,
  };
}

/** Stored record → ts-fsrs Card. A missing or broken record is a brand-new card. */
export function fromStored(raw: Record<string, unknown> | undefined, now: Date): Card {
  if (!raw || typeof raw.due !== "string") return createEmptyCard(now);
  const base = createEmptyCard(now);
  return {
    ...base,
    ...(raw as Partial<Card>),
    due: new Date(raw.due),
    last_review: typeof raw.last_review === "string" ? new Date(raw.last_review) : undefined,
  } as Card;
}

export const drillCardId = (nodeId: string, i: number) => `drill:${nodeId}:${i}`;
export const missedCardId = (missedId: string) => `missed:${missedId}`;

/** Every drill position of a plugin's node as { id, fen }, skipping any that don't end with the player to move. */
export function nodeDrills(plugin: OpeningPlugin, nodeId: string): { id: string; fen: string }[] {
  const node = plugin.nodes.find((n) => n.id === nodeId);
  if (!node?.reviewDrills) return [];
  const out: { id: string; fen: string }[] = [];
  node.reviewDrills.forEach((moves, i) => {
    try {
      const fen = after(moves, node.startingFen);
      if (fen.split(" ")[1] === plugin.playerColor) out.push({ id: drillCardId(node.id, i), fen });
    } catch {
      /* an illegal drill is caught by the plugin tests; skip it here */
    }
  });
  return out;
}

/**
 * The profile's cards brought up to date: new cards for drills of completed nodes
 * and for new missed positions; cards whose missed position the parent removed
 * are dropped. Existing cards keep their schedule.
 */
export function syncCards(profile: Profile, plugins: OpeningPlugin[], now: Date): Record<string, ReviewCard> {
  const cards: Record<string, ReviewCard> = {};
  const fresh = toStored(createEmptyCard(now));
  for (const plugin of plugins) {
    for (const node of plugin.nodes) {
      if (!profile.nodes[node.id]?.completed) continue;
      for (const d of nodeDrills(plugin, node.id)) {
        cards[d.id] = profile.cards[d.id] ?? { id: d.id, source: "drill", fen: d.fen, playerColor: plugin.playerColor, nodeId: node.id, fsrs: fresh };
      }
    }
  }
  for (const m of profile.missed) {
    const id = missedCardId(m.id);
    cards[id] = profile.cards[id] ?? { id, source: "missed", fen: m.fen, playerColor: m.playerColor, nodeId: m.nodeId, ...(m.kind === "slip" ? { slip: true as const } : {}), ...(m.context ? { context: m.context } : {}), fsrs: fresh };
  }
  // Keep drill cards of nodes that are no longer listed (a plugin update): their history is the player's.
  for (const [id, c] of Object.entries(profile.cards)) if (!cards[id] && c.source === "drill") cards[id] = c;
  return cards;
}

const localDay = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Cards already reviewed on `now`'s local day. */
export function reviewedToday(cards: Record<string, ReviewCard>, now: Date): number {
  const today = localDay(now);
  return Object.values(cards).filter((c) => typeof c.fsrs.last_review === "string" && localDay(new Date(c.fsrs.last_review)) === today).length;
}

const rank = (c: ReviewCard) => (c.source !== "missed" ? 2 : c.slip ? 1 : 0);

/**
 * Today's Shield Check: cards due by the end of today, most overdue first (missed
 * positions win ties, big mistakes before small), capped so a player never sees more
 * than `limit` in a day, or more than DAILY_SLIPS small ones.
 */
export function dueToday(cards: Record<string, ReviewCard>, now: Date, limit = DAILY_LIMIT): ReviewCard[] {
  const room = limit - reviewedToday(cards, now);
  if (room <= 0) return [];
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const today = localDay(now);
  let slips = DAILY_SLIPS - reviewedToday(Object.fromEntries(Object.entries(cards).filter(([, c]) => c.slip)), now);
  return Object.values(cards)
    .filter((c) => typeof c.fsrs.last_review !== "string" || localDay(new Date(c.fsrs.last_review)) !== today)
    .map((c) => ({ c, due: fromStored(c.fsrs, now).due.getTime() }))
    .filter((x) => x.due < endOfDay)
    .sort((a, b) => a.due - b.due || rank(a.c) - rank(b.c) || a.c.id.localeCompare(b.c.id))
    .filter((x) => !x.c.slip || slips-- > 0)
    .slice(0, room)
    .map((x) => x.c);
}

/** Schedule a card after a review: Good for a sound move, Again otherwise. */
export function rateCard(card: ReviewCard, good: boolean, now: Date): ReviewCard {
  const next = scheduler.next(fromStored(card.fsrs, now), now, good ? Rating.Good : Rating.Again).card;
  return { ...card, fsrs: toStored(next) };
}

/** Bring a profile's cards up to date (call from an effect or a handler, never during render). */
export function refreshCards(profileId: string, plugins: OpeningPlugin[], now = new Date()) {
  updateProfile(profileId, (p) => ({ ...p, cards: syncCards(p, plugins, now) }));
}

/** Rate one card and save it to the profile. */
export function saveReview(profileId: string, card: ReviewCard, good: boolean, now = new Date()) {
  const rated = rateCard(card, good, now);
  updateProfile(profileId, (p) => ({ ...p, cards: { ...p.cards, [rated.id]: rated } }));
}

/** An old mistake comes back only after this many days, so beating it shows real growth. */
export const COMEBACK_MIN_DAYS = 7;

/**
 * "You used to miss this": the oldest missed position at least COMEBACK_MIN_DAYS old,
 * not yet beaten, with a real move to replay (Threat Check misses have none). Smaller
 * mistakes are reviewed, but are not worth a fanfare.
 * Returns the missed id, or null.
 */
export function comebackCandidate(missed: MissedPosition[], now: Date, minDays = COMEBACK_MIN_DAYS): MissedPosition | null {
  const cutoff = now.getTime() - minDays * 86_400_000;
  return missed.filter((m) => m.kind !== "slip" && !m.beatenAt && m.playedSan && m.at && new Date(m.at).getTime() <= cutoff).sort((a, b) => a.at.localeCompare(b.at))[0] ?? null;
}

/**
 * Today's Shield Check with at most one comeback first: the comeback's own card if
 * it is already due, else that card added in front (still within the daily cap).
 */
export function withComeback(due: ReviewCard[], cards: Record<string, ReviewCard>, missed: MissedPosition[], now: Date, limit = DAILY_LIMIT): { cards: ReviewCard[]; comeback: MissedPosition | null } {
  const m = comebackCandidate(missed, now);
  const card = m ? cards[missedCardId(m.id)] : undefined;
  if (!m || !card || reviewedToday({ [card.id]: card }, now) > 0) return { cards: due, comeback: null };
  if (reviewedToday(cards, now) >= limit) return { cards: due, comeback: null };
  const rest = due.filter((c) => c.id !== card.id);
  return { cards: [card, ...rest].slice(0, Math.max(1, limit - reviewedToday(cards, now))), comeback: m };
}
