// Finish the Game: the sorting game, a ladder lesson from Watch to its stars, a piece left
// where the king can take it, and the row on the home screen.

import { expect, test, type Page } from "@playwright/test";

const profile = (level: string) => {
  const stats = { threats: 0, free: 0, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 1, clues: 0 };
  return { id: "k1", name: "Test Player A", crest: "rocket", level, xp: 0, nodes: {}, threatStreak: 0, recentBoss: [], missed: [], cards: {}, days: [], unlockAll: true, hiddenOpenings: [], stats, belt: "white", beltPending: null, beltHistory: [] };
};
const start = async (page: Page, level = "starter") => {
  await page.addInitScript((p) => {
    if (localStorage.getItem("oq:profiles")) return;
    localStorage.setItem("oq:profiles", JSON.stringify({ v: 5, activeId: "k1", profiles: [p] }));
    localStorage.setItem("oq:settings", JSON.stringify({ voiceMuted: true }));
  }, profile(level));
  await page.goto("/?seed=4");
  await page.getByTestId("finish-bar").click();
};
const tap = async (page: Page, sq: string) => {
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  await page.mouse.click(box.x + ((sq.charCodeAt(0) - 97 + 0.5) * box.width) / 8, box.y + ((8 - Number(sq[1]) + 0.5) * box.height) / 8);
};
const move = async (page: Page, uci: string) => {
  await tap(page, uci.slice(0, 2));
  await tap(page, uci.slice(2, 4));
};
/** Play the coach's advice until this ending is won. */
async function winIt(page: Page) {
  const shell = page.getByTestId("mate-lesson");
  const board = page.getByTestId("play-out");
  const index = await shell.getAttribute("data-index");
  for (let i = 0; i < 45; i++) {
    let advice = "";
    let left = false;
    await expect
      .poll(async () => {
        // Advice first: read after the index, it could be the next ending's, just put on the board.
        advice = (await board.getAttribute("data-advice", { timeout: 500 }).catch(() => "")) ?? "";
        left = (await shell.getAttribute("data-index")) !== index || (await shell.getAttribute("data-finished")) === "1";
        return left || !!advice;
      }, { timeout: 15_000, intervals: [60] })
      .toBe(true);
    if (left) return;
    await move(page, advice);
  }
  throw new Error("never mated");
}

test("the rook ladder: watch, build with arrows, then alone to three stars", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await start(page);
  const name = test.info().project.name;
  await page.screenshot({ path: `test-results/finish-home-${name}.png` });
  await page.getByRole("button", { name: "The Rook Ladder" }).click();
  const shell = page.getByTestId("mate-lesson");
  await expect(shell).toHaveAttribute("data-step", "watch");
  await page.getByRole("button", { name: "My turn" }).click();
  await expect(shell).toHaveAttribute("data-step", "build");
  await expect(page.locator(".cg-shapes line").first()).toBeAttached();
  await expect(page.getByTestId("ask-why")).toBeEnabled();
  await page.screenshot({ path: `test-results/finish-build-${name}.png` });
  await winIt(page);
  await expect(shell).toHaveAttribute("data-step", "solo");
  await winIt(page);
  await expect(shell).toHaveAttribute("data-finished", "1");
  await expect(page.getByLabel("3 stars")).toBeVisible();
  await page.screenshot({ path: `test-results/finish-stars-${name}.png` });
  await page.getByRole("button", { name: "next" }).click();
  // Saved, and still there after a reload.
  await page.reload();
  await expect(page.getByTestId("finish-bar")).toContainText("1/6");
  expect(errors).toEqual([]);
});

test("a queen left where the king can take it comes back, and costs a star", async ({ page }) => {
  await start(page, "advanced");
  await page.getByRole("button", { name: "The Queen's Box" }).click();
  await page.getByRole("button", { name: "My turn" }).click();
  const shell = page.getByTestId("mate-lesson");
  const board = page.getByTestId("play-out");
  await expect(shell).toHaveAttribute("data-step", "build");
  await winIt(page);
  await expect(shell).toHaveAttribute("data-step", "solo");
  await expect(board).not.toHaveAttribute("data-advice", "");
  // Put the queen next to the king, where nothing guards her.
  const [k, bk, q] = (await board.getAttribute("data-pos"))!.split(",").map(Number);
  const f = (s: number) => s & 7;
  const r = (s: number) => s >> 3;
  const near = (a: number, b: number) => Math.max(Math.abs(f(a) - f(b)), Math.abs(r(a) - r(b))) === 1;
  const clear = (a: number, b: number) => {
    const [df, dr] = [Math.sign(f(b) - f(a)), Math.sign(r(b) - r(a))];
    if (a === b || (f(a) !== f(b) && r(a) !== r(b) && Math.abs(f(a) - f(b)) !== Math.abs(r(a) - r(b)))) return false;
    for (let s = a + df + dr * 8; s !== b; s += df + dr * 8) if (s === k || s === bk) return false;
    return true;
  };
  const to = [...Array(64).keys()].find((s) => s !== bk && near(s, bk) && !near(s, k) && clear(q, s));
  expect(to).toBeDefined();
  const sq = (s: number) => "abcdefgh"[f(s)] + (r(s) + 1);
  await move(page, sq(q) + sq(to!));
  await expect(board).toHaveAttribute("data-slips", "1", { timeout: 10_000 });
  await expect(board).toHaveAttribute("data-pos", [k, bk, q].join(","));
  await winIt(page);
  await expect(page.getByLabel("2 stars")).toBeVisible();
  await expect(page.getByTestId("mate-stars")).toBeVisible();
});

test("checkmate, stalemate or just check: sort eight, then dodge three stalemates", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Checkmate or Stalemate?" }).click();
  const game = page.getByTestId("sort-game");
  const name = test.info().project.name;
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `test-results/finish-sort-example-${name}.png` });
  const label: Record<string, string> = { mate: "Checkmate", stalemate: "Stalemate", check: "Just check" };
  for (let i = 0; i < 8; i++) {
    await expect(game).toHaveAttribute("data-index", String(i), { timeout: 30_000 });
    await expect(game).toHaveAttribute("data-ready", "1");
    const answer = (await game.getAttribute("data-answer"))!;
    if (i === 0) {
      // A wrong answer marks the squares and lets the player try again.
      await page.getByRole("button", { name: label[answer === "mate" ? "check" : "mate"], exact: true }).click();
      await expect(page.locator(".cg-shapes circle").first()).toBeAttached();
      await page.screenshot({ path: `test-results/finish-sort-${name}.png` });
    }
    await page.getByRole("button", { name: label[answer], exact: true }).click();
  }
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByTestId("mate-lesson")).toHaveAttribute("data-index", String(i), { timeout: 10_000 });
    await winIt(page);
  }
  await expect(page.getByLabel("3 stars")).toBeVisible();
});
