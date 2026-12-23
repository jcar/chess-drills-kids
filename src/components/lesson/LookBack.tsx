// The look-back after a boss game: each moment that mattered is played again on the
// board with what it allowed, then the player tries to find a better move there. A game
// with no costly move shows the player's best one instead. Nothing here changes stars.

import { Chess } from "chess.js";
import { ArrowRight, Check, Rewind } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { speak, stopSpeaking } from "../../audio/VoiceCoach.ts";
import { sfx } from "../../audio/SoundEngine.ts";
import type { Moment } from "../../game/lookBack.ts";
import { PROGRESS } from "../../lines/progress.ts";
import type { DrawableShape, PlayerColor } from "../../plugins/types.ts";
import { addXp, useLevelConfig } from "../../store/useProfileStore.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import { DrillBoard } from "../session/DrillBoard.tsx";
import { WarmupShell } from "../warmups/WarmupShell.tsx";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NO_DESTS = new Map();
/** XP for finding the better move without help. */
const SOLVED_XP = 5;

export interface LookBackProps {
  moments: Moment[];
  playerColor: PlayerColor;
  /** The Plan star was missed: say so at the end, since no single move explains it. */
  planMissed: boolean;
  onDone: () => void;
}

export function LookBack({ moments, playerColor, planMissed, onDone }: LookBackProps) {
  const notation = useLevelConfig().notation;
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<"show" | "try" | "end">("show");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);
  const m = moments[index];
  const mistakes = m.kind === "mistake";
  const next = () => {
    if (index + 1 < moments.length) {
      setIndex(index + 1);
      setStage("show");
    } else setStage("end");
  };

  /** The replay is over (or skipped): the player's turn, or the end after a best move. */
  const shown = () => {
    if (mistakes) void speak(PROGRESS.lookBack.tryIt);
    setStage(mistakes ? "try" : "end");
  };

  const ended = stage === "end";
  useEffect(() => {
    if (ended) void speak(planMissed ? [PROGRESS.lookBack.plan, PROGRESS.lookBack.done] : PROGRESS.lookBack.done);
  }, [ended, planMissed]);
  useEffect(() => stopSpeaking, []);

  return (
    <WarmupShell
      testId="look-back"
      title="Look back"
      icon={Rewind}
      accent="violet"
      score={mistakes ? results.filter(Boolean).length : undefined}
      scoreIcon={Check}
      scoreLabel="Found"
      finished={ended}
      busy={busy}
      exitName="back to my stars"
      onExit={onDone}
      onNext={onDone}
      attrs={{ index, stage, kind: m.kind, fen: m.fen, played: m.san }}
      panel={
        <>
        <div className="rounded-2xl bg-panel/80 px-4 py-3 text-lg leading-snug font-bold">
          <div>{!mistakes ? "Your best move" : moments.length > 1 ? `Moment ${index + 1} of ${moments.length}` : "The move that mattered most"}</div>
          {notation && (
            <div className="text-base text-slate-300" data-testid="look-back-move">
              {mistakes ? "You played" : "Move"} {new Chess(m.fen).moveNumber()}
              {playerColor === "b" ? "…" : "."} {m.san}
            </div>
          )}
          {mistakes && stage === "try" && <div className="text-base text-violet-200">Find a better move!</div>}
        </div>
        {stage === "show" && (
          <button
            className="btn flex items-center justify-center gap-2 bg-slate-700 text-lg"
            onClick={() => {
              stopSpeaking();
              shown();
            }}
          >
            <ArrowRight size={24} /> Skip
          </button>
        )}
        </>
      }
    >
      {stage === "try" ? (
        <DrillBoard
          key={index}
          fen={m.fen}
          playerColor={playerColor}
          context={{ prevPlayedCp: m.prevPlayedCp, last: m.last }}
          rightLines={PROGRESS.lookBack.right}
          onBusy={setBusy}
          onDone={(good, info) => {
            const found = good && !info.clued;
            if (found) addXp(SOLVED_XP);
            setResults((r) => [...r, found]);
            next();
          }}
        />
      ) : (
        <Replay key={index} moment={m} playerColor={playerColor} still={ended} onDone={shown} />
      )}
    </WarmupShell>
  );
}

/** Plays the moment's move on the board, says what it did, then hands over. */
function Replay({ moment: m, playerColor, still, onDone }: { moment: Moment; playerColor: PlayerColor; still: boolean; onDone: () => void }) {
  const after = new Chess(m.fen);
  after.move(m.san);
  // At the end, a best move stays on the board; a mistake does not.
  const [moved, setMoved] = useState(still && m.kind === "best");
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (still) return;
    let on = true;
    void (async () => {
      await pause(900);
      if (!on) return;
      sfx.move();
      setMoved(true);
      await Promise.all([speak(m.line), pause(2200)]);
      if (!on) return;
      done.current();
    })();
    return () => {
      on = false;
    };
  }, [m, still]);
  const arrow: DrawableShape = { orig: m.move[0], dest: m.move[1], brush: m.kind === "best" ? "emerald" : "gold" };
  return (
      <ChessgroundBoard
        fen={moved ? after.fen() : m.fen}
        orientation={playerColor}
        turnColor={playerColor}
        movableColor={null}
        dests={NO_DESTS}
        lastMove={moved ? m.move : undefined}
        shapes={moved ? [...m.shapes, ...(m.shapes.length ? [] : [arrow])] : []}
      />
  );
}
