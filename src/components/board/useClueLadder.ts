// The clue ladder for one-position boards (review drills, puzzles): the same two
// steps as the lesson controller. The idle timer runs only while the kid can move
// and the coach is quiet; it starts over after each clue.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { speak, useSpeaking } from "../../audio/VoiceCoach.ts";
import { clueShapes, type Clue, type ClueStep } from "../../game/clues.ts";
import type { DrawableShape, VoiceLine } from "../../plugins/types.ts";

export interface ClueLadderOptions {
  /** The position: the ladder starts over when it changes. */
  posKey: string;
  /** The kid can move now (timers only run then). */
  active: boolean;
  idleMs: number;
  stepMs: number;
  /** What to point at (called once per position). */
  find: () => Clue | null | Promise<Clue | null>;
  /** What the coach says at each step. */
  line: (step: 1 | 2) => VoiceLine;
  /** The position got its first clue. */
  onFirstClue?: () => void;
}

export interface ClueLadder {
  step: ClueStep;
  shapes: DrawableShape[];
  /** Climb to `to` now. `force` skips the "kid can move" check (right after a rewind). */
  raise: (to: ClueStep, force?: boolean) => void;
  /** The lightbulb: one step up. */
  tap: () => void;
}

interface LadderState {
  key: string;
  step: ClueStep;
  clue: Clue | null;
}

export function useClueLadder(o: ClueLadderOptions): ClueLadder {
  const [st, setSt] = useState<LadderState>({ key: o.posKey, step: 0, clue: null });
  const cur: LadderState = st.key === o.posKey ? st : { key: o.posKey, step: 0, clue: null };
  const speaking = useSpeaking();
  const latest = useRef({ o, cur });
  useEffect(() => {
    latest.current = { o, cur };
  });
  const asking = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const raise = useCallback((to: ClueStep, force = false) => {
    void (async () => {
      const { o, cur } = latest.current;
      if ((!force && !o.active) || asking.current || cur.step >= to) return;
      const key = o.posKey;
      asking.current = true;
      const clue = cur.clue ?? (await o.find());
      asking.current = false;
      if (!alive.current || !clue || latest.current.o.posKey !== key) return;
      setSt({ key, step: to, clue });
      if (cur.step === 0) o.onFirstClue?.();
      void speak(o.line(to === 1 ? 1 : 2));
    })();
  }, []);

  const tap = useCallback(() => {
    const { cur } = latest.current;
    if (cur.step < 2) raise((cur.step + 1) as ClueStep);
  }, [raise]);

  const step = cur.step;
  useEffect(() => {
    if (!o.active || speaking || step >= 2) return;
    const t = setTimeout(() => raise((step + 1) as ClueStep), step === 0 ? o.idleMs : o.stepMs);
    return () => clearTimeout(t);
  }, [o.active, o.posKey, o.idleMs, o.stepMs, speaking, step, raise]);

  const clue = cur.clue;
  const shapes = useMemo(() => clueShapes(clue, step), [clue, step]);
  return { step, shapes, raise, tap };
}
