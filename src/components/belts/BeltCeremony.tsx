// The one big ceremony in the app: a new belt. The screen dims, Knight-Bot
// appears wearing it, the coach names it. Kept rare on purpose, so it matters.
import confetti from "canvas-confetti";
import { useEffect, useState } from "react";
import { speak } from "../../audio/VoiceCoach.ts";
import { sfx } from "../../audio/SoundEngine.ts";
import { BELTS, type BeltId } from "../../game/belts.ts";
import { BELT_LINES, PROGRESS } from "../../lines/progress.ts";
import { ArtImage } from "../ArtImage.tsx";
import { BeltKnot } from "./BeltKnot.tsx";

export function BeltCeremony({ belt, onDone }: { belt: BeltId; onDone: () => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let alive = true;
    void (async () => {
      await speak(PROGRESS.ceremony);
      if (!alive) return;
      setShown(true);
      sfx.fanfare();
      const color = BELTS.find((b) => b.id === belt)?.color ?? "#fbbf24";
      void confetti({ particleCount: 160, spread: 90, origin: { y: 0.55 }, colors: [color, "#fbbf24", "#ffffff"] });
      if (belt !== "white") await speak(BELT_LINES[belt]);
    })();
    return () => {
      alive = false;
    };
  }, [belt]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/90 p-6" role="dialog" aria-label={`new ${belt} belt`} data-testid="belt-ceremony">
      <div className="flex flex-col items-center gap-6">
        <div className={`transition-all duration-700 ${shown ? "scale-100 opacity-100" : "scale-50 opacity-0"}`}>
          <ArtImage name={`coach.belt-${belt}`} size={320} className="drop-shadow-2xl" fallback={<BeltKnot belt={belt} size={200} />} />
        </div>
        <div className={`transition-opacity delay-300 duration-500 ${shown ? "opacity-100" : "opacity-0"}`}>
          <BeltKnot belt={belt} size={120} />
        </div>
        <button className="btn min-w-[220px] bg-amber-500 text-3xl text-slate-900" onClick={onDone} disabled={!shown} aria-label="yay">
          Yay!
        </button>
      </div>
    </div>
  );
}
