// Tactics: the example, six forks solved to three stars, a wrong move that comes back, and
// only the player's own openings.

import { expect, test, type Page } from "@playwright/test";

const start = async (page: Page, hiddenOpenings: string[] = []) => {
  const stats = { threats: 0, free: 0, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 1, clues: 0 };
  const p = { id: "k1", name: "Test Player A", crest: "rocket", level: "starter", xp: 0, nodes: {}, threatStreak: 0, recentBoss: [], missed: [], cards: {}, days: [], unlockAll: true, hiddenOpenings, stats, belt: "white", beltPending: null, beltHistory: [] };
  await page.addInitScript((p) => {
    if (localStorage.getItem("oq:profiles")) return;
    localStorage.setItem("oq:profiles", JSON.stringify({ v: 5, activeId: "k1", profiles: [p] }));
    localStorage.setItem("oq:settings", JSON.stringify({ voiceMuted: true }));
  }, p);
  await page.goto("/?seed=4");
  await page.getByTestId("tactics-bar").click();
};
const board = (page: Page) => page.getByTestId("tactic-board");
const tap = async (page: Page, sq: string) => {
  const flip = (await page.locator(".cg-wrap.orientation-black").count()) > 0;
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  const [f, r] = [sq.charCodeAt(0) - 97, 8 - Number(sq[1])];
  await page.mouse.click(box.x + (((flip ? 7 - f : f) + 0.5) * box.width) / 8, box.y + (((flip ? 7 - r : r) + 0.5) * box.height) / 8);
};
const ready = (page: Page, stage: string, index: number) =>
  Promise.all([expect(page.getByTestId("tactics-lesson")).toHaveAttribute("data-index", String(index), { timeout: 15_000 }), expect(board(page)).toHaveAttribute("data-stage", stage, { timeout: 15_000 }), expect(board(page)).toHaveAttribute("data-ready", "1", { timeout: 15_000 })]);
const answer = async (page: Page) => {
  const uci = (await board(page).getAttribute("data-answer"))!;
  await tap(page, uci.slice(0, 2));
  await tap(page, uci.slice(2, 4));
};

test("forks: watch one, then solve six for three stars", async ({ page }, info) => {
  await start(page);
  await page.screenshot({ path: `test-results/tactics-cards-${info.project.name}.png` });
  await page.getByRole("button", { name: "Forks" }).click();
  const lesson = page.getByTestId("tactics-lesson");
  await expect(lesson).toHaveAttribute("data-step", "watch");
  // The coach plays the example, draws it, and hands over.
  await expect(page.locator(".cg-shapes line")).toHaveCount(2, { timeout: 10_000 });
  await page.screenshot({ path: `test-results/tactics-watch-${info.project.name}.png` });
  await expect(lesson).toHaveAttribute("data-step", "solve", { timeout: 20_000 });
  for (let i = 0; i < 6; i++) {
    await ready(page, "trick", i);
    await answer(page);
    // The trick is drawn before the opponent answers.
    await expect(page.locator(".cg-shapes line").first()).toBeAttached();
    if (i === 1) await page.screenshot({ path: `test-results/tactics-fork-${info.project.name}.png` });
    await ready(page, "take", i);
    await answer(page);
  }
  await expect(lesson).toHaveAttribute("data-finished", "1", { timeout: 10_000 });
  await expect(page.getByLabel("3 stars")).toBeVisible();
  await expect(lesson).toHaveAttribute("data-score", "6");
  await page.screenshot({ path: `test-results/tactics-stars-${info.project.name}.png` });
  await page.getByRole("button", { name: "next" }).click();
  await page.getByRole("button", { name: "back home" }).click();
  await expect(page.getByTestId("tactics-bar")).toContainText("1/4");
});

test("a wrong move comes back and is not a first try; pins from one opening only", async ({ page }) => {
  await start(page, ["london-system", "italian-game", "slav-defense"]);
  await page.getByRole("button", { name: "Pins" }).click();
  await page.getByRole("button", { name: "My turn" }).click();
  await ready(page, "trick", 0);
  // The Caro-Kann is played as Black.
  await expect(page.locator(".cg-wrap.orientation-black")).toBeVisible();
  // A pawn push that is not the trick.
  await tap(page, "a7");
  await tap(page, "a6");
  await expect(board(page)).toHaveAttribute("data-ready", "0");
  await ready(page, "trick", 0);
  await answer(page);
  await ready(page, "take", 0);
  await answer(page);
  await ready(page, "trick", 1);
  await expect(page.getByTestId("tactics-lesson")).toHaveAttribute("data-score", "0");
});
