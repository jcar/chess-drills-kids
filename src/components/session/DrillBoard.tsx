// One review position (Shield Check or Tournament Warm-up), graded live by the
// coach. A sound move ("great" or "gift") passes. Anything else: the coach says
// why with arrows, the board rewinds, the strong move is drawn, and the kid plays it.

import { Chess, type Color, type Square } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { legalDests } from "../../chess/position.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { sfx } from "../../audio/SoundEngine.ts";
import { gradeMove } from "../../engine/CoachEvaluator.ts";
import { COACH } from "../../engine/config.ts";
import { getEngine } from "../../engine/StockfishWorkerClient.ts";
import type { DrawableShape, OpeningNode } from "../../plugins/types.ts";
import { REVIEW } from "../../lines/warmups.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rightIndex = 0;

type Phase = "play" | "grading" | "explain" | "show" | "finished";

export interface DrillBoardProps {
  fen: string;
  kidColor: Color;
  /** The lesson node the drill belongs to (plan moves count); omit for missed positions. */
  node?: OpeningNode;
  locked?: boolean;
  onBusy?: (busy: boolean) => void;
  onDone: (good: boolean) => void;
}

export function DrillBoard({ fen: startFen, kidColor, node, locked, onBusy, onDone }: DrillBoardProps) {
  const [fen, setFen] = useState(startFen);
  const [phase, setPhase] = useState<Phase>("play");
  const [shapes, setShapes] = useState<DrawableShape[]>([]);
  const [lastMove, setLastMove] = useState<[Square, Square] | undefined>();
  const [best, setBest] = useState<[Square, Square] | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => onBusy?.(phase === "grading" || phase === "explain"), [phase, onBusy]);

  const dests = useMemo(() => {
    if (fen !== startFen) return new Map<Square, Square[]>();
    if (phase === "show" && best) return new Map<Square, Square[]>([[best[0], [best[1]]]]);
    return legalDests(new Chess(fen));
  }, [fen, startFen, phase, best]);

  const finish = async (good: boolean, wait: number) => {
    setPhase("finished");
    await pause(wait);
    if (alive.current) onDone(good);
  };

  const onMove = async (from: Square, to: Square) => {
    if (locked) return;
    const g = new Chess(startFen);
    let mv;
    try {
      mv = g.move({ from, to, promotion: "q" });
    } catch {
      return;
    }
    setFen(g.fen());
    setLastMove([from, to]);
    if (mv.captured) sfx.capture();
    else sfx.move();

    if (phase === "show") {
      setShapes([{ orig: to, brush: "emerald" }]);
      await finish(false, 900);
      return;
    }
    if (phase !== "play") return;
    setPhase("grading");
    const grade = await gradeMove(getEngine(), startFen, mv.lan, { stage: "recall", node }, COACH);
    if (!alive.current) return;
    // An engine hiccup shouldn't count against the kid.
    const good = grade.aborted || grade.verdict === "great" || grade.verdict === "gift";
    if (good) {
      sfx.chime(3);
      setShapes([{ orig: to, brush: "emerald" }]);
      setPhase("explain");
      await speak(REVIEW.right[rightIndex++ % REVIEW.right.length]);
      await finish(true, 300);
      return;
    }
    sfx.retry();
    setPhase("explain");
    setShapes(grade.shapes);
    await speak(grade.line ?? REVIEW.notQuite);
    await pause(400);
    if (!alive.current) return;
    setFen(startFen);
    setLastMove(undefined);
    const b = grade.bestUci ? ([grade.bestUci.slice(0, 2), grade.bestUci.slice(2, 4)] as [Square, Square]) : null;
    if (!b) {
      setShapes([]);
      await finish(false, 300);
      return;
    }
    setBest(b);
    setShapes([{ orig: b[0], dest: b[1], brush: "emerald" }]);
    setPhase("show");
    void speak(REVIEW.show);
  };

  const turn = fen.split(" ")[1] === "b" ? "b" : "w";
  const canMove = !locked && (phase === "play" || phase === "show") && turn === kidColor;
  return (
    <ChessgroundBoard
      fen={fen}
      orientation={kidColor}
      turnColor={turn}
      movableColor={canMove ? kidColor : null}
      dests={dests}
      lastMove={lastMove}
      check={new Chess(fen).inCheck()}
      shapes={shapes}
      onMove={(from, to) => void onMove(from, to)}
    />
  );
}
