// Stuck help: wait without moving and the clue ladder climbs by itself (the piece
// glows, then the move is drawn). `?clueMs=1500` shortens both timers for the test.

import { expect, test } from "@playwright/test";

test("London 1.1: waiting brings clue 1 (the piece glows), then clue 2 (the move)", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?seed=42&clueMs=1500");
  await page.getByRole("button", { name: "Escape the Gate" }).click();
  const lesson = page.getByTestId("lesson");
  await expect(lesson).toHaveAttribute("data-phase", "blueprint");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(lesson).toHaveAttribute("data-phase", "guided");
  const board = lesson.locator("[data-clue]");
  await expect(board).toHaveAttribute("data-clue", "0");
  const button = page.getByTestId("clue-button");
  await expect(button).toBeVisible();
  // The coach speaks first; the timers only run after that.
  await expect(board).toHaveAttribute("data-clue", "1", { timeout: 30_000 });
  await expect(button).toBeEnabled();
  await expect(board).toHaveAttribute("data-clue", "2", { timeout: 30_000 });
  await expect(button).toBeDisabled();
  await page.screenshot({ path: `test-results/clue-${test.info().project.name}.png` });
  expect(errors).toEqual([]);
});

test("Free-Piece Hunt: two taps on the lightbulb draw the answer", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?seed=3");
  await page.getByRole("button", { name: "Play today" }).click();
  const warmup = page.getByTestId("warmup");
  await expect(warmup).toHaveAttribute("data-game", "free-piece");
  const board = warmup.locator("[data-clue]");
  await expect(board).toHaveAttribute("data-clue", "0");
  const button = page.getByTestId("clue-button");
  await button.click();
  await expect(board).toHaveAttribute("data-clue", "1");
  await button.click();
  await expect(board).toHaveAttribute("data-clue", "2");
  await expect(button).toBeDisabled();
  expect(errors).toEqual([]);
});
