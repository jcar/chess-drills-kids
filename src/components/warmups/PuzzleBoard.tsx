// One Free-Piece Hunt or Mate in One puzzle. A wrong move is shown, then rewound
// ("show, then rewind"). The clue ladder (SPEC §12, round 3): after the level's
// number of misses, or a long wait, or a tap on the lightbulb, the key piece
// glows; one more and the arrow is drawn and only that move is allowed. A solve
// with a clue isn't "first try". No reading: voice + board marks.

import { Chess, type Square } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { legalDests } from "../../chess/position.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { sfx } from "../../audio/SoundEngine.ts";
import type { DrawableShape, VoiceLine } from "../../plugins/types.ts";
import { WARMUP } from "../../lines/warmups.ts";
import { puzzlePosition, solves, type Puzzle } from "../../warmups/puzzles.ts";
import { clueMsFromUrl, wrongStep, type Clue } from "../../game/clues.ts";
import { LEVELS } from "../../game/levels.ts";
import { recordStat, useActiveProfile } from "../../store/useProfileStore.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import { ShellClueButton } from "../board/ClueButton.tsx";
import { useClueLadder } from "../board/useClueLadder.ts";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rightIndex = 0;

export interface PuzzleBoardProps {
  puzzle: Puzzle;
  /** Said when the puzzle appears. */
  prompt?: VoiceLine | VoiceLine[];
  locked?: boolean;
  onSolved: (firstTry: boolean) => void;
}

export function PuzzleBoard({ puzzle, prompt, locked, onSolved }: PuzzleBoardProps) {
  const pos = useMemo(() => puzzlePosition(puzzle), [puzzle]);
  const lines = puzzle.kind === "free-piece" ? WARMUP.free : WARMUP.mate;
  const [fen, setFen] = useState(pos.fen);
  const [lastMove, setLastMove] = useState<[Square, Square] | undefined>(pos.lastMove);
  const [shapes, setShapes] = useState<DrawableShape[]>([]);
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [solved, setSolved] = useState(false);
  const alive = useRef(true);

  const firstPrompt = useRef(prompt);
  useEffect(() => {
    alive.current = true;
    if (firstPrompt.current) void speak(firstPrompt.current);
    return () => {
      alive.current = false;
    };
  }, []);

  const level = LEVELS[useActiveProfile().level];
  const autoClue = level.autoClue !== "never";
  const [clueMs] = useState(clueMsFromUrl);
  const canMove = !locked && !busy && !solved && fen === pos.fen;
  const clue = useClueLadder({
    posKey: pos.fen,
    active: canMove,
    idleMs: clueMs ?? level.clueIdleMs,
    stepMs: clueMs ?? level.clueStepMs,
    auto: autoClue,
    // Glow the piece that matters: the free piece, or the piece that can mate.
    find: (): Clue => ({
      piece: puzzle.kind === "free-piece" ? pos.answerTo : pos.answerFrom,
      more: [{ orig: pos.answerFrom, dest: pos.answerTo, brush: "emerald" }],
    }),
    line: (step) => (step === 1 ? lines.hint : lines.show),
    onFirstClue: () => recordStat("clues"),
  });

  const showAnswer = clue.step >= 2;
  const dests = useMemo(() => {
    if (fen !== pos.fen) return new Map<Square, Square[]>();
    if (showAnswer) return new Map<Square, Square[]>([[pos.answerFrom, [pos.answerTo]]]);
    return legalDests(new Chess(fen));
  }, [fen, pos, showAnswer]);

  const onMove = async (from: Square, to: Square) => {
    if (busy || solved || locked) return;
    const g = new Chess(pos.fen);
    let mv;
    try {
      mv = g.move({ from, to, promotion: "q" });
    } catch {
      return;
    }
    setFen(g.fen());
    setLastMove([from, to]);
    if (solves(puzzle, pos.fen, from + to)) {
      setSolved(true);
      if (mv.captured) sfx.capture();
      else sfx.move();
      sfx.chime(3);
      setShapes([{ orig: to, brush: "emerald" }]);
      await speak(lines.right[rightIndex++ % lines.right.length]);
      await pause(300);
      if (alive.current) onSolved(tries === 0 && clue.step === 0);
      return;
    }
    // Show, then rewind.
    setBusy(true);
    sfx.retry();
    const n = tries + 1;
    await pause(750);
    if (!alive.current) return;
    setFen(pos.fen);
    setLastMove(pos.lastMove);
    setTries(n);
    setBusy(false);
    setShapes([]);
    const up = wrongStep(n, level.clueAfterWrong);
    if (autoClue && up > clue.step) clue.raise(up, true);
    else {
      void speak(lines.wrong);
      // No clue by itself at this level: the button pulses instead.
      if (!autoClue && up > clue.step) clue.nudge();
    }
  };

  const turn = fen.split(" ")[1] === "b" ? "b" : "w";
  const boardShapes = useMemo(() => (fen === pos.fen && clue.shapes.length ? [...shapes, ...clue.shapes] : shapes), [fen, pos.fen, shapes, clue.shapes]);
  return (
    <div className="contents" data-clue={fen === pos.fen ? clue.step : 0}>
      <ChessgroundBoard
      fen={fen}
      orientation={puzzle.toMove}
      turnColor={turn}
      movableColor={!locked && !busy && !solved && turn === puzzle.toMove ? puzzle.toMove : null}
      dests={dests}
      lastMove={lastMove}
      check={new Chess(fen).inCheck()}
      shapes={boardShapes}
      onMove={(from, to) => void onMove(from, to)}
    />
      <ShellClueButton step={clue.step} ready={canMove && turn === puzzle.toMove} pulse={clue.pulse} onTap={clue.tap} />
    </div>
  );
}
