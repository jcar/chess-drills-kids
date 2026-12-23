// What the coach says about growing: belts, clues when stuck, the no-clue
// challenge and "you used to miss this" (SPEC §12, round 3). Same rules as
// core.ts: ≤ 14 words, plain spoken English for a five-year-old, no notation,
// original wording. Each line gets a recorded clip before release.

import type { BeltId, GoalKind } from "../game/belts.ts";
import type { VoiceLine } from "../plugins/types.ts";

const line = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId, voiceText });

export const BELT_LINES: Record<Exclude<BeltId, "white">, VoiceLine> = {
  yellow: line("belt.yellow", "Yellow belt! You spot danger and grab free pieces!"),
  orange: line("belt.orange", "Orange belt! You can find checkmates now!"),
  green: line("belt.green", "Green belt! You beat a mistake you used to make!"),
  blue: line("belt.blue", "Blue belt! You won a boss game all by yourself!"),
  purple: line("belt.purple", "Purple belt! Your plan is getting really strong!"),
  brown: line("belt.brown", "Brown belt! You beat two big bosses!"),
  black: line("belt.black", "Black belt! You are a real opening master!"),
};

/** Read aloud when a goal picture is tapped on the belt screen. */
export const GOAL_LINES: Record<GoalKind, VoiceLine> = {
  lessons: line("goal.lessons", "Finish lessons on the map."),
  threats: line("goal.threats", "Spot pieces that are in danger."),
  free: line("goal.free", "Grab pieces that are free."),
  mates: line("goal.mates", "Find checkmates."),
  cleanBoss: line("goal.clean-boss", "Win a boss game without losing a piece."),
  soloBoss: line("goal.solo-boss", "Win a boss game with no clues."),
  realBoard: line("goal.real-board", "Set up your plan on a real board."),
  comebacks: line("goal.comebacks", "Beat a mistake you used to make."),
  bossCrowns: line("goal.boss-crowns", "Beat a world boss and win a silver crown."),
  goldCrowns: line("goal.gold-crowns", "Win gold crowns on two different bosses."),
  playDays: line("goal.play-days", "Come play on lots of different days."),
};

export const PROGRESS = {
  ceremony: line("belt.ceremony", "Something special happened. Come see!"),
  beltScreen: line("belt.screen", "Here's what you need for your next belt."),
  goalDone: line("belt.goal-done", "You already did this one!"),
  /** Clue, step one: the piece glows. */
  clue1: [line("clue.piece", "Here's a clue. Look at this piece!"), line("clue.piece-2", "Psst! This piece wants to move.")],
  /** Clue, step two: the whole move is drawn. */
  clue2: [line("clue.move", "Let me show you. Try this move!"), line("clue.move-2", "Follow the arrow. You've got this!")],
  soloChallenge: line("solo.challenge", "Challenge! Can you win this one with no clues?"),
  soloWin: line("solo.win", "No clues at all! You did that all by yourself!"),
  /** The look-back after a boss game. */
  lookBack: {
    invite: line("look-back.invite", "Let's look back at your game. Tap the purple button!"),
    slip: line("look-back.slip", "Look at this move. There was a stronger one!"),
    tryIt: line("look-back.try", "Your turn. Can you find a better move?"),
    right: [line("look-back.right", "You found it! That move is much stronger!"), line("look-back.right-2", "Yes! Now you know what to play here!")],
    best: line("look-back.best", "No big mistakes! Look, this was your best move!"),
    plan: line("look-back.plan", "One star is for the plan. Build the whole setup next time!"),
    done: line("look-back.done", "Looking back makes you stronger. Great job!"),
  },
  comebackIntro: line("comeback.intro", "Remember this one? It tricked you before. Try again!"),
  comebackWin: [line("comeback.win", "It used to trick you. Not anymore!"), line("comeback.win-2", "Look how much you've grown! You beat your old mistake!")],
};

export const PROGRESS_LINES: VoiceLine[] = [
  ...Object.values(BELT_LINES),
  ...Object.values(GOAL_LINES),
  PROGRESS.ceremony,
  PROGRESS.beltScreen,
  PROGRESS.goalDone,
  ...PROGRESS.clue1,
  ...PROGRESS.clue2,
  PROGRESS.soloChallenge,
  PROGRESS.soloWin,
  PROGRESS.comebackIntro,
  ...PROGRESS.comebackWin,
  ...Object.values(PROGRESS.lookBack).flat(),
];
