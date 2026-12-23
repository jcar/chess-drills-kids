// One won ending on the board, played until checkmate. The player is White; the bare king
// answers by itself. Stalemate, or a piece left where the king can take it, is shown and
// then taken back. Arrows, clues, "Why?" and what counts as fine all read mates/method.ts.

import type { Square } from "chess.js";
import { Sparkles } from "lucide-react";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { sfx } from "../../audio/SoundEngine.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { clueLine, clueMsFromUrl, moveClue, wrongStep } from "../../game/clues.ts";
import { rngFromUrl } from "../../game/rng.ts";
import { LEVELS } from "../../game/levels.ts";
import { MATES } from "../../lines/mates.ts";
import { box, inCheck, look, moves, play, replies, sqName, sqOf, toFen, uciOf, type Mv, type Pos } from "../../mates/board.ts";
import { defend } from "../../mates/lessons.ts";
import { advise, posKey, reasonFor } from "../../mates/method.ts";
import type { DrawableShape } from "../../plugins/types.ts";
import { recordStat, useActiveProfile } from "../../store/useProfileStore.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import { ShellClueButton } from "../board/ClueButton.tsx";
import { ClueSlot } from "../board/clueSlot.ts";
import { useClueLadder } from "../board/useClueLadder.ts";
import { IconButton } from "../IconButton.tsx";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NONE: DrawableShape[] = [];
/** A real game is a draw after fifty moves each with no capture or pawn move. */
const FIFTY = 50;
let wonIndex = 0;

export interface WinInfo {
  /** Stalemates and lost pieces taken back. */
  slips: number;
  clues: number;
}

export interface PlayOutProps {
  start: Pos;
  /** Build: every move is shown. Otherwise the player finds them, with clues to ask for. */
  arrows: boolean;
  /** Moves before the arrows come on by themselves, so nobody chases a king for ever. */
  helpAfter: number;
  onWon: (info: WinInfo) => void;
}

