// The Advanced level, for players who read: the coach's words as text, board
// coordinates, the move list, book names, and clues only when asked for. The
// first test pins down that Starter (what young players use) shows none of it.

import { expect, test, type Page } from "@playwright/test";

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function tapSquare(page: Page, sq: string) {
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  await page.mouse.click(box.x + ((f + 0.5) * box.width) / 8, box.y + ((7 - r + 0.5) * box.height) / 8);
}

async function openGuided(page: Page) {
  await page.getByRole("button", { name: "Escape the Gate" }).click();
  const lesson = page.getByTestId("lesson");
  await expect(lesson).toHaveAttribute("data-phase", "blueprint");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(lesson).toHaveAttribute("data-phase", "guided");
  return lesson;
}

test("Starter: no text, notation or book names anywhere in a lesson", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?seed=42");
  await expect(page.getByTestId("world-book-name")).toHaveCount(0);
  await openGuided(page);
  await expect(page.getByTestId("caption")).toHaveCount(0);
  await expect(page.getByTestId("move-list")).toHaveCount(0);
  await expect(page.getByTestId("book-name")).toHaveCount(0);
  await expect(page.locator(".cg-wrap coords")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Advanced: captions, notation, book names, and clues only on a tap", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?seed=42&clueMs=1500");

  // Pick the level in settings, the way a player would.
  await page.getByTestId("open-parent").click();
  const q = (await page.getByTestId("gate-question").textContent()) ?? "";
  const [, a, b] = q.match(/(\d+)\s*×\s*(\d+)/) ?? [];
  await page.getByTestId("gate-answer").fill(String(Number(a) * Number(b)));
  await page.getByRole("button", { name: "Open" }).click();
  await page.getByTestId("level-advanced").click();
  await expect(page.getByTestId("level-advanced")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("parent-exit").click();

  // Home: each world also carries its book name.
  await expect(page.getByTestId("world-book-name").first()).toHaveText("London System");

  const lesson = await openGuided(page);
  await expect(page.getByTestId("book-name")).toHaveText("London System: 1.d4 and 2.Bf4");
  // The coach's line is on screen as text.
  await expect(page.getByTestId("caption")).toHaveText(/\w+/);
  // Files and ranks on the board.
  await expect(page.locator(".cg-wrap coords.ranks")).toHaveCount(1);
  await expect(page.locator(".cg-wrap coords.files")).toHaveText("abcdefgh");

  // No clue comes by itself: after the wait the lightbulb pulses, and a tap gives the clue.
  const board = lesson.locator("[data-clue]");
  const bulb = page.getByTestId("clue-button");
  await expect(bulb).toHaveAttribute("data-pulse", "1", { timeout: 30_000 });
  await expect(board).toHaveAttribute("data-clue", "0");
  await bulb.click();
  await expect(board).toHaveAttribute("data-clue", "1");

  // A move shows up in the move list, in notation.
  await expect(lesson).toHaveAttribute("data-busy", "0");
  await tapSquare(page, "d2");
  await tapSquare(page, "d4");
  await expect(page.getByTestId("move-list")).toContainText("1. d4");
  await page.screenshot({ path: `test-results/advanced-${test.info().project.name}.png` });

  // The level sticks across a reload.
  await page.reload();
  await expect(page.getByTestId("world-book-name").first()).toBeVisible();
  expect(errors).toEqual([]);
});
