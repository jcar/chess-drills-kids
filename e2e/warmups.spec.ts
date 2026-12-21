// Warm-up smoke tests: start "Play today" from home the way a player would and play
// a Free-Piece Hunt and a Hungry Horse round with board taps; then run a short
// session through to the lesson and the "Great practice today!" screen.

import type { Square } from "chess.js";
import { expect, test, type Page } from "@playwright/test";
import { nextJumpToward } from "../src/warmups/hungryHorse.ts";

async function tapSquare(page: Page, sq: string, orientation: string) {
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  const col = orientation === "b" ? 7 - f : f;
  const row = orientation === "b" ? r : 7 - r;
  await page.mouse.click(box.x + ((col + 0.5) * box.width) / 8, box.y + ((row + 0.5) * box.height) / 8);
}

const attr = async (page: Page, name: string) => (await page.getByTestId("warmup").getAttribute(`data-${name}`)) ?? "";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("Free-Piece Hunt: find and take two free pieces", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?seed=3");
  await page.getByRole("button", { name: "Play today" }).click();
  const warmup = page.getByTestId("warmup");
  await expect(warmup).toHaveAttribute("data-game", "free-piece");
  for (let solved = 1; solved <= 2; solved++) {
    const puzzle = await attr(page, "puzzle");
    const answer = await attr(page, "answer");
    const orientation = await attr(page, "orientation");
    await tapSquare(page, answer.slice(0, 2), orientation);
    await tapSquare(page, answer.slice(2, 4), orientation);
    await expect(warmup).toHaveAttribute("data-score", String(solved), { timeout: 15_000 });
    await expect(warmup).not.toHaveAttribute("data-puzzle", puzzle, { timeout: 15_000 });
  }
  await page.screenshot({ path: `test-results/free-piece-${test.info().project.name}.png` });
  await page.getByRole("button", { name: "back home" }).click();
  await expect(page.getByRole("button", { name: "Play today" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Hungry Horse: eat every snack on a level", async ({ page }) => {
  const errors = watchErrors(page);
  // Second session of a Starter player → Hungry Horse; start at level 3 (two snacks).
  // Saved the old way (`kids`) on purpose: this is what devices hold today, so the test also covers the upgrade.
  await page.addInitScript(() => localStorage.setItem("oq:warmups", JSON.stringify({ kids: { p1: { sessions: 1, horseLevel: 2, free: 0, mate: 0 } } })));
  await page.goto("/?seed=5");
  await page.getByRole("button", { name: "Play today" }).click();
  const warmup = page.getByTestId("warmup");
  await expect(warmup).toHaveAttribute("data-game", "hungry-horse");
  await expect(warmup).toHaveAttribute("data-level", "2");
  const best = Number(await attr(page, "best"));
  for (let jump = 0; jump < 20 && (await attr(page, "score")) === "0"; jump++) {
    const knight = (await attr(page, "knight")) as Square;
    const snacks = (await attr(page, "snacks")).split(" ").filter(Boolean) as Square[];
    if (!snacks.length) {
      await page.waitForTimeout(200);
      continue;
    }
    const to = nextJumpToward(knight, snacks)!;
    await tapSquare(page, knight, "w");
    await tapSquare(page, to, "w");
    await expect(warmup).toHaveAttribute("data-knight", to);
  }
  await expect(warmup).toHaveAttribute("data-score", "1", { timeout: 15_000 });
  // A short path moves the player up a level.
  await expect(warmup).toHaveAttribute("data-level", "3", { timeout: 15_000 });
  expect(best).toBeGreaterThan(0);
  await page.screenshot({ path: `test-results/hungry-horse-${test.info().project.name}.png` });
  expect(errors).toEqual([]);
});

test("Play today: warm-up time runs out → pick a world → lesson → great practice", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?seed=7&warmupSecs=3");
  await page.getByRole("button", { name: "Play today" }).click();
  const warmup = page.getByTestId("warmup");
  await expect(warmup).toHaveAttribute("data-finished", "1", { timeout: 15_000 });
  await page.getByRole("button", { name: "next" }).click();
  // A new player has nothing to review yet, so the session goes straight to the world pick.
  await expect(page.getByTestId("session")).toHaveAttribute("data-step", "pick-world");
  await page.screenshot({ path: `test-results/pick-world-${test.info().project.name}.png` });
  await page.getByRole("button", { name: "London Fortress" }).click();
  await expect(page.getByTestId("lesson")).toBeVisible();
  await page.getByRole("button", { name: "back to map" }).click();
  await expect(page.getByTestId("session")).toHaveAttribute("data-step", "done");
  await expect(page.getByText("Great practice today!")).toBeVisible();
  await page.screenshot({ path: `test-results/session-done-${test.info().project.name}.png` });
  await page.getByRole("button", { name: "home", exact: true }).click();
  await expect(page.getByRole("button", { name: "Play today" })).toBeVisible();
  expect(errors).toEqual([]);
});
