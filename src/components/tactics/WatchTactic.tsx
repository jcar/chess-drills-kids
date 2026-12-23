// The example at the start of a tactics lesson: the coach plays the trick, says what it is,
// and takes what it won.

import { Chess, type Square } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { sfx } from "../../audio/SoundEngine.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { TACTICS } from "../../lines/tactics.ts";
import type { DrawableShape } from "../../plugins/types.ts";
import { stepsOf, type TacticPuzzle } from "../../tactics/puzzles.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import { drawTrick } from "./draw.ts";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NO_DESTS = new Map();
const NONE: DrawableShape[] = [];

export function WatchTactic({ puzzle, onDone }: { puzzle: TacticPuzzle; onDone: () => void }) {
  const s = useMemo(() => stepsOf(puzzle), [puzzle]);
  const [view, setView] = useState<{ fen: string; last: [Square, Square]; shapes: DrawableShape[] }>({ fen: s.trick.fen, last: s.trick.last, shapes: NONE });
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    let on = true;
    void (async () => {
      await Promise.all([speak(TACTICS.watch), pause(1500)]);
      if (!on) return;
      sfx.move();
      setView({ fen: s.after.fen, last: s.after.last, shapes: drawTrick(s.after.found) });
      await Promise.all([speak(TACTICS.is[puzzle.motif]), pause(3200)]);
      if (!on) return;
      sfx.move();
      setView({ fen: s.take.fen, last: s.take.last, shapes: NONE });
      await pause(1100);
      if (!on) return;
      const g = new Chess(s.take.fen);
      const m = g.move({ from: s.take.right[0].slice(0, 2), to: s.take.right[0].slice(2, 4), promotion: "q" });
      sfx.capture();
      setView({ fen: g.fen(), last: [m.from, m.to], shapes: [{ orig: m.to, brush: "emerald" }] });
      await pause(1800);
      if (on) done.current();
    })();
    return () => {
      on = false;
    };
  }, [s, puzzle]);
  return <ChessgroundBoard fen={view.fen} orientation={s.me} turnColor={view.fen.split(" ")[1] === "b" ? "b" : "w"} movableColor={null} dests={NO_DESTS} lastMove={view.last} check={new Chess(view.fen).inCheck()} shapes={view.shapes} />;
}
