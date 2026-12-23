// The key for the lesson screen: every icon there, in words.

import { ArrowUpRight, Brain, CircleHelp, Eye, Flame, Hand, Lightbulb, Grid3x3, Medal, Play, Rewind, Sparkles, Star, Swords, Undo2, Volume1, Volume2, X } from "lucide-react";
import type { KeyGroup } from "./KeySheet.tsx";

const dot = (cls: string) => <span className={`h-5 w-5 rounded-full ${cls}`} />;
const arrow = (cls: string) => <ArrowUpRight size={26} strokeWidth={3.5} className={cls} />;

export function lessonKey(o: { takeBacks: number; touchMove: boolean; reads: boolean }): KeyGroup[] {
  return [
    {
      title: "The four steps of a lesson",
      items: [
        { icon: <Eye size={24} />, name: "Watch", text: "The coach plays the moves and says why. Nothing to do yet." },
        { icon: <Hand size={24} />, name: "Build", text: "You play the moves. An arrow shows each one." },
        { icon: <Brain size={24} />, name: "Remember", text: "You play them again from memory. No arrows this time." },
        { icon: <Swords size={24} />, name: "Boss", text: "A practice game against a bot. You get stars at the end." },
      ],
    },
    {
      title: "The buttons",
      items: [
        { icon: <Sparkles size={24} />, name: "Why?", text: "The coach says why the move on show is a good one. Lights up when there is a reason to give." },
        { icon: <Lightbulb size={24} />, name: "Clue", text: "Stuck? One tap lights up the piece to move. A second tap shows the move." },
        { icon: <Undo2 size={24} />, name: "Back", text: `Takes your last move back. Free while you practice. In a boss game it uses a take-back (you get ${o.takeBacks}).` },
        { icon: <Rewind size={24} />, name: "Look back", text: "After a boss game: see the moves that mattered most and try to find better ones." },
        { icon: <Grid3x3 size={24} />, name: "Real board", text: "After a boss game: set the lesson's position up on your own chess board, one move at a time." },
        { icon: <Play size={24} />, name: "Play on", text: "After a boss game: keep playing it to checkmate." },
        { icon: <Volume2 size={24} />, name: "Again", text: "The coach repeats what it just said." },
        { icon: <Volume1 size={24} />, name: "Sound", text: "Turns the coach's voice off or on." },
        { icon: <CircleHelp size={24} />, name: "Key", text: "This page." },
        { icon: <X size={24} />, name: "Exit", text: "Back to the home screen. The lesson starts over next time." },
      ],
    },
    {
      title: "On the board",
      items: [
        { icon: arrow("text-sky-400"), name: "Blue or green arrow", text: "The move the coach suggests. While you watch, it can also show what a piece aims at." },
        { icon: dot("bg-amber-400"), name: "Gold glow", text: "A clue: this is the piece to move, or the thing you missed." },
        { icon: dot("bg-emerald-400"), name: "Green square", text: "The move you just made was a good one." },
        { icon: arrow("text-rose-500"), name: "Red arrow", text: "Danger. Their piece attacks along this line." },
      ],
    },
    {
      title: "Scores",
      items: [
        { icon: <Flame size={24} className="text-amber-400" />, name: "Combo", text: "Two good moves in a row double your points. Three make it 3×, four make it 5×." },
        { icon: <Star size={24} className="fill-amber-400 text-amber-400" />, name: "Three stars", text: "Safe: you kept your pieces. Plan: you built the lesson's setup. Ready: an even game or better, with no big mistake." },
        { icon: <Medal size={24} className="text-amber-300" />, name: "Solo", text: "Two stars or more in a boss game without using a clue." },
        { icon: <span className="flex h-3 w-8 overflow-hidden rounded-full ring-1 ring-white/40"><span className="w-3/5 bg-slate-100" /><span className="flex-1 bg-slate-950" /></span>, name: "Who's ahead", text: "The bar in a boss game. The more of it is your colour, the better you stand." },
        ...(o.touchMove ? [{ icon: <Hand size={24} className="text-sky-300" />, name: "Touch-move", text: "In boss games the piece you touch first is the piece you move, like in a tournament." }] : []),
      ],
    },
    ...(o.reads
      ? []
      : [
          {
            title: "Want more detail?",
            items: [{ icon: <span className="text-lg font-black">Aa</span>, name: "Advanced level", text: "Shows the coach's words as text, the moves in notation and a note on each move. A grown-up sets it under the lock on the home screen." }],
          },
        ]),
  ];
}
