// Parent area smoke test: pass the gate, add a player, switch to them on the
// home screen, and open the printable recipe cards. Fictional names only.

import { expect, test, type Page } from "@playwright/test";

async function passGate(page: Page) {
  await page.getByTestId("open-parent").click();
  const q = (await page.getByTestId("gate-question").textContent()) ?? "";
  const [, a, b] = q.match(/(\d+)\s*×\s*(\d+)/) ?? [];
  await page.getByTestId("gate-answer").fill(String(Number(a) * Number(b)));
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page.getByTestId("parent-area")).toBeVisible();
}

test("parent gate, add a player, switch, recipe cards", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");

  // A wrong answer keeps the door shut.
  await page.getByTestId("open-parent").click();
  await page.getByTestId("gate-answer").fill("1");
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page.getByTestId("parent-area")).toHaveCount(0);
  await page.getByRole("button", { name: "Back" }).click();

  await passGate(page);
  await page.getByTestId("new-profile-name").fill("Test Player A");
  await page.getByTestId("add-profile").click();
  await expect(page.getByTestId("parent-player-tab").filter({ hasText: "Test Player A" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("radio", { name: "Crest Turtle" }).click();
  await expect(page.getByRole("radio", { name: "Crest Turtle" })).toHaveAttribute("aria-checked", "true");

  // Home: both crests, one tap to switch.
  await page.getByTestId("parent-exit").click();
  const player = page.getByRole("button", { name: "Player Test Player A" });
  await expect(player).toHaveAttribute("aria-pressed", "false");
  const box = (await player.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(60);
  await player.click();
  await expect(player).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Player Player 1" })).toHaveAttribute("aria-pressed", "false");

  // The switch survives a reload (localStorage only).
  await page.reload();
  await expect(page.getByRole("button", { name: "Player Test Player A" })).toHaveAttribute("aria-pressed", "true");

  // Recipe cards.
  await passGate(page);
  await page.getByTestId("open-print").click();
  await expect(page.getByTestId("print-view")).toBeVisible();
  const cards = page.getByTestId("recipe-card");
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(0);
  expect(await cards.first().locator("svg.static-board image").count()).toBeGreaterThanOrEqual(16);
  expect(await cards.first().locator("svg.static-board line[data-arrow]").count()).toBeGreaterThan(2);
  // The style for readers: one page an opening, with the moves written out.
  await page.getByRole("button", { name: "Reader's sheets" }).click();
  const sheets = page.getByTestId("reader-sheet");
  await expect(sheets.first()).toBeVisible();
  await expect(sheets.first()).toContainText("1. ");
  await expect(cards).toHaveCount(0);
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g), "one page each").toHaveLength(await sheets.count());
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByTestId("parent-area")).toBeVisible();

  expect(errors).toEqual([]);
});
