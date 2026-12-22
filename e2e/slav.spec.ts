// Plays the Slav Defense lessons (as Black) start to finish the way a player would: taps on
// the board, against the real engine and the seeded bot. The "player" follows the coach's
// hint arrow (the same rule the app draws it from), answers Threat Checks, and falls back
// to any legal move where there is no arrow or a move gets undone. Lesson 1 runs in both
// orientations; the others in landscape only. Uses a test profile only (every lesson unlocked).

import { Chess, type Square } from "chess.js";
import { expect, test, type Page } from "@playwright/test";
import { hintSan, slavHints } from "../src/plugins/openings/slav-defense/predicates.ts";

const profile = {
  id: "k1",
  name: "Test Player A",
  crest: "rocket",
  level: "starter",
  xp: 0,
  nodes: {},
  threatStreak: 0,
  recentBoss: [],
  missed: [],
  cards: {},
  days: ["2026-12-13"],
  unlockAll: true,
  stats: { threats: 0, free: 0, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 1, clues: 0 },
  belt: "white",
  beltPending: null,
  beltHistory: [],
};

/** `keys`: the lesson's own move, one of which must come up in both coached stages. */
const LESSONS = [
  { title: "Hold the Middle", keys: ["Bf5"], both: true },
  { title: "Guard the Side Pawn", keys: ["Qc8", "Bg6"], both: false },
  { title: "The Bishop Waits", keys: ["e6"], both: false },
  { title: "Swap in the Middle", keys: ["cxd5"], both: false },
  { title: "They Push Past", keys: ["e5", "b6"], both: false },
  { title: "The Bishop Comes Early", keys: ["e6"], both: false },
  // The two "what now?" lessons start from a built setup, with White to move.
  { title: "Knight to the Middle", keys: ["Ne4"], both: false },
  { title: "The Helper Strikes", keys: ["c5"], both: false },
];

async function state(page: Page) {
  const el = page.getByTestId("lesson");
  return {
    phase: (await el.getAttribute("data-phase")) ?? "",
    busy: (await el.getAttribute("data-busy")) === "1",
    fen: (await el.getAttribute("data-fen")) ?? "",
    dangers: ((await el.getAttribute("data-dangers")) ?? "").split(" ").filter(Boolean),
    answers: ((await el.getAttribute("data-answers")) ?? "").split(" ").filter(Boolean),
    offer: (await el.getAttribute("data-offer")) === "1",
  };
}

async function tapSquare(page: Page, sq: string) {
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  // The board is flipped for Black: a-file on the right, rank 1 at the top.
  await page.mouse.click(box.x + ((7 - f + 0.5) * box.width) / 8, box.y + ((r + 0.5) * box.height) / 8);
}

for (const lesson of LESSONS) {
  test(`Slav "${lesson.title}" as Black: blueprint, guided, recall and boss to stars`, async ({ page }, info) => {
    test.skip(!lesson.both && info.project.name !== "ipad-landscape", "landscape only");
    info.annotations.push({ type: "seed", description: "42" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/?seed=42");
    await page.evaluate((p) => localStorage.setItem("oq:profiles", JSON.stringify({ v: 4, activeId: "k1", profiles: [p] })), profile);
    await page.reload();
    await page.getByRole("button", { name: lesson.title }).click();
    await expect(page.getByTestId("lesson")).toHaveAttribute("data-phase", "blueprint");
    await page.getByRole("button", { name: "Skip" }).click();

    const tried = new Map<string, Set<string>>();
    const phasesSeen = new Set<string>();
    const played: string[] = [];
    let takeBacks = 0;
    const deadline = Date.now() + 5 * 60_000;
    while (Date.now() < deadline) {
      const s = await state(page);
      phasesSeen.add(s.phase);
      if (s.phase === "boss-result" || s.phase === "game-over") break;
      if (s.busy) {
        await page.waitForTimeout(150);
        continue;
      }
      if (s.dangers.length) {
        await page.locator(`[data-square="${s.dangers[0]}"]`).click();
        await page.waitForTimeout(300);
        continue;
      }
      if (s.offer) {
        // A boss mistake: take it back (the move is remembered in `tried`, so we play something else).
        takeBacks++;
        await page.getByRole("button", { name: "take it back" }).click();
        await page.waitForTimeout(300);
        continue;
      }
      const game = new Chess(s.fen);
      if (game.turn() !== "b") {
        await page.waitForTimeout(150);
        continue;
      }
      // Per stage: Remember starts again from the position Build started from, and wants the same move.
      const where = `${s.phase} ${s.fen}`;
      const seen = tried.get(where) ?? new Set<string>();
      tried.set(where, seen);
      const legal = game.moves({ verbose: true });
      const answer = s.answers.length ? legal.find((m) => m.lan === s.answers[0] && !seen.has(m.san)) : undefined;
      const arrow = hintSan(game, slavHints(new Chess(s.fen)));
      const pick = answer ?? legal.find((m) => m.san === arrow && !seen.has(m.san)) ?? legal.find((m) => !seen.has(m.san));
      expect(pick, `no move left to try at ${s.fen}`).toBeTruthy();
      seen.add(pick!.san);
      played.push(`${s.phase}:${pick!.san}`);
      await tapSquare(page, pick!.from as Square);
      await tapSquare(page, pick!.to as Square);
      await page.waitForTimeout(250);
    }

    info.annotations.push({ type: "moves", description: played.join(" ") }, { type: "take-backs", description: String(takeBacks) });
    expect([...phasesSeen]).toEqual(expect.arrayContaining(["guided", "recall", "boss"]));
    // The lesson's own move came up in the stages with a coach, not only in the boss game.
    for (const stage of ["guided", "recall"]) expect(lesson.keys.some((k) => played.includes(`${stage}:${k}`)), `${stage}: ${played.join(" ")}`).toBe(true);
    const final = await state(page);
    expect(["boss-result", "game-over"]).toContain(final.phase);
    if (final.phase === "boss-result") {
      await expect(page.getByLabel(/stars$/)).toBeVisible();
      await page.screenshot({ path: `test-results/slav-${lesson.keys[0]}-${info.project.name}.png` });
    }
    expect(errors).toEqual([]);
  });
}
