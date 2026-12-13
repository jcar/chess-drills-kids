// London System predicates: pure chess.js geometry, no engine, no mutation of
// the positions passed in. Tested by the plugin contract tests.

import type { Chess, Square } from "chess.js";
import type { DrawableShape, HabitTrapMatch, MilestoneCheckResult, VoiceLine } from "../../types.ts";
import { replay } from "../../../chess/position.ts";
import { piecesInDanger } from "../../../engine/threats.ts";

export const LINES = {
  e3TrapsBishop: { voiceId: "london-system.habit.e3-traps-bishop", voiceText: "Oops! That pawn traps your bishop inside. Bishop out first!" },
} satisfies Record<string, VoiceLine>;

const has = (chess: Chess, sq: Square, color: "w" | "b", type: string) => {
  const p = chess.get(sq);
  return !!p && p.color === color && p.type === type;
};

/** The bishop next to the queen hasn't left home yet. */
export const bishopHome = (chess: Chess) => has(chess, "c1", "w", "b");

/** Moves that build the London. Captures, check escapes and saving an attacked piece also count. */
const PLAN = new Set(["d4", "Bf4", "e3", "Nf3", "c3", "Nbd2", "Nd2", "Bd3", "Be2", "h3", "O-O", "Bg3", "Bh2"]);

export function isLondonMove(before: Chess, _after: Chess, moveSan: string): boolean {
  const san = moveSan.replace(/[+#]$/, "");
  if (PLAN.has(san) || san.includes("x") || before.inCheck()) return true;
  const from = before.moves({ verbose: true }).find((m) => m.san === moveSan)?.from;
  return !!from && piecesInDanger(before.fen(), "w").some((d) => d.square === from);
}

/** `e3` while the bishop is still on c1: sound, but it breaks the plan. */
export function e3BeforeBishop(before: Chess, _after: Chess, moveSan: string): HabitTrapMatch | null {
  if (moveSan.replace(/[+#]$/, "") !== "e3" || !bishopHome(before)) return null;
  return {
    trapId: "london.e3-before-bf4",
    severity: "nudge",
    ...LINES.e3TrapsBishop,
    shapes: [
      { orig: "c1", brush: "crimson" },
      { orig: "c1", dest: "f4", brush: "gold" },
    ],
  };
}

/** The three goals + Bishop Out First, for Star 2 of the first London node. `history` is SAN from `startFen`. */
export const gateStructure = (startFen: string) => (chess: Chess, history: string[]): MilestoneCheckResult => {
  const white = replay(startFen, history).filter((m) => m.color === "w");
  const bishopOut = white.findIndex((m) => m.piece === "b" && m.from === "c1");
  const e3 = white.findIndex((m) => m.piece === "p" && m.to === "e3" && m.from === "e2");
  const checks = [
    has(chess, "d4", "w", "p"), // center
    bishopOut >= 0 && (e3 === -1 || bishopOut < e3), // bishop out before the door closes
    [!has(chess, "b1", "w", "n"), !has(chess, "g1", "w", "n"), !bishopHome(chess), !has(chess, "f1", "w", "b")].filter(Boolean).length >= 3, // pieces out
    has(chess, "g1", "w", "k") && has(chess, "f1", "w", "r"), // castled
  ];
  const done = checks.filter(Boolean).length;
  const shapes: DrawableShape[] = [
    { orig: "d4", brush: "gold" },
    { orig: "g1", brush: "emerald" },
  ];
  return { achieved: done === checks.length, progressRatio: done / checks.length, celebrationShapes: shapes };
};

/** The next plan step as an arrow, for the Guided stage. */
export function gateHints(chess: Chess): DrawableShape[] {
  const p = (sq: Square) => chess.get(sq);
  if (p("d2")?.type === "p") return [{ orig: "d2", dest: "d4", brush: "sapphire" }];
  if (bishopHome(chess) && !p("d2") && !p("e3") && !p("f4")) return [{ orig: "c1", dest: "f4", brush: "sapphire" }];
  if (p("e2")?.type === "p" && !bishopHome(chess)) return [{ orig: "e2", dest: "e3", brush: "sapphire" }];
  if (p("g1")?.type === "n") return [{ orig: "g1", dest: "f3", brush: "sapphire" }];
  if (p("f1")?.type === "b") return [{ orig: "f1", dest: "d3", brush: "sapphire" }];
  if (p("e1")?.type === "k" && !p("f1") && !p("g1")) return [{ orig: "e1", dest: "g1", brush: "sapphire" }];
  return [];
}
