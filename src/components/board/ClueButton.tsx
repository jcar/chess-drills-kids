// The lightbulb: one tap climbs the clue ladder one step (the piece glows, then
// the move). It pulses when a clue is waiting for a tap (boss games at Club level).

import { Lightbulb } from "lucide-react";
import { useContext } from "react";
import { createPortal } from "react-dom";
import type { ClueStep } from "../../game/clues.ts";
import { ClueSlot } from "./clueSlot.ts";

export interface ClueButtonProps {
  step: ClueStep;
  /** The player may ask now (their turn, nothing else going on). */
  ready: boolean;
  pulse?: boolean;
  onTap: () => void;
}

export function ClueButton({ step, ready, pulse, onTap }: ClueButtonProps) {
  const on = ready && step < 2;
  return (
    <button
      className={`btn grid h-[60px] w-[60px] shrink-0 place-items-center ${on ? "bg-amber-500 text-slate-900" : "bg-slate-700 text-slate-400"} ${on && pulse ? "animate-pulse ring-4 ring-amber-300" : ""}`}
      onClick={onTap}
      disabled={!on}
      aria-label="clue"
      data-testid="clue-button"
      data-pulse={on && pulse ? "1" : "0"}
    >
      <Lightbulb size={30} className={step > 0 ? "fill-amber-200" : ""} />
    </button>
  );
}

/** For boards inside a WarmupShell: the button goes in the shell's top row. */
export function ShellClueButton(props: ClueButtonProps) {
  const slot = useContext(ClueSlot);
  return slot ? createPortal(<ClueButton {...props} />, slot) : null;
}
