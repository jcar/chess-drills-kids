// One tactics puzzle: play the trick, see what it does, then take what it won. A wrong move
// is shown and taken back, and clues work as in the other puzzles (PuzzleBoard).

import { Chess, type Square } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { sfx } from "../../audio/SoundEngine.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { legalDests } from "../../chess/position.ts";
import { clueMsFromUrl, wrongStep, type Clue } from "../../game/clues.ts";
import { LEVELS } from "../../game/levels.ts";
import { TACTICS } from "../../lines/tactics.ts";
import type { DrawableShape, VoiceLine } from "../../plugins/types.ts";
import { recordStat, useActiveProfile } from "../../store/useProfileStore.ts";
import { stepsOf, wonLine, type TacticPuzzle } from "../../tactics/puzzles.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import { ShellClueButton } from "../board/ClueButton.tsx";
import { useClueLadder } from "../board/useClueLadder.ts";
import { drawTrick } from "./draw.ts";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NO_DESTS = new Map<Square, Square[]>();
const NONE: DrawableShape[] = [];

interface View {
  fen: string;
  last: [Square, Square];
  shapes: DrawableShape[];
}

export function TacticBoard({ puzzle, prompt, onSolved }: { puzzle: TacticPuzzle; prompt: VoiceLine; onSolved: (clean: boolean) => void }) {
  const s = useMemo(() => stepsOf(puzzle), [puzzle]);
  const [stage, setStage] = useState<"trick" | "take">("trick");
  const step = s[stage];
  const [view, setView] = useState<View>({ fen: s.trick.fen, last: s.trick.last, shapes: NONE });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(0);
  /** Wrong moves and clues over both moves. */
  const slips = useRef(0);
  const alive = useRef(true);
  const say = useRef(prompt);
  useEffect(() => {
    alive.current = true;
    void speak(say.current);
    return () => {
      alive.current = false;
    };
  }, []);

  const level = LEVELS[useActiveProfile().level];
  const autoClue = level.autoClue !== "never";
  const [clueMs] = useState(clueMsFromUrl);
  const canMove = !busy && view.fen === step.fen;
  const [from, to] = [step.right[0].slice(0, 2) as Square, step.right[0].slice(2, 4) as Square];
  const clue = useClueLadder({
    posKey: step.fen,
    active: canMove,
    idleMs: clueMs ?? level.clueIdleMs,
    stepMs: clueMs ?? level.clueStepMs,
    auto: autoClue,
    find: (): Clue => ({ piece: from, more: [{ orig: from, dest: to, brush: "emerald" }] }),
    line: (n) => (stage === "trick" ? (n === 1 ? TACTICS.hintTrick : TACTICS.showTrick) : n === 1 ? TACTICS.hintTake : TACTICS.showTake),
    onFirstClue: () => {
      slips.current++;
      recordStat("clues");
    },
  });

  const dests = useMemo(() => {
    if (!canMove) return NO_DESTS;
    return clue.step >= 2 ? new Map([[from, [to]]]) : legalDests(new Chess(step.fen));
  }, [canMove, clue.step, step, from, to]);

  const onMove = async (a: Square, b: Square) => {
    if (!canMove) return;
    const g = new Chess(step.fen);
    let mv;
    try {
      mv = g.move({ from: a, to: b, promotion: "q" });
    } catch {
      return;
    }
    setBusy(true);
    setView({ fen: g.fen(), last: [a, b], shapes: NONE });
    if (!step.right.some((r) => r.slice(0, 4) === a + b)) {
      sfx.retry();
      slips.current++;
      const n = wrong + 1;
      setWrong(n);
      await pause(750);
      if (!alive.current) return;
      setView({ fen: step.fen, last: step.last, shapes: NONE });
      setBusy(false);
      const up = wrongStep(n, level.clueAfterWrong);
      if (autoClue && up > clue.step) clue.raise(up, true);
      else {
        void speak(stage === "trick" ? TACTICS.wrongTrick : TACTICS.wrongTake);
        if (!autoClue && up > clue.step) clue.nudge();
      }
      return;
    }
    if (mv.captured) sfx.capture();
    else sfx.move();
    if (stage === "trick") {
      sfx.chime(2);
      setView({ fen: g.fen(), last: [a, b], shapes: drawTrick(s.after.found) });
      await Promise.all([speak(TACTICS.yes[puzzle.motif]), pause(1500)]);
      if (!alive.current) return;
      sfx.move();
      setView({ fen: s.take.fen, last: s.take.last, shapes: NONE });
      setStage("take");
      setWrong(0);
      setBusy(false);
      void speak(s.tookIt ? TACTICS.takeBack : TACTICS.take);
      return;
    }
    sfx.chime(4);
    setView({ fen: g.fen(), last: [a, b], shapes: [{ orig: b, brush: "emerald" }] });
    await Promise.all([speak(wonLine(step.fen, a + b)), pause(1100)]);
    if (alive.current) onSolved(slips.current === 0);
  };

  const turn = view.fen.split(" ")[1] === "b" ? "b" : "w";
  const shapes = canMove && clue.shapes.length ? clue.shapes : view.shapes;
  return (
    <div className="contents" data-testid="tactic-board" data-stage={stage} data-ready={canMove ? "1" : "0"} data-answer={step.right[0]} data-motif={puzzle.motif} data-clue={clue.step}>
      <ChessgroundBoard
        fen={view.fen}
        orientation={s.me}
        turnColor={turn}
        movableColor={canMove ? s.me : null}
        dests={dests}
        lastMove={view.last}
        check={new Chess(view.fen).inCheck()}
        shapes={shapes}
        onMove={(a, b) => void onMove(a, b)}
      />
      <ShellClueButton step={clue.step} ready={canMove} pulse={clue.pulse} onTap={clue.tap} />
    </div>
  );
}
