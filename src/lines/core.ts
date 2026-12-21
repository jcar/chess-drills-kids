// Every core line the coach says (plugins add their own). Rules: ≤ 14 words,
// spoken English with no chess notation or square names (the youngest players can't read
// them; the board arrows show where), original wording. Each line gets a
// recorded clip; `npm run validate` fails if one is missing.

import type { VoiceLine } from "../plugins/types.ts";

const line = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `core.${voiceId}`, voiceText });

const PIECES = ["pawn", "knight", "bishop", "rook", "queen"] as const;
export type PieceName = (typeof PIECES)[number];

export const CORE = {
  /** Generic praise, used sparingly (routine good moves mostly get a chime). */
  great: [line("great.1", "Great move!"), line("great.3", "Strong move! Keep going!"), line("great.4", "Nice one!")],
  /** Only for moves that build the node's plan. */
  plan: line("great.2", "Yes! That's the plan!"),
  combo3: line("combo.3", "Three great moves in a row!"),
  combo5: line("combo.5", "Five in a row! You're on fire!"),
  castled: line("praise.castled", "Castled! Your king is safe now."),
  tookBack: line("praise.took-back", "You took it back! Fair trade."),
  gift: line("gift", "Sharp eyes! They left it unguarded, and you grabbed it!"),
  /** "They took your knight! Take it back!" (before the move in Guided, after a miss otherwise). */
  recapture: Object.fromEntries(PIECES.map((p) => [p, line(`recapture.${p}`, `They took your ${p}! Take it back!`)])) as Record<PieceName, VoiceLine>,
  freeAsk: line("free.ask", "Something's free! Can you find it?"),
  freeMissed: line("free.missed", "Wait! Something was free. Look again!"),
  mateAsk: line("mate.ask", "You can checkmate! Find it!"),
  mateMissed: line("mate.missed", "Wait! You had a checkmate. Look again!"),
  slip: line("slip", "Hmm, there was a stronger move. Keep going!"),
  offPlan: line("off-plan", "Good move! But today we practice our plan. Try this one."),
  offPlanWeak: line("off-plan.weak", "Hmm, let's try our plan move instead."),
  earlyQueen: line("principle.early-queen", "Queen out too early! Bring knights and bishops out first."),
  rimKnight: line("principle.rim-knight", "A knight on the edge can't do much. Aim for the center!"),
  samePiece: line("principle.same-piece", "Try a new piece! Get everyone out first."),
  retry: line("retry", "Try again. You've got this!"),
  checkAbc: line("check-abc", "Check! Remember ABC: run away, block it, or capture!"),
  threatAsk: line("threat.ask", "Wait! What are they attacking? Tap it!"),
  threatRight: line("threat.right", "Yes! Now keep it safe."),
  threatWrong: line("threat.wrong", "Look again. Follow their arrow."),
  letsBuild: line("lets-build", "Your turn. Let's build it!"),
  bossIntro: line("boss.intro", "Boss time! Build your plan and keep every piece safe."),
  bossDone: line("boss.done", "Boss game done! Let's count your stars."),
  takeBackAsk: line("take-back.ask", "Uh oh! Do you want to take that move back?"),
  takeBackNone: line("take-back.none", "No take-backs left. Let's see what happens!"),
  touchMove: line("touch-move", "Touch-move! You touched it, so you move it."),
  stars: [
    line("stars.0", "Good try! Let's practice and come back stronger."),
    line("stars.1", "One star! Keep practicing."),
    line("stars.2", "Two stars! Nice work!"),
    line("stars.3", "Three stars! Tournament ready!"),
  ],
  levelUp: line("level-up", "Level up! The bots will play tougher now."),
  realBoard: line("real-board", "Now set it up on your real board, one move at a time!"),
  realBoardDone: line("real-board.done", "You built it! Show a grown-up."),
  keepPlaying: line("keep-playing", "Let's keep playing. Go for checkmate!"),
  won: line("game.won", "Checkmate! You won the game!"),
  lost: line("game.lost", "Good fight! Let's try that again."),
  draw: line("game.draw", "It's a draw. Good fight!"),
} as const;

const isLine = (v: unknown): v is VoiceLine => !!v && typeof v === "object" && "voiceId" in v;
export const CORE_LINES: VoiceLine[] = Object.values(CORE).flatMap((v) => (isLine(v) ? [v] : Array.isArray(v) ? v : Object.values(v)) as VoiceLine[]);
