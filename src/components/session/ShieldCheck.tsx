// Shield Check: today's due review cards (src/store/review.ts), one at a time,
// graded live. Good → the card comes back later; Again → it comes back tomorrow.

import { Chess, type Square } from "chess.js";
import { History, Shield, ShieldCheck as ShieldIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { sfx } from "../../audio/SoundEngine.ts";
import { PROGRESS } from "../../lines/progress.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { getEngine } from "../../engine/StockfishWorkerClient.ts";
import { REVIEW } from "../../lines/warmups.ts";
import { findNode } from "../../plugins/registry.ts";
import { missedCardId, saveReview } from "../../store/review.ts";
import { addXp, recordComeback, type MissedPosition, type ReviewCard } from "../../store/useProfileStore.ts";
import { WarmupShell } from "../warmups/WarmupShell.tsx";
import { DrillBoard, type DrillDoneInfo } from "./DrillBoard.tsx";

/** The old wrong move, as from/to squares, to draw faded behind the new one. */
function ghostOf(m: MissedPosition): [Square, Square] | undefined {
  try {
    const mv = new Chess(m.fen).move(m.playedSan);
    return [mv.from, mv.to];
  } catch {
    return undefined;
  }
}

let winIndex = 0;

export function ShieldCheck({
  cards,
  profileId,
  comeback = null,
  onDone,
  onExit,
}: {
  cards: ReviewCard[];
  profileId: string;
  /** "You used to miss this": a missed position from a week or more ago (review.ts withComeback). */
  comeback?: MissedPosition | null;
  onDone: (good: number) => void;
  onExit: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [busy, setBusy] = useState(false);
  const finished = index >= cards.length;
  const card = cards[Math.min(index, cards.length - 1)];
  const good = results.filter(Boolean).length;
  const comebackId = comeback ? missedCardId(comeback.id) : null;
  const isComeback = (c?: ReviewCard) => !!c && c.id === comebackId;
  const ghost = useMemo(() => (comeback ? ghostOf(comeback) : undefined), [comeback]);
  const promptFor = (c?: ReviewCard) => (isComeback(c) ? PROGRESS.comebackIntro : REVIEW.prompt);

  useEffect(() => {
    void getEngine().warmUp();
    void speak([REVIEW.intro, promptFor(cards[0])]);
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (finished) void speak(REVIEW.done);
  }, [finished]);

  // A solve that needed a clue isn't Good yet: the card comes back sooner.
  const done = async (sound: boolean, info: DrillDoneInfo) => {
    const ok = sound && !info.clued;
    saveReview(profileId, card, ok);
    addXp(ok ? 5 : 1);
    // Beaten on the first try with no clue: the old mistake is really gone.
    if (isComeback(card) && comeback && ok && info.firstTry) {
      recordComeback(comeback.id);
      addXp(10);
      sfx.fanfare();
      await speak(PROGRESS.comebackWin[winIndex++ % PROGRESS.comebackWin.length]);
    }
    setResults((r) => [...r, ok]);
    setIndex((i) => i + 1);
    if (index + 1 < cards.length) void speak(promptFor(cards[index + 1]));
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
      {card && isComeback(card) && !finished && (
        <div className="mb-2 flex items-center justify-center gap-2 rounded-2xl bg-violet-700/80 px-4 py-2 text-xl font-black" role="status" data-testid="comeback-banner">
          <History size={28} /> Comeback!
        </div>
      )}
      {card && (
        <DrillBoard
          key={`${card.id}-${index}`}
          fen={card.fen}
          playerColor={card.playerColor}
          node={card.source === "drill" ? findNode(card.nodeId)?.node : undefined}
          locked={finished}
          context={card.context}
          onBusy={setBusy}
          ghost={isComeback(card) ? ghost : undefined}
          onDone={(sound, info) => void done(sound, info)}
        />
      )}
    </WarmupShell>
  );
}
