// Tournament Warm-up (SPEC §7.5): a 3-minute mixed run the parent starts before a
// tournament game. Free-Piece Hunts alternate with review drills from every opening
// the player has showing (both colours), so the player is warm at spotting free pieces
// AND at their plans.
// Drills here don't touch the Shield Check schedule.

import { Trophy, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { speak } from "../../audio/VoiceCoach.ts";
import { getEngine } from "../../engine/StockfishWorkerClient.ts";
import { SESSION, WARMUP } from "../../lines/warmups.ts";
import { PLUGINS, findNode } from "../../plugins/registry.ts";
import { drillPool, interleave, shuffled, type DrillPosition } from "../../review/drills.ts";
import { shownOpenings } from "../../store/openings.ts";
import { addXp, useActiveProfile } from "../../store/useProfileStore.ts";
import { useLocalStore } from "../../store/localStore.ts";
import { FREE_PIECE, puzzlePosition, type Puzzle } from "../../warmups/puzzles.ts";
import { TOURNAMENT_MS } from "../../warmups/schedule.ts";
import { playerWarmups, updatePlayerWarmups, warmupStore } from "../../warmups/store.ts";
import { PuzzleBoard } from "../warmups/PuzzleBoard.tsx";
import { useClock } from "../warmups/useClock.ts";
import { WarmupShell } from "../warmups/WarmupShell.tsx";
import { DrillBoard } from "./DrillBoard.tsx";

type Item = { kind: "puzzle"; puzzle: Puzzle } | { kind: "drill"; drill: DrillPosition };

export function TournamentWarmup({ onExit }: { onExit: () => void }) {
  const profile = useActiveProfile();
  const startFree = playerWarmups(useLocalStore(warmupStore), profile.id).free;
  const [items] = useState<Item[]>(() => {
    const puzzles = [...FREE_PIECE.slice(startFree % FREE_PIECE.length), ...FREE_PIECE.slice(0, startFree % FREE_PIECE.length)].map((puzzle): Item => ({ kind: "puzzle", puzzle }));
    const drills = shuffled(drillPool(shownOpenings(PLUGINS, profile), (id) => !!profile.nodes[id]?.completed)).map((drill): Item => ({ kind: "drill", drill }));
    return interleave(puzzles, drills);
  });
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [busy, setBusy] = useState(false);
  const clock = useClock(TOURNAMENT_MS);
  const item = items[index % items.length];

  useEffect(() => {
    void getEngine().warmUp();
    void speak(SESSION.tournament);
  }, []);
  useEffect(() => {
    if (clock.over) void speak(SESSION.tournamentDone);
  }, [clock.over]);

  const next = (ok: boolean) => {
    if (ok) {
      setScore((s) => s + 1);
      addXp(2);
    }
    if (item.kind === "puzzle") updatePlayerWarmups(profile.id, (k) => ({ ...k, free: k.free + 1 }));
    setIndex((i) => i + 1);
  };

  const attrs: Record<string, string | number> =
    item.kind === "puzzle" ? { game: "tournament", item: "puzzle", answer: puzzlePosition(item.puzzle).answerUci, orientation: item.puzzle.toMove } : { game: "tournament", item: "drill", orientation: item.drill.playerColor };
  return (
    <WarmupShell
      title="Tournament Warm-up"
      icon={Zap}
      accent="gold"
      clock={clock}
      score={score}
      scoreIcon={Trophy}
      finished={clock.over}
      stars={score >= 8 ? 3 : score >= 4 ? 2 : score >= 1 ? 1 : 0}
      busy={busy}
      onExit={onExit}
      onNext={onExit}
      attrs={attrs}
    >
      {item.kind === "puzzle" ? (
        <PuzzleBoard key={`p${index}`} puzzle={item.puzzle} prompt={index === 0 ? undefined : WARMUP.free.prompt} locked={clock.over} onSolved={() => next(true)} />
      ) : (
        <DrillBoard key={`d${index}`} fen={item.drill.fen} playerColor={item.drill.playerColor} node={findNode(item.drill.nodeId)?.node} locked={clock.over} onBusy={setBusy} onDone={next} />
      )}
    </WarmupShell>
  );
}
