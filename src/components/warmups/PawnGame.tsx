// The Pawn Game: pawns only, no kings, first pawn across wins (rules in
// src/warmups/pawnGame.ts). Player vs a simple bot; sides swap every game. Starter
// players get four pawns each and a looser bot; Club players get the full row.

import type { Square } from "chess.js";
import { ChessPawn, Trophy } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { speak } from "../../audio/VoiceCoach.ts";
import { sfx } from "../../audio/SoundEngine.ts";
import { WARMUP } from "../../lines/warmups.ts";
import { rngFromUrl } from "../../game/rng.ts";
import { addXp, useActiveProfile } from "../../store/useProfileStore.ts";
import { botPawnMove, newPawnGame, pawnDests, pawnFen, pawnResult, playPawnMove, type PawnResult, type PawnState, type Side } from "../../warmups/pawnGame.ts";
import { WARMUP_MS, warmupStars } from "../../warmups/schedule.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import type { WarmupGameProps } from "./PuzzleHunt.tsx";
import { useClock } from "./useClock.ts";
import { WarmupShell } from "./WarmupShell.tsx";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function PawnGame({ lead, onDone, onExit }: WarmupGameProps) {
  const profile = useActiveProfile();
  const files = profile.level === "starter" ? "cdef" : "abcdefgh";
  const wildness = profile.level === "starter" ? 0.35 : 0.1;
  const [rng] = useState(() => rngFromUrl() ?? Math.random);
  const [player, setPlayer] = useState<Side>("w");
  const [state, setState] = useState<PawnState>(() => newPawnGame(files, "w"));
  const [lastMove, setLastMove] = useState<[Square, Square] | undefined>();
  const [result, setResult] = useState<PawnResult | null>(null);
  const [score, setScore] = useState(0);
  const clock = useClock(WARMUP_MS);
  const alive = useRef(true);

  const leadLine = useRef(lead);
  useEffect(() => {
    alive.current = true;
    void speak([...(leadLine.current ? [leadLine.current] : []), WARMUP.pawn.intro, WARMUP.pawn.rules]);
    return () => {
      alive.current = false;
    };
  }, []); // Spoken once, when the game opens.
  useEffect(() => {
    if (clock.over) void speak(WARMUP.timeUp);
  }, [clock.over]);

  const end = async (r: PawnResult, playerSide: Side) => {
    setResult(r);
    const won = r.winner === playerSide;
    if (won) {
      sfx.fanfare();
      setScore((s) => s + 1);
      addXp(5);
    } else sfx.retry();
    const line = r.reason === "stuck" ? WARMUP.pawn.stuck : won ? (r.reason === "promoted" ? WARMUP.pawn.won : WARMUP.pawn.wonAll) : r.reason === "promoted" ? WARMUP.pawn.lost : WARMUP.pawn.lostAll;
    await speak(line);
    await pause(500);
    if (!alive.current) return;
    // Swap sides for the next race.
    const nextPlayer: Side = playerSide === "w" ? "b" : "w";
    const fresh = newPawnGame(files, "w");
    setPlayer(nextPlayer);
    setState(fresh);
    setLastMove(undefined);
    setResult(null);
    void speak(nextPlayer === "w" ? WARMUP.pawn.again : WARMUP.pawn.theirTurn);
  };

  const endRef = useRef(end);
  useEffect(() => {
    endRef.current = end;
  });

  // The bot moves whenever it's its turn.
  useEffect(() => {
    if (result || clock.over || state.turn === player) return;
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      const mv = botPawnMove(state, rng, wildness);
      if (!mv) return;
      const next = playPawnMove(state, mv.from, mv.to);
      if (mv.capture) sfx.capture();
      else sfx.move();
      setState(next);
      setLastMove([mv.from, mv.to]);
      const r = pawnResult(next);
      if (r) void endRef.current(r, player);
    }, 650);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [state, player, result, clock.over, rng, wildness]);

  const onMove = (from: Square, to: Square) => {
    if (result || clock.over || state.turn !== player) return;
    const next = playPawnMove(state, from, to);
    const captured = (player === "w" ? state.b : state.w).includes(to);
    if (captured) sfx.capture();
    else sfx.move();
    setState(next);
    setLastMove([from, to]);
    const r = pawnResult(next);
    if (r) void end(r, player);
  };

  const dests = useMemo(() => (state.turn === player ? pawnDests(state, player) : new Map<Square, Square[]>()), [state, player]);
  return (
    <WarmupShell
      title="Pawn Race"
      icon={ChessPawn}
      accent="sapphire"
      clock={clock}
      score={score}
      scoreIcon={Trophy}
      finished={clock.over}
      stars={warmupStars("pawn-game", score)}
      onExit={onExit}
      onNext={() => onDone(score)}
      attrs={{ game: "pawn-game", player, fen: pawnFen(state) }}
    >
      <ChessgroundBoard
        fen={pawnFen(state)}
        orientation={player}
        turnColor={state.turn}
        movableColor={!result && !clock.over && state.turn === player ? player : null}
        dests={dests}
        lastMove={lastMove}
        onMove={onMove}
      />
    </WarmupShell>
  );
}
