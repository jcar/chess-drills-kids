import { describe, expect, it } from "vitest";
import london from "../../plugins/openings/london-system/index.ts";
import type { OpeningPlugin } from "../../plugins/types.ts";
import { after } from "../../chess/position.ts";
import { comebackCandidate, DAILY_LIMIT, dueToday, fromStored, missedCardId, nodeDrills, rateCard, reviewedToday, syncCards, toStored } from "../review.ts";
import { newProfile, type MissedPosition, type Profile, type ReviewCard } from "../useProfileStore.ts";

const node = london.nodes[0];
// A test plugin: London 1.1 with three drills, one of which ends on the wrong side to move.
const plugin: OpeningPlugin = { ...london, nodes: [{ ...node, reviewDrills: ["d4 d5", "d4 Nf6", "d4"] }] };
const NOW = new Date(2026, 11, 13, 17, 0, 0);
const day = (n: number, h = 9) => new Date(2026, 11, 13 + n, h, 0, 0);

const missed = (id: string, fen = after("e4 e5")): MissedPosition => ({ id, fen, playerColor: "w", kind: "missed-gift", playedSan: "a3", bestSan: "Nf3", nodeId: node.id, at: NOW.toISOString() });
const withDone = (p: Profile): Profile => ({ ...p, nodes: { [node.id]: { completed: true, bestStars: 2, crown: "silver", plays: 1 } } });

describe("review cards", () => {
  it("drills are only positions with the player to move", () => {
    const d = nodeDrills(plugin, node.id);
    expect(d.map((x) => x.id)).toEqual([`drill:${node.id}:0`, `drill:${node.id}:1`]);
    expect(d[0].fen).toBe(after("d4 d5"));
  });

  it("cards come from completed nodes' drills and from missed positions", () => {
    const fresh = newProfile("p1", "Player 1");
    expect(syncCards(fresh, [plugin], NOW)).toEqual({});
    const p = { ...withDone(fresh), missed: [missed("m1")] };
    const cards = syncCards(p, [plugin], NOW);
    expect(Object.keys(cards).sort()).toEqual([`drill:${node.id}:0`, `drill:${node.id}:1`, missedCardId("m1")].sort());
    expect(cards[missedCardId("m1")]).toMatchObject({ source: "missed", playerColor: "w", nodeId: node.id });
  });

  it("existing cards keep their schedule; removed missed positions drop their card", () => {
    const p = { ...withDone(newProfile("p1", "P")), missed: [missed("m1"), missed("m2", after("d4 d5"))] };
    const cards = syncCards(p, [plugin], NOW);
    const rated = rateCard(cards[missedCardId("m1")], true, NOW);
    const p2: Profile = { ...p, cards: { ...cards, [rated.id]: rated }, missed: [p.missed[0]] };
    const again = syncCards(p2, [plugin], day(1));
    expect(again[missedCardId("m1")]).toEqual(rated);
    expect(again[missedCardId("m2")]).toBeUndefined();
  });

  it("FSRS state round-trips through JSON", () => {
    const card = rateCard(syncCards({ ...withDone(newProfile("p1", "P")) }, [plugin], NOW)[`drill:${node.id}:0`], true, NOW);
    const json = JSON.parse(JSON.stringify(card)) as ReviewCard;
    const c = fromStored(json.fsrs, NOW);
    expect(c.due).toBeInstanceOf(Date);
    expect(c.last_review?.getTime()).toBe(NOW.getTime());
    expect(toStored(c)).toEqual(json.fsrs);
  });
});

