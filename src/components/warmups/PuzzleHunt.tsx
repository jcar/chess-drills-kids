// Free-Piece Hunt and Mate in One: two minutes of puzzles, one after another.
// Each player works through the generated list in order (no repeats until it runs out).

import { ChessQueen, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { speak } from "../../audio/VoiceCoach.ts";
import type { VoiceLine } from "../../plugins/types.ts";
import { WARMUP } from "../../lines/warmups.ts";
import { addXp, recordStat, useActiveProfile } from "../../store/useProfileStore.ts";
import { useLocalStore } from "../../store/localStore.ts";
import { puzzleAt, puzzlePosition, type PuzzleKind } from "../../warmups/puzzles.ts";
import { WARMUP_MS, warmupStars } from "../../warmups/schedule.ts";
import { playerWarmups, updatePlayerWarmups, warmupStore } from "../../warmups/store.ts";
import { PuzzleBoard } from "./PuzzleBoard.tsx";
import { useClock } from "./useClock.ts";
import { WarmupShell } from "./WarmupShell.tsx";

export interface WarmupGameProps {
  /** Said before the game's own intro (e.g. the daily session's hello). */
  lead?: VoiceLine;
  onDone: (score: number) => void;
  onExit: () => void;
}

export function PuzzleHunt({ kind, lead, onDone, onExit }: WarmupGameProps & { kind: PuzzleKind }) {
  const profile = useActiveProfile();
  const progress = playerWarmups(useLocalStore(warmupStore), profile.id);
  const index = kind === "free-piece" ? progress.free : progress.mate;
  const puzzle = puzzleAt(kind, index);
  const lines = kind === "free-piece" ? WARMUP.free : WARMUP.mate;
  const clock = useClock(WARMUP_MS);
  const [score, setScore] = useState(0);
  const [first, setFirst] = useState(true);
  const id = kind === "free-piece" ? "free-piece" : "mate-in-one";

  useEffect(() => {
    if (clock.over) void speak(WARMUP.timeUp);
  }, [clock.over]);

  const solved = (firstTry: boolean) => {
    setScore((s) => s + 1);
    setFirst(false);
    addXp(firstTry ? 3 : 1);
    // Belts count what the player found on their own.
    if (firstTry) recordStat(kind === "free-piece" ? "free" : "mates");
    updatePlayerWarmups(profile.id, (k) => (kind === "free-piece" ? { ...k, free: k.free + 1 } : { ...k, mate: k.mate + 1 }));
  };

  const prompt: VoiceLine[] = first ? [...(lead ? [lead] : []), lines.intro] : [lines.prompt];
  return (
    <WarmupShell
      title={kind === "free-piece" ? "Free Piece Hunt" : "Mate in One"}
      icon={kind === "free-piece" ? Search : ChessQueen}
      accent={kind === "free-piece" ? "emerald" : "crimson"}
      clock={clock}
      score={score}
      finished={clock.over}
      stars={warmupStars(id, score)}
      onExit={onExit}
      onNext={() => onDone(score)}
      attrs={{ game: id, puzzle: puzzle.id, answer: puzzlePosition(puzzle).answerUci, orientation: puzzle.toMove }}
    >
      <PuzzleBoard key={`${puzzle.id}-${index}`} puzzle={puzzle} prompt={prompt} locked={clock.over} onSolved={solved} />
    </WarmupShell>
  );
}
