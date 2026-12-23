// The browser's connection freezes on a first visit: the engine, the voice clips and the
// opening data never arrive over it. Only requests on a separate connection (sent without
// credentials) get through. The coach is slow to answer the first time, but it does answer.

import { expect, test } from "@playwright/test";

test("a lesson goes on when the connection freezes", async ({ page }) => {
  let engineAsked = 0;
  // The engine's own request, from inside its worker: it never arrives.
  await page.context().route("**/stockfish.wasm", async (route) => {
    if (++engineAsked > 1) await route.continue();
  });
  await page.addInitScript(() => {
    const real = window.fetch;
    const rescued: string[] = ((window as unknown as { rescued: string[] }).rescued = []);
    window.fetch = (input, init) => {
      const url = String(input);
      if (!/\.m4a|explorer|stockfish/.test(url)) return real(input, init);
      if (init?.credentials !== "omit") return new Promise(() => {});
      rescued.push(url);
      return real(input, init);
    };
  });
  await page.goto("/?seed=7");
  await page.locator('[data-world="london-system"] ol button').first().click();
  await page.getByRole("button", { name: "Skip" }).click();
  const lesson = page.getByTestId("lesson");
  await expect(lesson).toHaveAttribute("data-advice", /\w{4}/, { timeout: 30_000 });
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  for (const sq of ["d2", "d4"]) await page.mouse.click(box.x + ((sq.charCodeAt(0) - 96.5) * box.width) / 8, box.y + ((8.5 - Number(sq[1])) * box.height) / 8);
  await expect(lesson).toHaveAttribute("data-graded", "1", { timeout: 30_000 });
  // The other side answers and it is the player's move again.
  await expect(lesson).toHaveAttribute("data-advice", /\w{4}/, { timeout: 30_000 });
  const rescued = await page.evaluate(() => (window as unknown as { rescued: string[] }).rescued.join(" "));
  for (const file of [".m4a", "explorer", "stockfish.js", "stockfish.wasm"]) expect(rescued).toContain(file);
  expect(page.workers().map((w) => w.url().split(":")[0])).toContain("blob");
});
