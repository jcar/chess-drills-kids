// The look-back after a boss game: play the London boss by the coach's advice except for one
// thrown-away piece, then see that moment again, find a better move, and return to the stars.

import { Chess } from "chess.js";
import { expect, test, type Page } from "@playwright/test";

const tap = async (page: Page, sq: string) => {
  const box = (await page.locator(".cg-wrap").boundingBox())!;
  await page.mouse.click(box.x + ((sq.charCodeAt(0) - 97 + 0.5) * box.width) / 8, box.y + ((8 - Number(sq[1]) + 0.5) * box.height) / 8);
};

const WORTH: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** The move that gives away the most: a piece put where it can be taken for nothing. Null if none gives a whole piece. */
function throwPiece(fen: string): string | null {
  let worst: { lan: string; lost: number } | null = null;
  for (const m of new Chess(fen).moves({ verbose: true })) {
    if (m.piece === "p" || m.piece === "k") continue;
    const g = new Chess(m.after);
    if (g.isGameOver() || g.inCheck() || g.attackers(m.to, "w").length) continue;
    if (!g.moves({ verbose: true }).some((r) => r.to === m.to)) continue;
    const lost = WORTH[m.piece] - (m.captured ? WORTH[m.captured] : 0);
    if (lost >= 3 && (!worst || lost > worst.lost)) worst = { lan: m.lan, lost };
  }
  return worst?.lan ?? null;
}

test("a thrown-away piece comes back as a moment to fix", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem("oq:profiles")) return;
    const stats = { threats: 0, free: 0, mates: 0, cleanBoss: 0, soloBoss: 0, realBoard: 0, comebacks: 0, playDays: 1, clues: 0 };
    const p = { id: "k1", name: "Test Player A", crest: "rocket", level: "advanced", xp: 0, nodes: {}, threatStreak: 0, recentBoss: [], missed: [], cards: {}, days: [], unlockAll: true, hiddenOpenings: [], stats, belt: "white", beltPending: null, beltHistory: [] };
    localStorage.setItem("oq:profiles", JSON.stringify({ version: 5, activeId: "k1", profiles: [p] }));
  });
  await page.goto("/?seed=11");
  await page.locator('[data-world="london-system"] ol button').nth(4).click();
  await page.getByRole("button", { name: "Skip" }).click();
  const lesson = page.getByTestId("lesson");
  const at = async (k: string) => (await lesson.getAttribute(`data-${k}`)) ?? "";
  await expect(lesson).toHaveAttribute("data-phase", "boss");

  let thrown = "";
  for (let i = 0; i < 40; i++) {
    await expect.poll(async () => (await at("busy")) === "0" || (await at("phase")) !== "boss", { timeout: 30_000 }).toBe(true);
    if ((await at("phase")) !== "boss") break;
    await expect.poll(() => at("advice"), { timeout: 20_000 }).not.toBe("");
    const fen = await at("fen");
    const graded = await at("graded");
    const bad = !thrown && i >= 2 ? throwPiece(fen) : null;
    const move = bad ?? (await at("advice"));
    if (bad) thrown = fen;
    await tap(page, move.slice(0, 2));
    await tap(page, move.slice(2, 4));
    await expect.poll(() => at("graded"), { timeout: 30_000 }).not.toBe(graded);
    if (bad) {
      await expect(lesson).toHaveAttribute("data-offer", "1");
      await page.getByRole("button", { name: "keep my move" }).click();
    }
  }
  expect(thrown, "a piece was thrown away").not.toBe("");
  const open = page.getByTestId("open-look-back");
  await expect(open).toBeEnabled({ timeout: 40_000 });
  const stars = await page.getByTestId("lesson").getAttribute("data-phase");
  await page.screenshot({ path: `test-results/boss-result-${test.info().project.name}.png` });
  await open.click();

  const look = page.getByTestId("look-back");
  let sawIt = false;
  for (let i = 0; i < 3; i++) {
    await expect(look).toHaveAttribute("data-stage", "try", { timeout: 20_000 });
    await expect(look).toHaveAttribute("data-kind", "mistake");
    await expect(page.getByTestId("look-back-move")).toContainText("You played");
    const fen = (await look.getAttribute("data-fen"))!;
    sawIt ||= fen === thrown;
    if (i === 0) await page.screenshot({ path: `test-results/look-back-${test.info().project.name}.png` });
    // Two taps on the lightbulb draw the better move; read it off the board's own arrow.
    const bulb = page.getByTestId("clue-button");
    await bulb.click();
    await expect(look.locator("[data-clue]")).toHaveAttribute("data-clue", "1");
    await bulb.click();
    await expect(look.locator("[data-clue]")).toHaveAttribute("data-clue", "2");
    const l = await page.locator(".cg-shapes line").first().evaluate((el) => ["x1", "y1", "x2", "y2"].map((a) => Number(el.getAttribute(a))));
    const near = (m: { from: string; to: string }) => {
      const xy = (sq: string) => [sq.charCodeAt(0) - 97 - 3.5, 8 - Number(sq[1]) - 3.5];
      const [fx, fy] = xy(m.from);
      const [tx, ty] = xy(m.to);
      return Math.hypot(fx - l[0], fy - l[1]) + Math.hypot(tx - l[2], ty - l[3]);
    };
    const best = new Chess(fen).moves({ verbose: true }).sort((a, b) => near(a) - near(b))[0];
    const index = await look.getAttribute("data-index");
    await tap(page, best.from);
    await tap(page, best.to);
    await expect.poll(async () => (await look.getAttribute("data-stage")) === "end" || (await look.getAttribute("data-index")) !== index, { timeout: 30_000 }).toBe(true);
    if ((await look.getAttribute("data-stage")) === "end") break;
  }
  expect(sawIt, "the thrown piece is one of the moments").toBe(true);
  await page.getByRole("button", { name: "next" }).click();
  await expect(lesson).toHaveAttribute("data-phase", stars!);
  await expect(page.getByTestId("open-look-back")).toBeVisible();
  expect(errors).toEqual([]);
});
