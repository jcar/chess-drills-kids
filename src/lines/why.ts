// What the "Why?" button says when no lesson has its own words for a move. Each line is
// used only when the board shows it is true (see src/game/reasons.ts), in any opening.
// Same rules as core.ts: ≤ 14 words, no notation or square names, one recorded clip each.

import type { VoiceLine } from "../plugins/types.ts";

const line = (voiceId: string, voiceText: string): VoiceLine => ({ voiceId: `why.${voiceId}`, voiceText });

export const WHY = {
  mate: line("mate", "It's checkmate! Their king has nowhere to go."),
  promote: line("promote", "Your pawn made it all the way! Now it becomes a queen."),
  takeBack: line("take-back", "They took from you, so you take right back."),
  freePiece: line("free-piece", "That piece is free. Nobody can take you back!"),
  freePawn: line("free-pawn", "That pawn is free. Nobody can take you back!"),
  biggerPiece: line("bigger-piece", "Your smaller piece takes a bigger one. That's a good deal!"),
  evenSwap: line("even-swap", "It's an even swap. One of yours for one of theirs."),
  moreAttackers: line("more-attackers", "You have enough helpers there to come out ahead."),
  kingRuns: line("king-runs", "You're in check, so your king steps away to safety."),
  block: line("block", "You're in check. This move blocks the way to your king."),
  castle: line("castle", "Castling tucks your king away and brings your rook out."),
  escape: line("escape", "They're attacking that piece. Move it where it's safe!"),
  guardPiece: line("guard-piece", "They're attacking your piece. This move guards it."),
  guardPawn: line("guard-pawn", "They're attacking your pawn. This move guards it."),
  fork: line("fork", "It's a fork! One piece attacks two at the same time."),
  pawnKicks: line("pawn-kicks", "Your little pawn attacks a bigger piece. Shoo!"),
  attackPiece: line("attack-piece", "This move attacks one of their pieces."),
  attackPawn: line("attack-pawn", "This move attacks a pawn that nobody is guarding."),
  check: line("check", "It's check! They have to save their king first."),
  knightOut: line("knight-out", "Your knight comes out from home and joins the game."),
  bishopOut: line("bishop-out", "Your bishop comes out from home and joins the game."),
  centerPawn: line("center-pawn", "This pawn takes a spot in the center of the board."),
  backCenter: line("back-center", "This pawn backs up your pawn in the center."),
  bishopDoor: line("bishop-door", "Moving this pawn opens a door for your bishop."),
  rookRoad: line("rook-road", "Your rook gets a road with no pawns of yours in the way."),
  rooksMeet: line("rooks-meet", "Now nothing stands between your rooks. They guard each other!"),
} as const;

export const WHY_LINES: VoiceLine[] = Object.values(WHY);
