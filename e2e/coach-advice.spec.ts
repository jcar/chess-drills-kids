// A lesson never argues with itself: play Build by following the arrow (and the clue where
// there is no arrow) and no move is corrected, called weaker or taken back. Then the
// trainer's tools: Back, Why?, the key, and names on every button.

import { expect, test, type Page } from "@playwright/test";

const tap = async (page: Page, sq: string, black: boolean) => {
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  await page.mouse.click(box.x + (((black ? 7 - f : f) + 0.5) * box.width) / 8, box.y + (((black ? r : 7 - r) + 0.5) * box.height) / 8);
};

async function openBuild(page: Page, title: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?seed=7");
  await page.getByRole("button", { name: title }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByTestId("lesson")).toHaveAttribute("data-phase", "guided");
  return errors;
}

for (const { title, black } of [
  { title: "Helper Pawn", black: true },
  { title: "Aim the Arrow", black: false },
]) {
  test(`${title}: following the arrow is never corrected`, async ({ page }) => {
    const errors = await openBuild(page, title);
    const lesson = page.getByTestId("lesson");
    const at = async (k: string) => (await lesson.getAttribute(`data-${k}`)) ?? "";
    const played: string[] = [];
    for (let i = 0; i < 14; i++) {
      await expect.poll(async () => (await at("busy")) === "0" || (await at("phase")) !== "guided", { timeout: 30_000 }).toBe(true);
      if ((await at("phase")) !== "guided") break;
      const danger = (await at("dangers")).split(" ").filter(Boolean)[0];
      if (danger) {
        await page.locator(`[data-square="${danger}"]`).click();
        await expect(lesson).toHaveAttribute("data-dangers", "");
      }
      // The arrow (or the hunt's answer) appears once the coach has looked; after a Threat Check the clue has it.
      await page.waitForTimeout(1200);
      const move = (await at("hint")).split(" ")[0] || (await at("answers")).split(" ")[0] || (await at("advice"));
      expect(move, `advice after ${played.join(" ")}`).toMatch(/^[a-h][1-8][a-h][1-8]/);
      const fen = await at("fen");
      await tap(page, move.slice(0, 2), black);
      await tap(page, move.slice(2, 4), black);
      await expect.poll(() => at("fen")).not.toBe(fen);
      await expect.poll(async () => (await at("verdict")) !== "" && (await at("graded")) === String(i + 1), { timeout: 30_000 }).toBe(true);
      played.push(move);
      expect(["great", "gift"], `${move} after ${played.join(" ")}`).toContain(await at("verdict"));
    }
    expect(played.length).toBeGreaterThanOrEqual(4);
    expect(errors).toEqual([]);
  });
}

test("Back, Why?, the key, and a word on every button", async ({ page }) => {
  const errors = await openBuild(page, "Helper Pawn");
  const lesson = page.getByTestId("lesson");
  for (const word of ["Exit", "Again", "Sound", "Key", "Back", "Why?", "Clue", "Watch", "Build", "Remember", "Boss", "Combo"]) await expect(lesson.getByText(word, { exact: true })).toBeVisible();

  await expect(lesson).toHaveAttribute("data-hint", "c7c6", { timeout: 20_000 });
  await expect(page.getByTestId("ask-why")).toBeEnabled({ timeout: 20_000 });
  await page.getByTestId("ask-why").click();
  await expect(page.getByTestId("go-back")).toBeDisabled();
  const start = (await lesson.getAttribute("data-fen"))!;
  await tap(page, "c7", true);
  await tap(page, "c6", true);
  await expect(page.getByTestId("go-back")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("go-back").click();
  await expect(lesson).toHaveAttribute("data-fen", start);
  await expect(page.getByTestId("go-back")).toBeDisabled();

  await page.getByTestId("open-key").click();
  const key = page.getByTestId("key-sheet");
  await expect(key.getByText("Three stars")).toBeAttached();
  await page.screenshot({ path: `test-results/key-${test.info().project.name}.png` });
  await key.getByRole("button", { name: "close" }).click();
  await expect(key).toHaveCount(0);

  await page.getByRole("button", { name: "back to map" }).click();
  await page.getByTestId("open-key").click();
  await expect(page.getByTestId("key-sheet").getByText("Crossed swords")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("key-sheet")).toHaveCount(0);
  expect(errors).toEqual([]);
});
