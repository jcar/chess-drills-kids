// The lightbulb: one tap climbs the clue ladder one step (the piece glows, then
// the move). It pulses when a clue is waiting for a tap (boss games at Club level).

import { Lightbulb } from "lucide-react";
import { useContext } from "react";
import { createPortal } from "react-dom";
import type { ClueStep } from "../../game/clues.ts";
import { IconButton } from "../IconButton.tsx";
import { ClueSlot } from "./clueSlot.ts";

export interface ClueButtonProps {
  step: ClueStep;
  /** The player may ask now (their turn, nothing else going on). */
  ready: boolean;
  pulse?: boolean;
  onTap: () => void;
  className?: string;
}

export function ClueButton({ step, ready, pulse, onTap, className = "" }: ClueButtonProps) {
  const on = ready && step < 2;
  return (
    <IconButton
      icon={Lightbulb}
      label="Clue"
      name="clue"
      onClick={onTap}
      disabled={!on}
      look={on ? "bg-amber-500 text-slate-900" : "bg-slate-700 text-slate-400"}
      className={`${on && pulse ? "animate-pulse ring-4 ring-amber-300" : ""} ${className}`}
      iconClass={step > 0 ? "fill-amber-200" : ""}
      testId="clue-button"
      attrs={{ "data-pulse": on && pulse ? "1" : "0" }}
    />
  );
}

/** For boards inside a WarmupShell: the button goes in the shell's top row. */
export function ShellClueButton(props: ClueButtonProps) {
  const slot = useContext(ClueSlot);
  return slot ? createPortal(<ClueButton {...props} />, slot) : null;
}
