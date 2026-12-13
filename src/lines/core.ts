// Every core line the coach says (plugins add their own). Rules: ≤ 14 words,
// spoken English with no chess notation or square names (the kids can't read
// them; the board arrows show where), original wording. Each line gets a
// recorded clip; `npm run validate` fails if one is missing.

import type { VoiceLine } from "../plugins/types.ts";

const line = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `core.${voiceId}`, voiceText });

export const CORE = {
  great: [line("great.1", "Great move!"), line("great.2", "Yes! That's the plan!"), line("great.3", "Strong move! Keep going!")],
  gift: line("gift", "Sharp eyes! They left it unguarded, and you grabbed it!"),
  offPlan: line("off-plan", "Good chess move! Now try our plan move."),
  retry: line("retry", "Try again. You've got this!"),
  checkAbc: line("check-abc", "Check! Remember ABC: run away, block it, or capture!"),

  threatAsk: line("threat.ask", "Wait! What are they attacking? Tap it!"),
  threatRight: line("threat.right", "Yes! Now keep it safe."),
  threatWrong: line("threat.wrong", "Look again. Follow their arrow."),

  letsBuild: line("lets-build", "Your turn. Let's build it!"),
  bossIntro: line("boss.intro", "Boss time! Play eight strong moves."),
  bossMove8: line("boss.move8", "Eight moves done! Let's count your stars."),
  stars: [
    line("stars.0", "Good try! Let's practice and come back stronger."),
    line("stars.1", "One star! Keep practicing."),
    line("stars.2", "Two stars! Nice work!"),
    line("stars.3", "Three stars! Tournament ready!"),
  ],
  keepPlaying: line("keep-playing", "Let's keep playing. Go for checkmate!"),
  won: line("game.won", "Checkmate! You won the game!"),
  lost: line("game.lost", "Good fight! Let's try that again."),
  draw: line("game.draw", "It's a draw. Good fight!"),
} as const;

export const CORE_LINES: VoiceLine[] = Object.values(CORE).flatMap((v) => (Array.isArray(v) ? v : [v]) as VoiceLine[]);
