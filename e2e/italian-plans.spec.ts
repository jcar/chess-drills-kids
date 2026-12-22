// Plays the three Italian "what now?" lessons (3.7–3.9) start to finish the way a player
// would: taps on the board, against the real engine and the seeded bot. Each lesson starts
// from a later position with the opponent to move. The "player" follows that lesson's plan,
// answers Threat Checks, and falls back to any legal move if a plan move is impossible or
// gets undone. Landscape only: the other playthroughs cover the portrait layout.
// Uses a test profile only (every lesson unlocked).

import { Chess, type Square } from "chess.js";
import { expect, test, type Page } from "@playwright/test";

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

// `plan`: the lesson's moves in the order a player following it would try them (take-backs first).
const LESSONS = [
  { title: "Knight Tour", key: "Re1", plan: ["axb3", "dxe4", "exd5", "Re1", "Nf1", "Ng3", "Bc2", "Be3", "Bd2", "Qe2", "a4", "Nh2"] },
  { title: "Break the Pin", key: "h3", plan: ["hxg4", "Nxf3", "Qxf3", "Bxe6", "dxe4", "exd5", "h3", "Nbd2", "Re1", "Nf1", "Ng3", "Nd2", "a4", "Bb3", "Be3", "Qe2"] },
  { title: "Center Break", key: "d4", plan: ["axb3", "cxd4", "dxe4", "e5", "exd5", "d4", "Be3", "Bd2", "Bc2", "Qd3", "Nh4", "Ra4"] },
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
  await page.mouse.click(box.x + ((f + 0.5) * box.width) / 8, box.y + ((7 - r + 0.5) * box.height) / 8);
}

for (const lesson of LESSONS) {
  test(`Italian "${lesson.title}": blueprint, guided, recall and boss to stars`, async ({ page }, info) => {
    test.skip(info.project.name !== "ipad-landscape", "landscape only");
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
      if (game.turn() !== "w") {
        await page.waitForTimeout(150);
        continue;
      }
      // Per stage: Remember starts again from the position Build started from, and wants the same move.
      const where = `${s.phase} ${s.fen}`;
      const seen = tried.get(where) ?? new Set<string>();
      tried.set(where, seen);
      const legal = game.moves({ verbose: true });
      const answer = s.answers.length ? legal.find((m) => m.lan === s.answers[0] && !seen.has(m.san)) : undefined;
      const pick =
        answer ?? lesson.plan.map((san) => legal.find((m) => m.san.replace(/[+#]/, "") === san)).find((m) => m && !seen.has(m.san)) ?? legal.find((m) => !seen.has(m.san));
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
    expect(played).toEqual(expect.arrayContaining([`guided:${lesson.key}`, `recall:${lesson.key}`]));
    const final = await state(page);
    expect(["boss-result", "game-over"]).toContain(final.phase);
    if (final.phase === "boss-result") {
      await expect(page.getByLabel(/stars$/)).toBeVisible();
      await page.screenshot({ path: `test-results/italian-plan-${lesson.key}-${info.project.name}.png` });
    }
    expect(errors).toEqual([]);
  });
}
