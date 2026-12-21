// Belts: a pending belt shows its ceremony once, the chip opens the belt screen,
// and the next belt's goals are there as picture rings. Uses a test profile only.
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

test("earned belt: ceremony once, then the belt screen shows the next goals", async ({ page }) => {
  await page.goto("/");
  // A white-belt profile whose stats already earn yellow: loading it promotes it.
  await page.evaluate((p) => localStorage.setItem("oq:profiles", JSON.stringify({ v: 2, activeId: "k1", profiles: [p] })), profile);
  await page.reload();
  await expect(page.getByTestId("belt-ceremony")).toBeVisible();
  await page.getByRole("button", { name: "yay" }).click({ timeout: 15_000 });
  await expect(page.getByTestId("belt-ceremony")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("belt-ceremony")).toHaveCount(0);

  await page.getByTestId("belt-chip").click();
  await expect(page.getByTestId("belt-screen")).toHaveAttribute("data-belt", "yellow");
  await expect(page.getByTestId("belt-goal")).toHaveCount(4);
  await expect(page.getByTestId("belt-goal").filter({ has: page.locator('[data-done="true"]') })).toHaveCount(0);
  await page.getByRole("button", { name: "back to map" }).click();
  await expect(page.getByTestId("belt-chip")).toBeVisible();
});
