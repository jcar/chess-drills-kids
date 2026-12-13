// What the coach says in the warm-ups, the Shield Check review and the daily
// session. Same rules as core.ts: ≤ 14 words, plain spoken English for a
// five-year-old, no notation or square names (arrows on the board show where),
// original wording. Each line gets a recorded clip before release.

import type { VoiceLine } from "../plugins/types.ts";

const line = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId, voiceText });

export const WARMUP = {
  timeUp: line("warmup.time-up", "Time's up! Great warm-up!"),
  pawn: {
    intro: line("warmup.pawn.intro", "Pawn race! Get one pawn all the way across to win."),
    rules: line("warmup.pawn.rules", "Pawns walk straight ahead, and they capture on a slant."),
    won: line("warmup.pawn.won", "Your pawn made it across! You win!"),
    wonAll: line("warmup.pawn.won-all", "You captured every pawn! You win!"),
    lost: line("warmup.pawn.lost", "They got across this time. Let's race again!"),
    lostAll: line("warmup.pawn.lost-all", "They captured all your pawns. Let's race again!"),
    stuck: line("warmup.pawn.stuck", "Nobody can move! Whoever has more pawns wins."),
    again: line("warmup.pawn.again", "New race! Your turn."),
    theirTurn: line("warmup.pawn.their-turn", "New race! This time they go first."),
  },
  horse: {
    intro: line("warmup.horse.intro", "Hungry Horse! Jump your knight to eat every snack."),
    fewest: line("warmup.horse.fewest", "Eat them all in as few jumps as you can!"),
    yum: [line("warmup.horse.yum.1", "Yum!"), line("warmup.horse.yum.2", "Crunch! Tasty!"), line("warmup.horse.yum.3", "Munch munch!")],
    perfect: line("warmup.horse.perfect", "Perfect! You found the shortest path!"),
    done: line("warmup.horse.done", "All eaten! Can you find a shorter path next time?"),
    next: line("warmup.horse.next", "Next level! The horse is hungry again."),
  },
  free: {
    intro: line("warmup.free.intro", "Free piece hunt! Something is unguarded. Find it and take it!"),
    prompt: line("warmup.free.prompt", "Something's free! Can you find it?"),
    right: [line("warmup.free.right.1", "Yum! A free piece! Great eyes!"), line("warmup.free.right.2", "Got it! Nobody was guarding that one."), line("warmup.free.right.3", "Free piece captured! Sharp looking!")],
    wrong: line("warmup.free.wrong", "Not that one. Which piece has no guard?"),
    hint: line("warmup.free.hint", "Look at the glowing piece. Can you capture it?"),
    show: line("warmup.free.show", "Follow the arrow and grab it!"),
  },
  mate: {
    intro: line("warmup.mate.intro", "Mate in one! One move wins the whole game."),
    prompt: line("warmup.mate.prompt", "Find the checkmate!"),
    right: [line("warmup.mate.right.1", "Checkmate! The king has nowhere to go!"), line("warmup.mate.right.2", "Checkmate! That is how you win a game!")],
    wrong: line("warmup.mate.wrong", "Close! Find a check the king can't escape."),
    hint: line("warmup.mate.hint", "Look at the glowing piece. It can deliver checkmate."),
    show: line("warmup.mate.show", "Follow the arrow for checkmate!"),
  },
} as const;

export const REVIEW = {
  intro: line("review.intro", "Shield check! Let's remember positions from before."),
  prompt: line("review.prompt", "Your move. Find a strong one!"),
  right: [line("review.right.1", "Shield up! You remembered!"), line("review.right.2", "Strong move! Your shield holds!")],
  notQuite: line("review.not-quite", "Not quite. Let's look together."),
  show: line("review.show", "Here's the strong move. Now you play it!"),
  done: line("review.done", "Shield check done! Your chess brain is getting stronger."),
} as const;

export const SESSION = {
  start: line("session.start", "Let's play! First, a quick warm-up."),
  pickWorld: line("session.pick-world", "Lesson time! Tap a big picture to pick your world."),
  done: line("session.done", "Great practice today! See you next time!"),
  tournament: line("session.tournament", "Tournament warm-up! Find free pieces and remember your plans."),
  tournamentDone: line("session.tournament-done", "You're warmed up! Go play great chess!"),
} as const;

const flat = (o: object): VoiceLine[] =>
  Object.values(o).flatMap((v) => (Array.isArray(v) ? (v as VoiceLine[]) : "voiceId" in v ? [v as VoiceLine] : flat(v)));

export const WARMUP_LINES: VoiceLine[] = [...flat(WARMUP), ...flat(REVIEW), ...flat(SESSION)];
