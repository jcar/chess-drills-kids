// The opening picker: in the parent area a player's opening is turned off; it leaves
// that player's home screen, "Play today" choice and daily review (and nobody else's);
// turned on again, its saved progress is all still there. Fictional names only.

import { expect, test, type Page } from "@playwright/test";

const OPENING = "caro-kann";
const TITLE = "Caro-Kann Defense";
const LESSON = "caro-kann.helper-pawn";
const PROGRESS = { completed: true, bestStars: 3, crown: "gold", plays: 3 };

// Saved the old way (v4, no `hiddenOpenings`) on purpose: this is what devices hold today, so the test also covers the upgrade.
function player(id: string, name: string, nodes: Record<string, unknown>) {
  return {
    id,
    name,
    crest: id === "k1" ? "rocket" : "turtle",
    level: "starter",
    xp: 60,
    nodes,
    threatStreak: 0,
    recentBoss: [],
    missed: [],
    cards: {},
    days: [],
    unlockAll: false,
    stats: { threats: 0, free: 0, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 0, clues: 0 },
    belt: "white",
    beltPending: null,
    beltHistory: [],
  };
}

async function passGate(page: Page) {
  await page.getByTestId("open-parent").click();
  const q = (await page.getByTestId("gate-question").textContent()) ?? "";
  const [, a, b] = q.match(/(\d+)\s*×\s*(\d+)/) ?? [];
  await page.getByTestId("gate-answer").fill(String(Number(a) * Number(b)));
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page.getByTestId("parent-area")).toBeVisible();
}

async function finishWarmup(page: Page) {
  await page.getByRole("button", { name: "Play today" }).click();
  await expect(page.getByTestId("warmup")).toHaveAttribute("data-finished", "1", { timeout: 15_000 });
  await page.getByRole("button", { name: "next" }).click();
}

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("oq:profiles") ?? "{}"));

test("turn an opening off for one player and on again without losing progress", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?seed=7&warmupSecs=3");
  await page.evaluate((profiles) => localStorage.setItem("oq:profiles", JSON.stringify({ v: 4, activeId: "k1", profiles })), [
    player("k1", "Test Player A", { [LESSON]: PROGRESS }),
    player("k2", "Test Player B", {}),
  ]);
  await page.reload();

  const worlds = page.getByTestId("world");
  const all = await worlds.count();
  expect(all).toBeGreaterThanOrEqual(2);
  const world = page.locator(`[data-testid="world"][data-world="${OPENING}"]`);
  await expect(world.getByTestId("world-progress")).toContainText("1/");

  // Parent area: one switch per opening, all on, each big enough to tap.
  await passGate(page);
  await expect(page.getByTestId("parent-player-tab").filter({ hasText: "Test Player A" })).toHaveAttribute("aria-selected", "true");
  const toggles = page.getByTestId("opening-toggle");
  await expect(toggles).toHaveCount(all);
  for (const t of await toggles.all()) {
    await expect(t).toHaveAttribute("aria-checked", "true");
    expect((await t.boundingBox())!.height).toBeGreaterThanOrEqual(60);
  }
  const toggle = page.locator(`[data-testid="opening-toggle"][data-opening="${OPENING}"]`);
  await expect(toggle).toContainText(TITLE);
  await expect(toggle).toContainText("Black vs e4");
  await expect(toggle).toContainText("1/");
  await toggle.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/picker-all-on-${test.info().project.name}.png`, animations: "disabled" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("player-openings")).toContainText(`${all - 1} of ${all} showing`);
  await page.screenshot({ path: `test-results/picker-one-off-${test.info().project.name}.png`, animations: "disabled" });

  // Saved as a list of hidden ids; the progress is untouched.
  let state = await saved(page);
  expect(state.v).toBe(5);
  expect(state.profiles[0].hiddenOpenings).toEqual([OPENING]);
  expect(state.profiles[0].nodes[LESSON]).toEqual(PROGRESS);
  expect(state.profiles[1].hiddenOpenings).toEqual([]);

  // The other player's switches are all still on.
  await page.getByTestId("parent-player-tab").filter({ hasText: "Test Player B" }).click();
  for (const t of await toggles.all()) await expect(t).toHaveAttribute("aria-checked", "true");

  // Home: gone for this player, and what is left still fits the screen.
  await page.getByTestId("parent-exit").click();
  await expect(worlds).toHaveCount(all - 1);
  await expect(world).toHaveCount(0);
  await expect(page.getByTestId("world-title").filter({ hasText: TITLE })).toHaveCount(0);
  if (all - 1 <= 4) {
    const last = (await worlds.last().boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  }
  await page.screenshot({ path: `test-results/picker-home-hidden-${test.info().project.name}.png` });

  // The other player still sees it.
  await page.getByRole("button", { name: "Player Test Player B" }).click();
  await expect(worlds).toHaveCount(all);
  await page.getByRole("button", { name: "Player Test Player A" }).click();
  await expect(worlds).toHaveCount(all - 1);

  // "Play today": its review cards wait (no Shield Check), and it is not offered as today's opening.
  await finishWarmup(page);
  const session = page.getByTestId("session");
  await expect(session).toHaveAttribute("data-step", "pick-world");
  await expect(session.getByRole("button", { name: TITLE })).toHaveCount(0);
  await expect(session.locator("button[aria-label]").filter({ hasNot: page.locator("svg.lucide-x") })).toHaveCount(all - 1);
  await page.screenshot({ path: `test-results/picker-play-today-${test.info().project.name}.png` });
  await page.getByRole("button", { name: "back home" }).click();

  // The last opening showing can't be turned off.
  await passGate(page);
  for (const t of await toggles.all()) {
    if ((await t.getAttribute("data-opening")) !== OPENING && (await t.getAttribute("aria-checked")) === "true" && (await t.isEnabled())) await t.click();
  }
  await expect(page.locator('[data-testid="opening-toggle"][aria-checked="true"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="opening-toggle"][aria-checked="true"]')).toBeDisabled();
  await expect(page.getByTestId("player-openings")).toContainText("Last one showing");
  await page.getByTestId("player-openings").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/picker-last-one-${test.info().project.name}.png`, animations: "disabled" });

  // Everything back on.
  for (const t of await toggles.all()) if ((await t.getAttribute("aria-checked")) === "false") await t.click();
  for (const t of await toggles.all()) await expect(t).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("parent-exit").click();

  // Home again: the opening is back with its lesson still done.
  await expect(worlds).toHaveCount(all);
  await expect(world.getByTestId("world-progress")).toContainText("1/");
  await expect(world.locator("svg.lucide-crown").first()).toBeVisible();
  state = await saved(page);
  expect(state.profiles[0].hiddenOpenings).toEqual([]);
  expect(state.profiles[0].nodes[LESSON]).toEqual(PROGRESS);
  expect(state.profiles[0].xp).toBeGreaterThanOrEqual(60);

  // And its review cards are due again: today's session now starts with the Shield Check.
  await finishWarmup(page);
  await expect(page.getByTestId("shield-check")).toBeVisible();

  expect(errors).toEqual([]);
});
