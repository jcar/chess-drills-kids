// The browser's connection freezes on a first visit: the engine, the voice clips and the
// opening data never arrive over it. Only requests on a separate connection (sent without
// credentials) get through. The coach is slow to answer the first time, but it does answer.

import { expect, test, type Page } from "@playwright/test";

/** Files the app's code asks for never arrive the usual way, only on the separate connection. */
const freezeUsual = (page: Page, lost = 0) =>
  page.addInitScript((lost) => {
    const real = window.fetch;
    const rescued: string[] = ((window as unknown as { rescued: string[] }).rescued = []);
    window.fetch = (input, init) => {
      const url = String(input);
      if (!/\.m4a|explorer|stockfish|mateTables/.test(url)) return real(input, init);
      if (init?.credentials !== "omit" || (url.includes(".wasm") && lost-- > 0)) return new Promise(() => {});
      rescued.push(url);
      return real(`${url}?separate`, init);
    };
  }, lost);

/** `lost`: how many of the engine's requests on the separate connection never arrive either. */
async function playFrozen(page: Page, lost: number) {
  // The engine's own request, from inside its worker. (The separate ones are marked ?separate.)
  await page.context().route("**/stockfish.wasm", () => {});
  await freezeUsual(page, lost);
  await page.goto("/?seed=7");
  await page.locator('[data-world="london-system"] ol button').first().click();
  await page.getByRole("button", { name: "Skip" }).click();
  const lesson = page.getByTestId("lesson");
  await expect(lesson).toHaveAttribute("data-advice", /\w{4}/, { timeout: 45_000 });
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  for (const sq of ["d2", "d4"]) await page.mouse.click(box.x + ((sq.charCodeAt(0) - 96.5) * box.width) / 8, box.y + ((8.5 - Number(sq[1])) * box.height) / 8);
  await expect(lesson).toHaveAttribute("data-graded", "1", { timeout: 30_000 });
  // The other side answers and it is the player's move again.
  await expect(lesson).toHaveAttribute("data-advice", /\w{4}/, { timeout: 30_000 });
  const rescued = await page.evaluate(() => (window as unknown as { rescued: string[] }).rescued.join(" "));
  for (const file of [".m4a", "explorer", "stockfish.js", "stockfish.wasm"]) expect(rescued).toContain(file);
  expect(page.workers().map((w) => w.url().split(":")[0])).toContain("blob");
}

test("a lesson goes on when the connection freezes", async ({ page }) => {
  await playFrozen(page, 0);
});

test("and when the first try on the separate connection is lost too", async ({ page }) => {
  await playFrozen(page, 1);
});

test("a checkmate lesson opens too, and can be left while it waits", async ({ page }) => {
  await freezeUsual(page);
  await page.goto("/?seed=4");
  await page.getByTestId("finish-bar").click();
  await page.getByRole("button", { name: "Checkmate or Stalemate?" }).click();
  await expect(page.getByTestId("mate-lesson-loading")).toBeVisible();
  await page.getByRole("button", { name: "exit, back home" }).click();
  await page.getByRole("button", { name: "Checkmate or Stalemate?" }).click();
  await expect(page.getByTestId("mate-lesson")).toBeVisible({ timeout: 20_000 });
});
