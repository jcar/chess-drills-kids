// Plays Caro-Kann 2.1 (as Black) start to finish the way a player would: taps on the board,
// against the real engine and the seeded bot. The "player" follows the London
// plan, answers Threat Checks, and falls back to any legal move if a plan move
// is impossible or gets undone.

import { Chess, type Square } from "chess.js";
import { expect, test, type Page } from "@playwright/test";

const PLAN = ["c6", "d5", "cxd5", "Bf5", "e6", "Nf6", "Nd7", "Nc6", "Bd6", "Be7", "O-O", "h6", "a6", "Rc8"];

async function state(page: Page) {
  const el = page.getByTestId("lesson");
  return {
    phase: (await el.getAttribute("data-phase")) ?? "",
    busy: (await el.getAttribute("data-busy")) === "1",
    fen: (await el.getAttribute("data-fen")) ?? "",
    dangers: ((await el.getAttribute("data-dangers")) ?? "").split(" ").filter(Boolean),
    answers: ((await el.getAttribute("data-answers")) ?? "").split(" ").filter(Boolean),
    offer: (await el.getAttribute("data-offer")) === "1",
  };
}

async function tapSquare(page: Page, sq: string) {
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  // The board is flipped for Black: a-file on the right, rank 1 at the top.
  await page.mouse.click(box.x + ((7 - f + 0.5) * box.width) / 8, box.y + ((r + 0.5) * box.height) / 8);
}

test("Caro-Kann 2.1 as Black: guided, recall and boss to stars", async ({ page }) => {
  test.info().annotations.push({ type: "seed", description: "42" });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?seed=42");
  await page.getByRole("button", { name: "Helper Pawn" }).click();
  await expect(page.getByTestId("lesson")).toHaveAttribute("data-phase", "blueprint");
  await page.getByRole("button", { name: "Skip" }).click();

  const tried = new Map<string, Set<string>>();
  const phasesSeen = new Set<string>();
  let huntsAnswered = 0;
  let takeBacks = 0;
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
    if (s.offer) {
      // A boss mistake: take it back (the move is remembered in `tried`, so we play something else).
      takeBacks++;
      await page.getByRole("button", { name: "take it back" }).click();
      await page.waitForTimeout(300);
      continue;
    }
    const game = new Chess(s.fen);
    if (game.turn() !== "b") {
      await page.waitForTimeout(150);
      continue;
    }
    const seen = tried.get(s.fen) ?? new Set<string>();
    tried.set(s.fen, seen);
    const legal = game.moves({ verbose: true });
    const answer = s.answers.length ? legal.find((m) => m.lan === s.answers[0] && !seen.has(m.san)) : undefined;
    if (answer) huntsAnswered++;
    const pick =
      answer ?? PLAN.map((san) => legal.find((m) => m.san.replace(/[+#]/, "") === san)).find((m) => m && !seen.has(m.san)) ?? legal.find((m) => !seen.has(m.san));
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
    await page.screenshot({ path: `test-results/caro-boss-result-${test.info().project.name}.png` });
    await expect(page.getByRole("button", { name: /Claim crown/ })).toBeEnabled({ timeout: 20_000 });
    // "Now set it up on your real board!": step through the recipe.
    await page.getByRole("button", { name: "set it up on a real board" }).click();
    await expect(page.getByTestId("lesson")).toHaveAttribute("data-phase", "real-board");
    const done = page.getByRole("button", { name: "Done" });
    for (let i = 0; i < 20 && !(await done.isVisible()); i++) {
      const next = page.getByRole("button", { name: "I did it, next move" });
      await expect(next).toBeEnabled({ timeout: 20_000 });
      await next.click();
      await page.waitForTimeout(200);
    }
    await expect(done).toBeVisible({ timeout: 20_000 });
    await done.click();
    await expect(page.getByRole("button", { name: "Helper Pawn" })).toBeVisible();
  }
  test.info().annotations.push({ type: "hunts answered", description: String(huntsAnswered) }, { type: "take-backs", description: String(takeBacks) });
  expect(errors).toEqual([]);
});
