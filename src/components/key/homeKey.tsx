// The key for the home screen.

import { ChessKing, Crown, Lock, Play, Star, Swords, Zap } from "lucide-react";
import { BeltKnot } from "../belts/BeltKnot.tsx";
import type { KeyGroup } from "./KeySheet.tsx";

export function homeKey(): KeyGroup[] {
  return [
    {
      title: "Lessons",
      items: [
        { icon: <span className="text-xl font-black">1</span>, name: "A numbered square", text: "One lesson. Tap it to play. The one with the glowing edge is next." },
        { icon: <Swords size={24} />, name: "Crossed swords", text: "A boss lesson: a short recap, then a practice game that uses the lessons before it." },
        { icon: <Lock size={22} />, name: "A lock on a square", text: "Not open yet. Finish the lesson before it." },
        { icon: <Star size={22} className="fill-amber-400 text-amber-400" />, name: "Stars under a lesson", text: "Your best boss game there, out of three." },
        { icon: <Crown size={22} className="fill-current text-amber-300" />, name: "Crown", text: "Bronze: you finished the lesson. Silver: two stars or more. Gold: three stars against the toughest bot." },
        { icon: <span className="flex h-2 w-8 overflow-hidden rounded-full bg-black/60"><span className="w-1/2 bg-emerald-400" /></span>, name: "Bar and count", text: "How many of an opening's lessons you have finished." },
        { icon: <Zap size={24} />, name: "Tactics", text: "Two-move tricks that win pieces, from your openings. Three stars: five of six right first time." },
        { icon: <ChessKing size={24} />, name: "Finish the Game", text: "How to checkmate when you are far ahead. Its stars: checkmate, nothing taken back, no clues." },
        { icon: <span className="h-4 w-4 rounded-full bg-white" />, name: "White or black dot", text: "The colour you play in that opening." },
      ],
    },
    {
      title: "The top row",
      items: [
        { icon: <BeltKnot belt="yellow" size={34} />, name: "Belt", text: "Your rank, from white to black. Tap it to see what the next belt needs." },
        { icon: <Star size={22} className="fill-amber-400 text-amber-400" />, name: "Star and number", text: "Points. Every good move in a lesson earns some." },
        { icon: <Play size={22} className="fill-current" />, name: "Play today", text: "A short daily session: a warm-up, a review of old positions, then a lesson from the opening you pick, Tactics or Finish the Game." },
        { icon: <Lock size={22} />, name: "Settings", text: "For grown-ups: players, levels, which openings show, backup and updates." },
      ],
    },
  ];
}
