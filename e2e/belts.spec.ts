// Belts: a pending belt shows its ceremony once, the chip opens the belt screen, and
// that screen explains itself: every belt on a path, and for the one picked what it
// asks, in words, with where it happens and how far along. Uses a test profile only.
import { expect, test } from "@playwright/test";

const profile = {
  id: "k1",
  name: "Test Player A",
  crest: "rocket",
  level: "starter",
  xp: 0,
  nodes: { "london-system.escape-the-gate": { completed: true, bestStars: 2, crown: "silver", plays: 1 } },
  threatStreak: 0,
  recentBoss: [],
  missed: [],
  cards: {},
  days: ["2026-12-13"],
  unlockAll: false,
  stats: { threats: 3, free: 2, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 1, clues: 0 },
  belt: "white",
  beltPending: null,
  beltHistory: [],
};

test("earned belt: ceremony once, then the belt screen explains every belt and goal", async ({ page }, info) => {
  await page.goto("/");
  // A white-belt profile whose stats already earn yellow: loading it promotes it.
  await page.evaluate((p) => localStorage.setItem("oq:profiles", JSON.stringify({ v: 2, activeId: "k1", profiles: [p] })), profile);
  await page.reload();
  await expect(page.getByTestId("belt-ceremony")).toBeVisible();
  await page.getByRole("button", { name: "yay" }).click({ timeout: 15_000 });
  await expect(page.getByTestId("belt-ceremony")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("belt-ceremony")).toHaveCount(0);

  // The chip on the home screen names the belt.
  await expect(page.getByTestId("belt-chip")).toContainText("Yellow belt");
  await page.getByTestId("belt-chip").click();
  const screen = page.getByTestId("belt-screen");
  await expect(screen).toHaveAttribute("data-belt", "yellow");
  await expect(screen.getByRole("heading", { name: "Belts" })).toBeVisible();

  // The whole path, white to black, with where this player stands.
  const steps = page.getByTestId("belt-step");
  await expect(steps).toHaveCount(8);
  expect(await steps.evaluateAll((els) => els.map((e) => `${e.getAttribute("data-belt")}:${e.getAttribute("data-state")}`))).toEqual([
    "white:earned",
    "yellow:current",
    "orange:next",
    "green:later",
    "blue:later",
    "purple:later",
    "brown:later",
    "black:later",
  ]);
  for (const box of await steps.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(60);

  // It opens on the next belt: each goal in words, with how far along it is.
  const detail = page.getByTestId("belt-detail");
  await expect(detail).toHaveAttribute("data-shown", "orange");
  await expect(detail.getByRole("heading", { name: "To earn the Orange belt" })).toBeVisible();
  await expect(page.getByTestId("belt-status")).toHaveText("0 of 4 goals done");
  const goals = page.getByTestId("belt-goal");
  await expect(goals).toHaveCount(4);
  await expect(page.locator('[data-testid="belt-goal"][data-done="true"]')).toHaveCount(0);
  await expect(goals.nth(0)).toContainText("Finish 3 lessons");
  await expect(goals.nth(0)).toContainText("1 of 3");
  await expect(goals.nth(0)).toContainText("Pick any lesson on the home screen");
  await expect(goals.nth(1)).toContainText("Find 3 checkmates");
  await expect(goals.nth(2)).toContainText("Set up your opening on a real board");
  await expect(goals.nth(3)).toContainText("Play on 3 different days");
  await expect(goals.nth(3)).toContainText("1 of 3");
  // Nothing runs off the side, and a goal is a big enough thing to tap.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await goals.nth(0).boundingBox())!.height).toBeGreaterThanOrEqual(60);

  // The belt worn now: what it took, all done.
  await page.locator('[data-testid="belt-step"][data-belt="yellow"]').click();
  await expect(detail).toHaveAttribute("data-state", "current");
  await expect(page.getByTestId("belt-status")).toContainText("Wearing it now");
  await expect(goals).toHaveCount(3);
  await expect(page.locator('[data-testid="belt-goal"][data-done="true"]')).toHaveCount(3);
  await expect(goals.nth(1)).toContainText("Spot 3 pieces in danger");

  // A later belt can be looked at too, with what already counts toward it.
  await page.locator('[data-testid="belt-step"][data-belt="black"]').click();
  await expect(page.getByTestId("belt-status")).toHaveText("Comes after the Brown belt");
  await expect(goals.nth(3)).toContainText("Play on 30 different days");
  await expect(goals.nth(3)).toContainText("1 of 30");

  // White asks for nothing.
  await page.locator('[data-testid="belt-step"][data-belt="white"]').click();
  await expect(goals).toHaveCount(0);
  await expect(detail).toContainText("everybody starts with a white belt");

  await page.screenshot({ path: `test-results/belts-${info.project.name}.png` });
  await page.getByRole("button", { name: "back to map" }).click();
  await expect(page.getByTestId("belt-chip")).toBeVisible();
});
