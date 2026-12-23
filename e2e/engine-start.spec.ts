// The engine's file stalls on its way down (a first visit on a weak connection). The coach is
// slow to answer the first time, but it does answer.

import { expect, test } from "@playwright/test";

test("a stalled engine download is started again", async ({ page }) => {
  let asked = 0;
  await page.context().route("**/stockfish.wasm", async (route) => {
    // The first one never arrives.
    if (++asked > 1) await route.continue();
  });
  await page.addInitScript(() => localStorage.setItem("oq:settings", JSON.stringify({ voiceMuted: true })));
  await page.goto("/?seed=7");
  await page.locator('[data-world="london-system"] ol button').first().click();
  await page.getByRole("button", { name: "Skip" }).click();
  const lesson = page.getByTestId("lesson");
  await expect(lesson).toHaveAttribute("data-advice", /\w{4}/, { timeout: 15_000 });
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  for (const sq of ["d2", "d4"]) await page.mouse.click(box.x + ((sq.charCodeAt(0) - 96.5) * box.width) / 8, box.y + ((8.5 - Number(sq[1])) * box.height) / 8);
  await expect(lesson).toHaveAttribute("data-graded", "1", { timeout: 25_000 });
  expect(asked).toBe(2);
});
