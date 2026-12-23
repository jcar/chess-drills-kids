// What the coach says in "Finish the Game" (src/mates/). Same rules as core.ts: ≤ 14 words,
// no notation or square names, original wording, one recorded clip each.

import type { VoiceLine } from "../plugins/types.ts";

const line = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `mates.${voiceId}`, voiceText });

export const MATES = {
  title: line("title", "You're winning! Now learn how to finish the game."),
  // Checkmate or stalemate?
  sortIntro: line("sort.intro", "Is it checkmate, stalemate, or just check? Let's find out!"),
  marks: line("sort.marks", "Red squares are guarded. Green squares are safe for the king."),
  isMate: line("sort.mate", "Checkmate! The king is attacked, and it has nowhere to go."),
  isStalemate: line("sort.stalemate", "Stalemate! The king isn't attacked, but it can't move. That's a draw!"),
  isCheck: line("sort.check", "Just check. The king is attacked, but it can still get away."),
  ask: line("sort.ask", "Your turn! What is it? Tap the answer."),
  yesMate: line("sort.yes-mate", "Yes! Checkmate wins the game!"),
  yesStalemate: line("sort.yes-stalemate", "Yes! Stalemate. Nobody wins."),
  yesCheck: line("sort.yes-check", "Yes! Just check. That king can run."),
  lookAgain: line("sort.look-again", "Not quite. Look at the squares around the king."),
  finish: line("sort.finish", "Now you do it. Find the checkmate, and don't stalemate!"),
  // The ladder.
  watchRooks: line("watch.rooks", "Two rooks climb a ladder. One guards, and the other gives check."),
  watchQueenRook: line("watch.queen-rook", "A queen and a rook can climb the ladder too. Watch!"),
  ladderGuard: line("why.ladder-guard", "This one guards a whole line, so their king can't cross it."),
  ladderCheck: line("why.ladder-check", "It's check! Their king has to step back toward the edge."),
  ladderSlide: line("why.ladder-slide", "Their king is too close. Slide far away to stay safe!"),
  // The box.
  watchQueen: line("watch.queen", "Put their king in a box, and make the box smaller. Watch!"),
  watchRook: line("watch.rook", "One rook makes a box too. Your king has to help more."),
  smaller: line("why.smaller", "This makes the box around their king smaller."),
  hold: line("why.hold", "This keeps the box just as small, and their king has to move."),
  kingHelps: line("why.king-helps", "Your king walks closer to help. You can't mate without it!"),
  smallEnough: line("why.small-enough", "The box is small enough. Any smaller could be stalemate! Bring your king."),
  bigger: line("bigger", "Their box got bigger. Try to keep it small."),
  // Every lesson.
  build: line("build", "Your turn. Follow the arrows to checkmate!"),
  solo: line("solo", "Now win it all by yourself!"),
  boss: line("boss", "Boss time! Win three endings, all by yourself."),
  another: line("another", "Here comes the next one!"),
  stalemate: line("stalemate", "That's stalemate, a draw! Take it back and leave their king a move."),
  hangs: line("hangs", "Careful! Their king can take that. Put it somewhere safe."),
  won: [line("won.1", "Checkmate! You finished the game!"), line("won.2", "Checkmate! That's how you win it!")],
  fifty: line("fifty", "Fifty moves! In a real game that's a draw. Let's start over."),
} as const;

export const MATE_LINES: VoiceLine[] = Object.values(MATES).flat() as VoiceLine[];