describe("scheduling", () => {
  const many = (n: number) => {
    const p = { ...newProfile("p1", "P"), missed: Array.from({ length: n }, (_, i) => missed(`m${i}`, after(i % 2 ? "e4 e5" : "d4 d5"))) };
    return syncCards(p, [plugin], NOW);
  };

  it("Good pushes a card days away; Again brings it back tomorrow", () => {
    const card = Object.values(many(1))[0];
    const good = fromStored(rateCard(card, true, NOW).fsrs, NOW);
    const again = fromStored(rateCard(card, false, NOW).fsrs, NOW);
    expect(good.due.getTime() - NOW.getTime()).toBeGreaterThanOrEqual(2 * 86_400_000);
    expect(again.due.getTime() - NOW.getTime()).toBeLessThanOrEqual(86_400_000);
    expect(again.due.getTime()).toBeGreaterThan(NOW.getTime());
  });

  it("at most five due cards a day, counting ones already reviewed today", () => {
    let cards = many(8);
    const due = dueToday(cards, NOW);
    expect(due).toHaveLength(DAILY_LIMIT);
    // Review two now: three more are left for today.
    for (const c of due.slice(0, 2)) cards = { ...cards, [c.id]: rateCard(c, true, NOW) };
    expect(reviewedToday(cards, NOW)).toBe(2);
    const rest = dueToday(cards, NOW);
    expect(rest).toHaveLength(3);
    expect(rest.map((c) => c.id)).not.toContain(due[0].id);
    for (const c of rest) cards = { ...cards, [c.id]: rateCard(c, false, NOW) };
    expect(dueToday(cards, NOW)).toEqual([]);
    // Tomorrow: the three never shown come first (most overdue), then the Again ones.
    const tomorrow = dueToday(cards, day(1)).map((x) => x.id);
    expect(tomorrow).toHaveLength(DAILY_LIMIT);
    const shown = new Set([...due, ...rest].map((c) => c.id));
    expect(tomorrow.slice(0, 3).every((id) => !shown.has(id))).toBe(true);
    expect(tomorrow.slice(3).every((id) => rest.some((c) => c.id === id))).toBe(true);
  });

  it("big mistakes come first, and at most two small ones a day", () => {
    const small = (id: string): MissedPosition => ({ ...missed(id), kind: "slip", context: { prevPlayedCp: 30, last: { to: "e5" } } });
    const p = { ...withDone(newProfile("p1", "P")), missed: [small("a1"), small("a2"), small("a3"), missed("z1")] };
    let cards = syncCards(p, [plugin], NOW);
    expect(cards[missedCardId("a1")]).toMatchObject({ slip: true, context: { prevPlayedCp: 30, last: { to: "e5" } } });
    const due = dueToday(cards, NOW);
    expect(due.map((c) => c.id)).toEqual([missedCardId("z1"), missedCardId("a1"), missedCardId("a2"), `drill:${node.id}:0`, `drill:${node.id}:1`]);
    // Two small ones done today: the third waits until tomorrow.
    for (const c of due.slice(1, 3)) cards = { ...cards, [c.id]: rateCard(c, true, NOW) };
    expect(dueToday(cards, NOW).some((c) => c.slip)).toBe(false);
    expect(dueToday(cards, day(1)).map((c) => c.id)).toContain(missedCardId("a3"));
  });

  it("a card due later today counts as due today", () => {
    const card = Object.values(many(1))[0];
    const rated = rateCard(card, false, day(-1, 20));
    expect(dueToday({ [rated.id]: rated }, day(0, 8)).map((c) => c.id)).toEqual([rated.id]);
  });

  it("nothing is due right after a Good review", () => {
    const card = Object.values(many(1))[0];
    const rated = rateCard(card, true, NOW);
    expect(dueToday({ [rated.id]: rated }, day(1))).toEqual([]);
  });
});

describe("comebacks (you used to miss this)", () => {
  it("a smaller mistake never makes a comeback", () => {
    expect(comebackCandidate([{ ...missed("a"), kind: "slip", at: day(-20).toISOString() }], NOW)).toBeNull();
  });
  const old = (id: string, daysAgo: number, extra: Partial<MissedPosition> = {}): MissedPosition => ({ ...missed(id), at: day(-daysAgo).toISOString(), ...extra });

  it("picks the oldest unbeaten miss at least a week old, with a move to replay", async () => {
    expect(comebackCandidate([old("a", 3)], NOW)).toBeNull();
    expect(comebackCandidate([old("a", 8), old("b", 12)], NOW)?.id).toBe("b");
    expect(comebackCandidate([old("b", 12, { beatenAt: NOW.toISOString() }), old("a", 8)], NOW)?.id).toBe("a");
    expect(comebackCandidate([old("t", 20, { kind: "threat", playedSan: "" })], NOW)).toBeNull();
  });

  it("puts the comeback first in today's Shield Check, inside the daily cap", async () => {
    const { withComeback } = await import("../review.ts");
    const p = { ...withDone(newProfile("k1", "Test Player A")), missed: [old("a", 9)] };
    const cards = syncCards(p, [plugin], NOW);
    const due = dueToday(cards, NOW);
    const { cards: list, comeback } = withComeback(due, cards, p.missed, NOW);
    expect(comeback?.id).toBe("a");
    expect(list[0].id).toBe(missedCardId("a"));
    expect(list.length).toBeLessThanOrEqual(DAILY_LIMIT);
    expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
    expect(withComeback(due, cards, [old("a", 2)], NOW).comeback).toBeNull();
  });
});
