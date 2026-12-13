// Plays London 1.1 start to finish the way a kid would: taps on the board,
// against the real engine and the seeded bot. The "kid" follows the London
// plan, answers Threat Checks, and falls back to any legal move if a plan move
// is impossible or gets undone.

import { Chess, type Square } from "chess.js";
import { expect, test, type Page } from "@playwright/test";

const PLAN = ["d4", "Bf4", "e3", "Nf3", "Bd3", "Nbd2", "c3", "O-O", "h3", "Qe2", "Rfe1", "Rad1", "a3", "Ne5"];

async function state(page: Page) {
  const el = page.getByTestId("lesson");
  return {
    phase: (await el.getAttribute("data-phase")) ?? "",
    busy: (await el.getAttribute("data-busy")) === "1",
    fen: (await el.getAttribute("data-fen")) ?? "",
    dangers: ((await el.getAttribute("data-dangers")) ?? "").split(" ").filter(Boolean),
  };
}

async function tapSquare(page: Page, sq: string) {
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  await page.mouse.click(box.x + ((f + 0.5) * box.width) / 8, box.y + ((7 - r + 0.5) * box.height) / 8);
}

test("London 1.1: blueprint, guided, recall and boss to stars", async ({ page }) => {
  test.info().annotations.push({ type: "seed", description: "42" });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?seed=42");
  await page.getByRole("button", { name: "Escape the Gate" }).click();
  await expect(page.getByTestId("lesson")).toHaveAttribute("data-phase", "blueprint");
  await page.getByRole("button", { name: "Skip" }).click();

  const tried = new Map<string, Set<string>>();
  const phasesSeen = new Set<string>();
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    const s = await state(page);
    phasesSeen.add(s.phase);
    if (s.phase === "boss-result" || s.phase === "game-over") break;
    if (s.busy) {
      await page.waitForTimeout(150);
      continue;
    }
    if (s.dangers.length) {
      await page.locator(`[data-square="${s.dangers[0]}"]`).click();
      await page.waitForTimeout(300);
      continue;
    }
    const game = new Chess(s.fen);
    if (game.turn() !== "w") {
      await page.waitForTimeout(150);
      continue;
    }
    const seen = tried.get(s.fen) ?? new Set<string>();
    tried.set(s.fen, seen);
    const legal = game.moves({ verbose: true });
    const pick = PLAN.map((san) => legal.find((m) => m.san.replace(/[+#]/, "") === san)).find((m) => m && !seen.has(m.san)) ?? legal.find((m) => !seen.has(m.san));
    expect(pick, `no move left to try at ${s.fen}`).toBeTruthy();
    seen.add(pick!.san);
    await tapSquare(page, pick!.from as Square);
    await tapSquare(page, pick!.to as Square);
    await page.waitForTimeout(250);
  }

  expect([...phasesSeen]).toEqual(expect.arrayContaining(["guided", "recall", "boss"]));
  const final = await state(page);
  expect(["boss-result", "game-over"]).toContain(final.phase);
  if (final.phase === "boss-result") {
    await expect(page.getByLabel(/stars$/)).toBeVisible();
    await page.screenshot({ path: `test-results/boss-result-${test.info().project.name}.png` });
    await expect(page.getByRole("button", { name: /Claim crown/ })).toBeEnabled({ timeout: 20_000 });
    await page.getByRole("button", { name: /Claim crown/ }).click();
    await expect(page.getByRole("button", { name: "Escape the Gate" })).toBeVisible();
  }
  expect(errors).toEqual([]);
});