export function PlayOut({ start, arrows, helpAfter, onWon }: PlayOutProps) {
  const level = LEVELS[useActiveProfile().level];
  const autoClue = level.autoClue !== "never";
  const [rng] = useState(() => rngFromUrl() ?? Math.random);
  const [pos, setPos] = useState(start);
  const [turn, setTurn] = useState<"w" | "b">("w");
  const [last, setLast] = useState<[Square, Square] | undefined>();
  const [marks, setMarks] = useState<DrawableShape[]>(NONE);
  const [locked, setLocked] = useState(false);
  const [played, setPlayed] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [info, setInfo] = useState<WinInfo>({ slips: 0, clues: 0 });
  const [helped, setHelped] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const mine = turn === "w" && !locked;
  const advised = useMemo(() => (turn === "w" ? advise(pos) : null), [pos, turn]);
  const drawn = arrows || helped;
  const [clueMs] = useState(clueMsFromUrl);
  const clue = useClueLadder({
    posKey: `${posKey(pos)} ${turn} ${played}`,
    active: mine && !drawn,
    idleMs: clueMs ?? level.clueIdleMs,
    stepMs: clueMs ?? level.clueStepMs,
    auto: autoClue,
    find: () => (advised ? moveClue(uciOf(advised)) : null),
    line: clueLine,
    onFirstClue: () => {
      recordStat("clues");
      setInfo((i) => ({ ...i, clues: i.clues + 1 }));
    },
  });

  // The bare king answers.
  useEffect(() => {
    if (turn !== "b") return;
    const t = setTimeout(() => {
      const to = defend(pos, rng);
      sfx.move();
      setLast([sqName(pos.bk), sqName(to)]);
      setPos({ ...pos, bk: to });
      setTurn("w");
    }, 650);
    return () => clearTimeout(t);
  }, [turn, pos, rng]);

  const undo = async (n: Pos, m: Mv, kind: "stalemate" | "hangs") => {
    setLocked(true);
    sfx.retry();
    setMarks(kind === "hangs" ? n.men.filter((x) => replies(n).includes(x.sq)).map((x) => ({ orig: sqName(n.bk), dest: sqName(x.sq), brush: "crimson" })) : [{ orig: sqName(n.bk), brush: "crimson" }]);
    await Promise.all([speak(kind === "hangs" ? MATES.hangs : MATES.stalemate), pause(1600)]);
    if (!alive.current) return;
    setPos(pos);
    setLast([sqName(m.to), sqName(m.from)]);
    setMarks(NONE);
    setLocked(false);
    setInfo((i) => ({ ...i, slips: i.slips + 1 }));
    const tries = wrong + 1;
    setWrong(tries);
    const up = wrongStep(tries, level.clueAfterWrong);
    if (drawn || up <= clue.step) return;
    if (autoClue) clue.raise(up, true);
    else clue.nudge();
  };

  const onMove = async (from: Square, to: Square) => {
    if (!mine) return;
    const m = { from: sqOf(from), to: sqOf(to) };
    const n = play(pos, m);
    const result = look(n);
    setPos(n);
    setLast([from, to]);
    sfx.move();
    if (result === "stalemate" || result === "hangs") return undo(n, m, result);
    if (result === "mate") {
      setLocked(true);
      sfx.chime(5);
      setMarks([{ orig: sqName(n.bk), brush: "emerald" }]);
      if (!drawn && clue.step < 2) recordStat("mates");
      await Promise.all([speak(MATES.won[wonIndex++ % MATES.won.length]), pause(1500)]);
      if (alive.current) onWon(info);
      return;
    }
    setWrong(0);
    const count = played + 1;
    setPlayed(count);
    if (count >= FIFTY) {
      setLocked(true);
      await Promise.all([speak(MATES.fifty), pause(1500)]);
      if (!alive.current) return;
      setPos(start);
      setLast(undefined);
      setPlayed(0);
      setLocked(false);
      return;
    }
    setTurn("b");
    if (count >= helpAfter && !drawn && autoClue) {
      setHelped(true);
      recordStat("clues");
      setInfo((i) => ({ ...i, clues: i.clues + 1 }));
      void speak(MATES.build);
    } else if (n.men.length === 1 && box(n) > box(pos) && !(advised && advised.from === m.from && advised.to === m.to)) void speak(MATES.bigger);
  };

  const dests = useMemo(() => {
    const d = new Map<Square, Square[]>();
    if (mine) for (const m of moves(pos)) d.set(sqName(m.from), [...(d.get(sqName(m.from)) ?? []), sqName(m.to)]);
    return d;
  }, [mine, pos]);
  const shapes = useMemo(() => {
    if (marks.length) return marks;
    if (!mine || !advised) return NONE;
    if (drawn) return [{ orig: sqName(advised.from), dest: sqName(advised.to), brush: "sapphire" } as DrawableShape];
    return clue.shapes;
  }, [marks, mine, advised, drawn, clue.shapes]);

  const why = mine && advised && (drawn || clue.step >= 2) ? reasonFor(pos, advised) : null;
  const slot = useContext(ClueSlot);
  return (
    <div className="contents" data-testid="play-out" data-turn={mine ? "w" : ""} data-advice={advised && mine ? uciOf(advised) : ""} data-pos={posKey(pos)} data-played={played} data-slips={info.slips} data-clue={clue.step}>
      <ChessgroundBoard
        fen={toFen(pos, turn)}
        orientation="w"
        // The board marks the side to move as in check, and only the bare king can be.
        turnColor={inCheck(pos) ? "b" : turn}
        movableColor={mine ? "w" : null}
        dests={dests}
        lastMove={last}
        check={inCheck(pos)}
        shapes={shapes}
        onMove={(from, to) => void onMove(from, to)}
      />
      {slot && createPortal(<IconButton icon={Sparkles} label="Why?" name="why this move" onClick={() => void speak(why)} disabled={!why} look={why ? "bg-emerald-600" : "bg-slate-700 text-slate-400"} testId="ask-why" />, slot)}
      {!drawn && <ShellClueButton step={clue.step} ready={mine} pulse={clue.pulse} onTap={clue.tap} />}
    </div>
  );
}
