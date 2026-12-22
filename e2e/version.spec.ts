// The app says which version it is: on the home screen, and in Settings beside the
// updater. (The update itself needs the built app and its service worker, which the dev
// server used here does not have; SPEC §12, round 8 says how that was rehearsed.)

import { expect, test } from "@playwright/test";

test("the version shows on home and in Settings", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?seed=42");

  // Home: a small line under the openings, inside the window (nothing to scroll for).
  const footer = page.getByTestId("home-version");
  await expect(footer).toHaveText(/^Opening Quest · Version \d+ · .*\d{4}/);
  const box = (await footer.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  // No update card when nothing is happening.
  await expect(page.getByTestId("update-toast")).toHaveCount(0);

  // Settings: the same number, with the commit and date, and the updater's status.
  await page.getByTestId("open-parent").click();
  const q = (await page.getByTestId("gate-question").textContent()) ?? "";
  const [, a, b] = q.match(/(\d+)\s*×\s*(\d+)/) ?? [];
  await page.getByTestId("gate-answer").fill(String(Number(a) * Number(b)));
  await page.getByRole("button", { name: "Open" }).click();
  const section = page.getByTestId("app-version");
  await section.scrollIntoViewIfNeeded();
  const label = (await page.getByTestId("version-label").innerText()).trim();
  expect(label).toMatch(/^Version \d+$/);
  expect(await footer.count()).toBe(0);
  await expect(page.getByTestId("version-detail")).toHaveText(/\d{4} · [0-9a-f]{7,}$/);
  // The dev server has no service worker, and the screen says so instead of offering a check.
  await expect(page.getByTestId("update-status")).toHaveAttribute("data-phase", "unsupported");
  await expect(page.getByTestId("check-update")).toHaveCount(0);
  await page.screenshot({ path: `test-results/version-${test.info().project.name}.png` });
  expect(errors).toEqual([]);
});
