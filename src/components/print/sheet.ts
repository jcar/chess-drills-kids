// What goes on a reader's sheet: one page per opening with the moves written out. All of it
// comes from the opening's own lessons, so a new opening has a sheet without any extra work.

import { Chess } from "chess.js";
import { sanList, START_FEN } from "../../chess/position.ts";
import type { OpeningPlugin } from "../../plugins/types.ts";
import { stepsOf, TACTIC_PUZZLES } from "../../tactics/puzzles.ts";
import type { Motif } from "../../tactics/motifs.ts";
import { recipeMoves } from "./recipe.ts";

/** "1. e4 c6 2. d4 d5", or "9. … Bb7 10. Ne5" from a position in the middle of a game. */
export function numbered(startFen: string, moves: string[], most = Infinity): string {
  const g = new Chess(startFen);
  const out: string[] = [];
  moves.slice(0, most).forEach((san, i) => {
    const white = g.turn() === "w";
    if (white || !i) out.push(`${g.moveNumber()}.${white ? "" : " …"}`);
    out.push(g.move(san).san);
  });
  return out.join(" ");
}

export interface SheetTopic {
  title: string;
  bookName?: string;
  moves: string;
  /** The line starts from a position later in the game, not from move one. */
  later: boolean;
  idea?: string;
}

export interface SheetTrick {
  fen: string;
  motif: Motif;
  /** Both moves, for the answer line. */
  answer: string;
}

export interface Sheet {
  setupFen: string;
  setup: string;
  /** The player's first moves, each with the coach's reason. */
  why: { san: string; text: string }[];
  topics: SheetTopic[];
  tricks: SheetTrick[];
}

/** Half-moves shown for each topic: enough to reach the idea, short enough for one page. */
const TOPIC_PLIES = 14;
const MOTIFS: Motif[] = ["fork", "pin", "skewer"];

export function buildSheet(plugin: OpeningPlugin): Sheet {
  const { startFen, moves } = recipeMoves(plugin);
  const g = new Chess(startFen);
  for (const san of moves) g.move(san);
  // The first lesson's moves, the player's own only: the opponent's have words too ("What now?").
  const first = plugin.nodes[0];
  const b = new Chess(first.startingFen);
  const why: Sheet["why"] = [];
  for (const s of first.blueprintSteps) {
    const m = b.move(s.moveSan);
    if (m.color === plugin.playerColor && s.voice) why.push({ san: m.san, text: s.voice.voiceText });
  }
  return {
    setupFen: g.fen(),
    setup: numbered(startFen, moves),
    why,
    // The boss game teaches nothing new.
    topics: plugin.nodes
      .filter((n) => n.kind !== "boss" && n.engineCheckedLines.length)
      .map((n) => ({ title: n.title, bookName: n.bookName, moves: numbered(n.startingFen, sanList(n.engineCheckedLines[0]), TOPIC_PLIES), later: n.startingFen !== START_FEN, idea: n.blueprintOutro?.voiceText })),
    tricks: MOTIFS.flatMap((motif) => {
      const p = TACTIC_PUZZLES.find((x) => x.opening === plugin.id && x.motif === motif);
      if (!p) return [];
      const { trick } = stepsOf(p);
      return [{ fen: trick.fen, motif, answer: numbered(trick.fen, [p.answer, p.reply, p.wins[0]]) }];
    }),
  };
}
