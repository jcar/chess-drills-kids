// "Play today" with a lesson that is not an opening: Tactics played to the end of the session,
// and Finish the Game opened at its next lesson and left early.

import { expect, test, type Page } from "@playwright/test";

const toChoice = async (page: Page, nodes: Record<string, unknown> = {}) => {
  const stats = { threats: 0, free: 0, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 1, clues: 0 };
  // Nothing unlocked: a new player can pick these from the first day.
  const p = { id: "k1", name: "Test Player A", crest: "rocket", level: "starter", xp: 0, nodes, threatStreak: 0, recentBoss: [], missed: [], cards: {}, days: [], unlockAll: false, hiddenOpenings: [], stats, belt: "white", beltPending: null, beltHistory: [] };
  await page.addInitScript((p) => {
    if (localStorage.getItem("oq:profiles")) return;
    localStorage.setItem("oq:profiles", JSON.stringify({ v: 5, activeId: "k1", profiles: [p] }));
    localStorage.setItem("oq:settings", JSON.stringify({ voiceMuted: true }));
  }, p);
  await page.goto("/?seed=4&warmupSecs=3");
  await page.getByRole("button", { name: "Play today" }).click();
  await expect(page.getByTestId("warmup")).toHaveAttribute("data-finished", "1", { timeout: 15_000 });
  await page.getByRole("button", { name: "next" }).click();
  await expect(page.getByTestId("session")).toHaveAttribute("data-step", "pick-world");
};

test("a session with a tactics lesson earns all three stars", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await toChoice(page);
  await page.screenshot({ path: `test-results/today-choice-${info.project.name}.png`, animations: "disabled" });
  // Every choice is on the screen without scrolling.
  const height = page.viewportSize()!.height;
  for (const b of await page.locator('[data-testid^="today-"]').all()) {
    const box = (await b.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
  await page.getByTestId("today-tactics").click();
  const lesson = page.getByTestId("tactics-lesson");
  const board = page.getByTestId("tactic-board");
  await expect(lesson).toHaveAttribute("data-lesson", "tactics.fork");
  await page.getByRole("button", { name: "My turn" }).click();
  for (let moves = 0; moves < 30; moves++) {
    await expect.poll(async () => (await lesson.getAttribute("data-finished")) === "1" || (await board.getAttribute("data-ready", { timeout: 500 }).catch(() => "")) === "1", { timeout: 20_000 }).toBe(true);
    if ((await lesson.getAttribute("data-finished")) === "1") break;
    const uci = (await board.getAttribute("data-answer"))!;
    const flip = (await page.locator(".cg-wrap.orientation-black").count()) > 0;
    const box = (await page.locator(".cg-wrap").boundingBox())!;
    for (const sq of [uci.slice(0, 2), uci.slice(2, 4)]) {
      const [f, r] = [sq.charCodeAt(0) - 97, 8 - Number(sq[1])];
      await page.mouse.click(box.x + (((flip ? 7 - f : f) + 0.5) * box.width) / 8, box.y + (((flip ? 7 - r : r) + 0.5) * box.height) / 8);
    }
    await page.waitForTimeout(150);
  }
  await expect(lesson).toHaveAttribute("data-finished", "1");
  await page.getByRole("button", { name: "next" }).click();
  await expect(page.getByTestId("session")).toHaveAttribute("data-step", "done");
  await expect(page.getByLabel("3 stars")).toBeVisible();
  await page.getByRole("button", { name: "home", exact: true }).click();
  await expect(page.getByTestId("tactics-bar")).toContainText("1/");
  expect(errors).toEqual([]);
});

test("Finish the Game opens at its next lesson; leaving early keeps two stars", async ({ page }) => {
  await toChoice(page, { "finish.mate-or-stalemate": { completed: true, bestStars: 2, crown: "none", plays: 1 } });
  await page.getByTestId("today-finish").click();
  const lesson = page.getByTestId("mate-lesson");
  await expect(lesson).toHaveAttribute("data-lesson", "finish.two-rooks");
  await lesson.getByRole("button", { name: /exit|back home/ }).click();
  await expect(page.getByTestId("session")).toHaveAttribute("data-step", "done");
  await expect(page.getByLabel("2 stars")).toBeVisible();
});
