// What the coach says in "Tactics" (src/tactics/). Same rules as core.ts: ≤ 14 words, no
// notation or square names, original wording, one recorded clip each.

import type { VoiceLine } from "../plugins/types.ts";

const line = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `tactics.${voiceId}`, voiceText });

export const TACTICS = {
  title: line("title", "Tactics are tricks that win pieces. Let's learn three!"),
  /** Said over the example, once the trick is on the board. */
  is: {
    fork: line("is.fork", "A fork! One piece attacks two at once. They can't save both."),
    pin: line("is.pin", "A pin! This piece is stuck, because something bigger hides behind it."),
    skewer: line("is.skewer", "A skewer! The big piece has to move, and you take what's behind."),
  },
  watch: line("watch", "Watch this trick first. Then you try it."),
  find: {
    fork: line("find.fork", "Your turn. Find the fork! Attack two pieces at once."),
    pin: line("find.pin", "Your turn. Find the pin! Aim at a piece with something bigger behind."),
    skewer: line("find.skewer", "Your turn. Find the skewer! Attack a big piece with another behind it."),
  },
  boss: line("boss", "Tactics boss! Nobody tells you which trick it is."),
  another: line("another", "Here's another one!"),
  yes: {
    fork: line("yes.fork", "Fork! You're attacking two pieces at once!"),
    pin: line("yes.pin", "Pin! That piece is stuck!"),
    skewer: line("yes.skewer", "Skewer! You're attacking right through that piece!"),
  },
  take: line("take", "Now take what you won!"),
  takeBack: line("take-back", "They took your piece. Now take theirs!"),
  wrongTrick: line("wrong.trick", "Good try, but there's a trick here. Look again!"),
  wrongTake: line("wrong.take", "Not yet. First take what you won!"),
  hintTrick: line("hint.trick", "Look at the glowing piece. It can play the trick."),
  hintTake: line("hint.take", "Look at the glowing piece. It can take something big."),
  showTrick: line("show.trick", "Follow the arrow to play the trick!"),
  showTake: line("show.take", "Follow the arrow and take it!"),
  won: {
    q: line("won.queen", "You got their queen! What a trick!"),
    r: line("won.rook", "You got a rook! Great trick!"),
    minor: line("won.minor", "You got a piece! Nice trick!"),
  },
} as const;

export const TACTIC_LINES: VoiceLine[] = Object.values(TACTICS).flatMap((v) => ("voiceId" in v ? [v] : Object.values(v)));
