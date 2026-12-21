// Hungry Horse: jump the knight onto every snack in as few jumps as possible.
// Levels get harder (more snacks, longer paths); a short path moves the player up,
// and each player's level is remembered.
// If the player wanders (two jumps over the best), an arrow shows a good next jump.

import type { Square } from "chess.js";
import { Carrot, ChessKnight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { speak } from "../../audio/VoiceCoach.ts";
import { sfx } from "../../audio/SoundEngine.ts";
import type { DrawableShape } from "../../plugins/types.ts";
import { WARMUP } from "../../lines/warmups.ts";
import { rngFromUrl } from "../../game/rng.ts";
import { addXp, useActiveProfile } from "../../store/useProfileStore.ts";
import { useLocalStore } from "../../store/localStore.ts";
import { horseFen, horseStars, knightJumps, makeHorseLayout, nextJumpToward, type HorseLayout } from "../../warmups/hungryHorse.ts";
import { WARMUP_MS, warmupStars } from "../../warmups/schedule.ts";
import { playerWarmups, updatePlayerWarmups, warmupStore } from "../../warmups/store.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import type { WarmupGameProps } from "./PuzzleHunt.tsx";
import { useClock } from "./useClock.ts";
import { WarmupShell } from "./WarmupShell.tsx";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
let yumIndex = 0;

export function HungryHorse({ lead, onDone, onExit }: WarmupGameProps) {
  const profile = useActiveProfile();
  const startLevel = playerWarmups(useLocalStore(warmupStore), profile.id).horseLevel;
  const [rng] = useState(() => rngFromUrl() ?? Math.random);
  const [layout, setLayout] = useState<HorseLayout>(() => makeHorseLayout(startLevel, rng));
  const [knight, setKnight] = useState<Square>(layout.knight);
  const [snacks, setSnacks] = useState<Square[]>(layout.snacks);
  const [jumps, setJumps] = useState(0);
  const [cleared, setCleared] = useState(false);
  const [score, setScore] = useState(0);
  const clock = useClock(WARMUP_MS);
  const alive = useRef(true);

  const leadLine = useRef(lead);
  useEffect(() => {
    alive.current = true;
    void speak([...(leadLine.current ? [leadLine.current] : []), WARMUP.horse.intro, WARMUP.horse.fewest]);
    return () => {
      alive.current = false;
    };
  }, []); // Spoken once, when the game opens.
  useEffect(() => {
    if (clock.over) void speak(WARMUP.timeUp);
  }, [clock.over]);

  const fen = horseFen(knight, snacks);
  const dests = useMemo(() => new Map<Square, Square[]>([[knight, knightJumps(knight)]]), [knight]);
  const shapes = useMemo<DrawableShape[]>(() => {
    if (cleared || jumps < layout.best + 2) return [];
    const next = nextJumpToward(knight, snacks);
    return next ? [{ orig: knight, dest: next, brush: "emerald" }] : [];
  }, [cleared, jumps, layout.best, knight, snacks]);

  const onMove = async (from: Square, to: Square) => {
    if (cleared || clock.over || from !== knight) return;
    const left = snacks.filter((s) => s !== to);
    const n = jumps + 1;
    setKnight(to);
    setJumps(n);
    if (left.length === snacks.length) {
      sfx.move();
      return;
    }
    setSnacks(left);
    sfx.capture();
    if (left.length) {
      void speak(WARMUP.horse.yum[yumIndex++ % WARMUP.horse.yum.length]);
      return;
    }
    // All eaten.
    setCleared(true);
    const stars = horseStars(n, layout.best);
    sfx.chime(stars + 2);
    setScore((s) => s + 1);
    addXp(stars === 3 ? 3 : 2);
    // Up a level for a short path (≤ two extra jumps); otherwise a new layout at the same level.
    const nextLevel = stars >= 2 ? layout.level + 1 : layout.level;
    updatePlayerWarmups(profile.id, (k) => ({ ...k, horseLevel: Math.max(k.horseLevel, nextLevel) }));
    await speak(stars === 3 ? WARMUP.horse.perfect : WARMUP.horse.done);
    await pause(300);
    if (!alive.current) return;
    const next = makeHorseLayout(nextLevel, rng);
    setLayout(next);
    setKnight(next.knight);
    setSnacks(next.snacks);
    setJumps(0);
    setCleared(false);
    void speak(WARMUP.horse.next);
  };

  return (
    <WarmupShell
      title="Hungry Horse"
      icon={ChessKnight}
      accent="gold"
      clock={clock}
      score={score}
      scoreIcon={Carrot}
      finished={clock.over}
      stars={warmupStars("hungry-horse", score)}
      onExit={onExit}
      onNext={() => onDone(score)}
      attrs={{ game: "hungry-horse", level: layout.level, knight, snacks: snacks.join(" "), jumps, best: layout.best }}
      panel={
        <div className="flex items-center justify-center gap-2 rounded-2xl bg-panel/60 px-4 py-2" aria-label={`${snacks.length} snacks left`}>
          {snacks.map((s) => (
            <Carrot key={s} size={30} className="text-amber-400" />
          ))}
          {!snacks.length && <Carrot size={30} className="text-slate-600" />}
        </div>
      }
    >
      <ChessgroundBoard fen={fen} orientation="w" turnColor="w" movableColor={cleared || clock.over ? null : "w"} dests={dests} shapes={shapes} onMove={(f, t) => void onMove(f, t)} />
    </WarmupShell>
  );
}
