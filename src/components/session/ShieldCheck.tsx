// Shield Check: today's due review cards (src/store/review.ts), one at a time,
// graded live. Good → the card comes back later; Again → it comes back tomorrow.

import { Shield, ShieldCheck as ShieldIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { speak } from "../../audio/VoiceCoach.ts";
import { getEngine } from "../../engine/StockfishWorkerClient.ts";
import { REVIEW } from "../../lines/warmups.ts";
import { findNode } from "../../plugins/registry.ts";
import { saveReview } from "../../store/review.ts";
import { addXp, type ReviewCard } from "../../store/useProfileStore.ts";
import { WarmupShell } from "../warmups/WarmupShell.tsx";
import { DrillBoard, type DrillDoneInfo } from "./DrillBoard.tsx";

export function ShieldCheck({ cards, profileId, onDone, onExit }: { cards: ReviewCard[]; profileId: string; onDone: (good: number) => void; onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [busy, setBusy] = useState(false);
  const finished = index >= cards.length;
  const card = cards[Math.min(index, cards.length - 1)];
  const good = results.filter(Boolean).length;

  useEffect(() => {
    void getEngine().warmUp();
    void speak([REVIEW.intro, REVIEW.prompt]);
  }, []);
  useEffect(() => {
    if (finished) void speak(REVIEW.done);
  }, [finished]);

  // A solve that needed a clue isn't Good yet: the card comes back sooner.
  const done = (sound: boolean, info: DrillDoneInfo) => {
    const ok = sound && !info.clued;
    saveReview(profileId, card, ok);
    addXp(ok ? 5 : 1);
    setResults((r) => [...r, ok]);
    setIndex((i) => i + 1);
    if (index + 1 < cards.length) void speak(REVIEW.prompt);
  };

  return (
    <WarmupShell
      testId="shield-check"
      title="Shield Check"
      icon={ShieldIcon}
      accent="sapphire"
      score={good}
      scoreIcon={Shield}
      finished={finished}
      stars={!cards.length ? 3 : Math.round((3 * good) / cards.length)}
      busy={busy}
      onExit={onExit}
      onNext={() => onDone(good)}
      attrs={{ card: card?.id ?? "", index }}
      panel={
        <div className="flex justify-center gap-2" aria-label="review progress">
          {cards.map((c, i) => (
            <Shield
              key={c.id}
              size={40}
              className={i < results.length ? (results[i] ? "fill-blue-400 text-blue-300" : "fill-slate-600 text-slate-400") : i === index ? "text-white" : "text-slate-600"}
            />
          ))}
        </div>
      }
    >
      {card && (
        <DrillBoard
          key={`${card.id}-${index}`}
          fen={card.fen}
          kidColor={card.kidColor}
          node={card.source === "drill" ? findNode(card.nodeId)?.node : undefined}
          locked={finished}
          onBusy={setBusy}
          onDone={done}
        />
      )}
    </WarmupShell>
  );
}
