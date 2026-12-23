// One review position (Shield Check or Tournament Warm-up), graded live by the
// coach. A sound move ("great" or "gift") passes. Anything else: the coach says
// why with arrows, the board rewinds, the strong move is drawn, and the player plays it.
// Stuck? The clue ladder (idle timer or the lightbulb) makes the piece glow, then
// draws the move. A wrong move already shows the whole move, the ladder's top step.

import { Chess, type Color, type Square } from "chess.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { legalDests } from "../../chess/position.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { sfx } from "../../audio/SoundEngine.ts";
import { gradeMove } from "../../engine/CoachEvaluator.ts";
import { advise, type Advice, type AdviceContext } from "../../game/advice.ts";
import { COACH } from "../../engine/config.ts";
import { getEngine } from "../../engine/StockfishWorkerClient.ts";
import { clueLine, clueMsFromUrl, moveClue } from "../../game/clues.ts";
import { LEVELS } from "../../game/levels.ts";
import type { DrawableShape, OpeningNode, VoiceLine } from "../../plugins/types.ts";
import { REVIEW } from "../../lines/warmups.ts";
import { recordStat, useActiveProfile } from "../../store/useProfileStore.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import { ShellClueButton } from "../board/ClueButton.tsx";
import { useClueLadder } from "../board/useClueLadder.ts";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rightIndex = 0;
/** How long an old mistake (`ghost`) stays drawn beside the player's new answer. */
const GHOST_MS = 1600;

type Phase = "play" | "grading" | "explain" | "show" | "finished";

export interface DrillDoneInfo {
  /** The player's first move was the good one. */
  firstTry: boolean;
  /** A clue (or the shown answer after a miss) helped. */
  clued: boolean;
}

export interface DrillBoardProps {
  fen: string;
  playerColor: Color;
  /** The lesson node the drill belongs to (plan moves count); omit for missed positions. */
  node?: OpeningNode;
  locked?: boolean;
  /** What had just happened in the game this position comes from, so it is graded the way it was then. */
  context?: Pick<AdviceContext, "prevPlayedCp" | "last">;
  /** Said for a right answer (default: the Shield Check's lines). */
  rightLines?: readonly VoiceLine[];
  /**
   * An old wrong move here. After a first-try, no-clue solve it is drawn as a faded
   * crimson arrow beside the player's green one ("you used to miss this").
   */
  ghost?: [Square, Square];
  onBusy?: (busy: boolean) => void;
  onDone: (good: boolean, info: DrillDoneInfo) => void;
}

export function DrillBoard({ fen: startFen, playerColor, node, locked, context, rightLines = REVIEW.right, ghost, onBusy, onDone }: DrillBoardProps) {
  const [fen, setFen] = useState(startFen);
  const [phase, setPhase] = useState<Phase>("play");
  const [shapes, setShapes] = useState<DrawableShape[]>([]);
  const [lastMove, setLastMove] = useState<[Square, Square] | undefined>();
  const [best, setBest] = useState<[Square, Square] | null>(null);
  const level = LEVELS[useActiveProfile().level];
  const [clueMs] = useState(clueMsFromUrl);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => onBusy?.(phase === "grading" || phase === "explain"), [phase, onBusy]);
  const prevPlayedCp = context?.prevPlayedCp;
  const last = context?.last;
  // The coach's advice here: the clue, the grade and the shown answer all go by it.
  const asked = useRef<{ fen: string; p: Promise<Advice> } | null>(null);
  const advice = useCallback(() => {
    if (asked.current?.fen !== startFen) {
      const entry = { fen: startFen, p: advise(getEngine(), startFen, node, { stage: "recall", prevPlayedCp, last }, COACH) };
      asked.current = entry;
      // An interrupted search is asked again next time.
      void entry.p.then((a) => a.aborted && asked.current === entry && (asked.current = null));
    }
    return asked.current!.p;
  }, [startFen, node, prevPlayedCp, last]);
  // Ask now, so it is usually ready by the time the player moves.
  useEffect(() => void advice(), [advice]);

  const turn = fen.split(" ")[1] === "b" ? "b" : "w";
  const canMove = !locked && (phase === "play" || phase === "show") && turn === playerColor;
  const clue = useClueLadder({
    posKey: startFen,
    active: canMove && phase === "play" && fen === startFen,
    idleMs: clueMs ?? level.clueIdleMs,
    stepMs: clueMs ?? level.clueStepMs,
    auto: level.autoClue !== "never",
    find: async () => {
      const uci = (await advice()).move;
      return uci ? moveClue(uci) : null;
    },
    line: clueLine,
    onFirstClue: () => recordStat("clues"),
  });

  const dests = useMemo(() => {
    if (fen !== startFen) return new Map<Square, Square[]>();
    if (phase === "show" && best) return new Map<Square, Square[]>([[best[0], [best[1]]]]);
    return legalDests(new Chess(fen));
  }, [fen, startFen, phase, best]);

  const finish = async (good: boolean, info: DrillDoneInfo, wait: number) => {
    setPhase("finished");
    await pause(wait);
    if (alive.current) onDone(good, info);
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
      await finish(false, { firstTry: false, clued: true }, 900);
      return;
    }
    if (phase !== "play") return;
    const clued = clue.step > 0;
    setPhase("grading");
    const adv = await advice();
    if (!alive.current) return;
    const grade = await gradeMove(getEngine(), startFen, mv.lan, { stage: "recall", node, prevPlayedCp, lastOpponentMove: last, advice: adv.aborted ? undefined : adv }, COACH);
    if (!alive.current) return;
    // An engine hiccup shouldn't count against the player.
    const good = grade.aborted || grade.verdict === "great" || grade.verdict === "gift";
    if (good) {
      sfx.chime(3);
      setPhase("explain");
      if (ghost && !clued) {
        // "You used to miss this": the old mistake, faded, beside the new answer.
        setShapes([
          { orig: ghost[0], dest: ghost[1], brush: "ghost" },
          { orig: from, dest: to, brush: "emerald" },
        ]);
        await finish(true, { firstTry: true, clued }, GHOST_MS);
        return;
      }
      setShapes([{ orig: to, brush: "emerald" }]);
      await speak(rightLines[rightIndex++ % rightLines.length]);
      await finish(true, { firstTry: true, clued }, 300);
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
    const answer = adv.move ?? grade.bestUci;
    const b = answer ? ([answer.slice(0, 2), answer.slice(2, 4)] as [Square, Square]) : null;
    if (!b) {
      setShapes([]);
      await finish(false, { firstTry: false, clued }, 300);
      return;
    }
    setBest(b);
    setShapes([{ orig: b[0], dest: b[1], brush: "emerald" }]);
    setPhase("show");
    void speak(REVIEW.show);
  };

  const step = phase === "show" ? 2 : fen === startFen && phase === "play" ? clue.step : 0;
  const boardShapes = useMemo(() => (phase === "play" && fen === startFen && clue.shapes.length ? [...shapes, ...clue.shapes] : shapes), [phase, fen, startFen, shapes, clue.shapes]);
  return (
    <div className="contents" data-clue={step}>
      <ChessgroundBoard
        fen={fen}
        orientation={playerColor}
        turnColor={turn}
        movableColor={canMove ? playerColor : null}
        dests={dests}
        lastMove={lastMove}
        check={new Chess(fen).inCheck()}
        shapes={boardShapes}
        onMove={(from, to) => void onMove(from, to)}
      />
      <ShellClueButton step={step} ready={canMove && phase === "play" && fen === startFen} pulse={clue.pulse} onTap={clue.tap} />
    </div>
  );
}
