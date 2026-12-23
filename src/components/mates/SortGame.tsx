// Checkmate, stalemate or just check? Three examples with the squares around the king
// marked (red = guarded, green = safe), then eight to sort by tapping a big answer.

import { Crown, Equal, Footprints, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { sfx } from "../../audio/SoundEngine.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { rngFromUrl } from "../../game/rng.ts";
import { MATES } from "../../lines/mates.ts";
import { inCheck, place, sqName, toFen, type Pos } from "../../mates/board.ts";
import { around, sortRound, type Verdict } from "../../mates/lessons.ts";
import type { DrawableShape, VoiceLine } from "../../plugins/types.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NO_DESTS = new Map();
const NONE: DrawableShape[] = [];

const ANSWERS: { id: Verdict; label: string; icon: LucideIcon; look: string; is: VoiceLine; yes: VoiceLine }[] = [
  { id: "mate", label: "Checkmate", icon: Crown, look: "bg-amber-500 text-slate-900", is: MATES.isMate, yes: MATES.yesMate },
  { id: "stalemate", label: "Stalemate", icon: Equal, look: "bg-slate-600", is: MATES.isStalemate, yes: MATES.yesStalemate },
  { id: "check", label: "Just check", icon: Footprints, look: "bg-emerald-600", is: MATES.isCheck, yes: MATES.yesCheck },
];

/** The same pieces three times, so the difference is easy to see. */
const EXAMPLES: Record<Verdict, Pos> = { mate: place("Kg6 Qg7 kg8"), stalemate: place("Kf7 Qg6 kh8"), check: place("Kf5 Qg6 kg8") };

const marksFor = (p: Pos): DrawableShape[] => {
  const a = around(p);
  return [...a.guarded.map((s) => ({ orig: sqName(s), brush: "crimson" as const })), ...a.safe.map((s) => ({ orig: sqName(s), brush: "emerald" as const }))];
};

export interface SortGameProps {
  /** Where the answer buttons go (the side panel). */
  panel: HTMLElement | null;
  onProgress: (asked: number, right: number) => void;
  onDone: (right: number) => void;
}

export function SortGame({ panel, onProgress, onDone }: SortGameProps) {
  const [round] = useState(() => sortRound(rngFromUrl() ?? Math.random));
  const [example, setExample] = useState<Verdict | null>("mate");
  const [index, setIndex] = useState(0);
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<Verdict[]>([]);
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    void (async () => {
      await speak([MATES.sortIntro, MATES.marks]);
      for (const a of ANSWERS) {
        if (!alive.current) return;
        setExample(a.id);
        await Promise.all([speak(a.is), pause(2600)]);
        await pause(400);
      }
      if (!alive.current) return;
      setExample(null);
      void speak(MATES.ask);
    })();
    return () => {
      alive.current = false;
    };
  }, []);

  const q = round[index];
  const p = example ? EXAMPLES[example] : q.p;
  const answer = async (id: Verdict) => {
    if (busy || example) return;
    setReveal(true);
    if (id !== q.answer) {
      sfx.retry();
      setMissed((m) => [...m, id]);
      void speak(MATES.lookAgain);
      return;
    }
    setBusy(true);
    sfx.chime(3);
    const score = right + Number(!missed.length);
    setRight(score);
    onProgress(index + 1, score);
    const a = ANSWERS.find((x) => x.id === id)!;
    await Promise.all([speak(missed.length ? a.is : a.yes), pause(1400)]);
    if (!alive.current) return;
    if (index + 1 === round.length) return onDone(score);
    setIndex(index + 1);
    setMissed([]);
    setReveal(false);
    setBusy(false);
  };

  return (
    <div className="contents" data-testid="sort-game" data-index={example ? -1 : index} data-answer={q.answer} data-ready={!example && !busy ? "1" : "0"}>
      <ChessgroundBoard fen={toFen(p, "b")} orientation="w" turnColor="b" movableColor={null} dests={NO_DESTS} check={inCheck(p)} shapes={example || reveal ? marksFor(p) : NONE} />
      {panel &&
        createPortal(
          <div className="grid grid-cols-3 gap-2 landscape:grid-cols-1">
            {ANSWERS.map((a) => (
              <button
                key={a.id}
                className={`btn flex flex-col items-center justify-center gap-1 py-2 text-lg landscape:flex-row landscape:justify-start landscape:gap-4 landscape:px-5 landscape:py-4 landscape:text-xl ${a.look} ${example === a.id ? "ring-4 ring-white" : ""}`}
                disabled={!!example || busy || missed.includes(a.id)}
                onClick={() => void answer(a.id)}
              >
                <a.icon size={32} /> {a.label}
              </button>
            ))}
          </div>,
          panel,
        )}
    </div>
  );
}
