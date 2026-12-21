// "You used to miss this": a test profile with a checkmate it missed nine days
// ago. In today's session the position comes back first; finding the mate on
// the first try with no clue beats the old mistake and counts toward belts.
import { Chess } from "chess.js";
import { expect, test, type Page } from "@playwright/test";

async function tapSquare(page: Page, sq: string) {
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  await page.mouse.click(box.x + ((f + 0.5) * box.width) / 8, box.y + ((7 - r + 0.5) * box.height) / 8);
}

const game = new Chess();
for (const san of ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6"]) game.move(san);
const FEN = game.fen();

test("an old missed checkmate comes back first and is beaten", async ({ page }) => {
  const nineDaysAgo = new Date(Date.now() - 9 * 86_400_000).toISOString();
  const profile = {
    id: "k1",
    name: "Test Player A",
    crest: "rocket",
    level: "starter",
    xp: 0,
    nodes: {},
    threatStreak: 0,
    recentBoss: [],
    // Saved the old way (v3, `kidColor`) on purpose: this is what devices hold today, so the test also covers the upgrade.
    missed: [{ id: "m1", fen: FEN, kidColor: "w", kind: "missed-mate", playedSan: "a3", bestSan: "Qxf7#", nodeId: "london-system.escape-the-gate", at: nineDaysAgo }],
    cards: {},
    days: [],
    unlockAll: false,
    stats: { threats: 0, free: 0, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 0, clues: 0 },
    belt: "white",
    beltPending: null,
    beltHistory: [],
  };
  await page.goto("/?seed=7&warmupSecs=3");
  await page.evaluate((p) => localStorage.setItem("oq:profiles", JSON.stringify({ v: 3, activeId: "k1", profiles: [p] })), profile);
  await page.reload();
  await page.getByRole("button", { name: "Play today" }).click();
  await expect(page.getByTestId("warmup")).toHaveAttribute("data-finished", "1", { timeout: 15_000 });
  await page.getByRole("button", { name: "next" }).click();

  await expect(page.getByTestId("shield-check")).toBeVisible();
  await expect(page.getByTestId("comeback-banner")).toBeVisible();
  await tapSquare(page, "h5");
  await tapSquare(page, "f7");
  await expect(page.getByTestId("comeback-banner")).toHaveCount(0, { timeout: 20_000 });
  await page.screenshot({ path: `test-results/comeback-${test.info().project.name}.png` });

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("oq:profiles") ?? "{}"));
  expect(saved.profiles[0].stats.comebacks).toBe(1);
  expect(saved.profiles[0].missed[0].beatenAt).toBeTruthy();
});
