// Player crests. The youngest players can't read yet, so the picture and its colour
// are how they find themselves. Lucide icons stand in until the generated crest art exists
// (SPEC §8: every image has an inline fallback).

import { Bird, Cat, Dog, Fish, Rabbit, Rocket, Turtle, Zap, type LucideIcon } from "lucide-react";
import { CREST_IDS } from "../../store/useProfileStore.ts";

export type CrestId = (typeof CREST_IDS)[number];

interface CrestLook {
  icon: LucideIcon;
  /** Tailwind background for the badge. */
  bg: string;
  /** Shown to parents in the picker. */
  label: string;
}

export const CRESTS: Record<CrestId, CrestLook> = {
  rocket: { icon: Rocket, bg: "bg-blue-500", label: "Rocket" },
  cat: { icon: Cat, bg: "bg-amber-500", label: "Cat" },
  turtle: { icon: Turtle, bg: "bg-emerald-500", label: "Turtle" },
  rabbit: { icon: Rabbit, bg: "bg-pink-500", label: "Rabbit" },
  bird: { icon: Bird, bg: "bg-sky-500", label: "Bird" },
  fish: { icon: Fish, bg: "bg-cyan-600", label: "Fish" },
  zap: { icon: Zap, bg: "bg-yellow-500", label: "Lightning" },
  dog: { icon: Dog, bg: "bg-orange-600", label: "Dog" },
};

export function crestLook(id: string): CrestLook {
  return CRESTS[id as CrestId] ?? CRESTS.rocket;
}
