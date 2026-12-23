// Home: one row per opening, under its real name, all of them on one iPad screen
// in either orientation, with the lesson to play next marked.

import { expect, test } from "@playwright/test";

test("every opening fits on one screen, under its real name", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?seed=42");
  const worlds = page.getByTestId("world");
  await expect(worlds).toHaveCount(4);
  await expect(page.getByTestId("world-title")).toHaveText(["London System", "Caro-Kann Defense", "Italian Game", "Slav Defense"]);

  // Nothing to scroll: the last row ends inside the window.
  const view = page.viewportSize()!;
  const last = (await worlds.last().boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(view.height);
  expect(last.x + last.width).toBeLessThanOrEqual(view.width);
  // The bar for checkmate lessons and the version line fit too.
  for (const id of ["tactics-bar", "finish-bar", "home-version"]) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.y + box.height, id).toBeLessThanOrEqual(view.height);
  }

  for (const world of await worlds.all()) {
    // A new player's next lesson is the first one; the rest are locked.
    await expect(world.locator("[data-next]")).toHaveCount(1);
    await expect(world.getByTestId("world-progress")).toContainText("0/");
    // Tiles stay big enough for small fingers and sit on one line.
    const boxes = await Promise.all((await world.locator("ol button").all()).map((b) => b.boundingBox()));
    for (const b of boxes) {
      expect(b!.width).toBeGreaterThanOrEqual(60);
      expect(b!.height).toBeGreaterThanOrEqual(60);
      expect(Math.abs(b!.y - boxes[0]!.y)).toBeLessThan(2);
    }
  }
  await page.screenshot({ path: `test-results/home-${test.info().project.name}.png` });

  // The row's first tile opens its lesson.
  await page.getByRole("button", { name: "Escape the Gate" }).click();
  await expect(page.getByTestId("lesson")).toBeVisible();
  expect(errors).toEqual([]);
});
