// Opens one warm-up by id.

import type { VoiceLine } from "../../plugins/types.ts";
import type { WarmupId } from "../../warmups/schedule.ts";
import { HungryHorse } from "./HungryHorse.tsx";
import { PawnGame } from "./PawnGame.tsx";
import { PuzzleHunt } from "./PuzzleHunt.tsx";

export function WarmupRunner({ id, lead, onDone, onExit }: { id: WarmupId; lead?: VoiceLine; onDone: (score: number) => void; onExit: () => void }) {
  switch (id) {
    case "free-piece":
      return <PuzzleHunt kind="free-piece" lead={lead} onDone={onDone} onExit={onExit} />;
    case "mate-in-one":
      return <PuzzleHunt kind="mate-in-one" lead={lead} onDone={onDone} onExit={onExit} />;
    case "hungry-horse":
      return <HungryHorse lead={lead} onDone={onDone} onExit={onExit} />;
    case "pawn-game":
      return <PawnGame lead={lead} onDone={onDone} onExit={onExit} />;
  }
}
