// Words for the belt screen: what each belt stands for, what each goal asks and where
// in the app it happens. On-screen text only (for readers and parents); what the coach
// says when a goal is tapped is in lines/progress.ts.
import type { BeltId, GoalKind } from "../../game/belts.ts";

export const BELT_NAME: Record<BeltId, string> = {
  white: "White",
  yellow: "Yellow",
  orange: "Orange",
  green: "Green",
  blue: "Blue",
  purple: "Purple",
  brown: "Brown",
  black: "Black",
};

/** What wearing the belt says about the player. */
export const BELT_MEANS: Record<BeltId, string> = {
  white: "Where every player starts.",
  yellow: "Shows you can spot danger and take free pieces.",
  orange: "Shows you can find checkmates and set your opening up on a real board.",
  green: "Shows you can play a boss game with no big mistake, and fix an old one.",
  blue: "Shows you can win a boss game on your own, with no clues.",
  purple: "Shows that clean boss games have become a habit.",
  brown: "Shows you know two openings well, mostly without clues.",
  black: "Shows gold-crown play in two openings, kept up over time.",
};

const some = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));

/** The goal in a few words, with its number. */
export function goalTitle(kind: GoalKind, n: number): string {
  switch (kind) {
    case "lessons":
      return some(n, "Finish a lesson", "Finish # lessons");
    case "threats":
      return some(n, "Spot a piece in danger", "Spot # pieces in danger");
    case "free":
      return some(n, "Take a free piece", "Take # free pieces");
    case "mates":
      return some(n, "Find a checkmate", "Find # checkmates");
    case "cleanBoss":
      return some(n, "Win a boss game with no big mistake", "Win # boss games with no big mistake");
    case "soloBoss":
      return some(n, "Win a boss game with no clues", "Win # boss games with no clues");
    case "realBoard":
      return some(n, "Set up your opening on a real board", "Set up your opening on a real board # times");
    case "comebacks":
      return some(n, "Beat a mistake you used to make", "Beat # mistakes you used to make");
    case "bossCrowns":
      return some(n, "Win a silver crown on a Boss lesson", "Win silver crowns on # Boss lessons");
    case "goldCrowns":
      return some(n, "Win a gold crown on a Boss lesson", "Win gold crowns on # Boss lessons");
    case "playDays":
      return some(n, "Play on one day", "Play on # different days");
  }
}

/** Where it happens and what counts. */
export const GOAL_HOW: Record<GoalKind, string> = {
  lessons: "Pick any lesson on the home screen and play it through to its stars.",
  threats: "In a lesson the coach stops and asks what is in danger. Tap that piece.",
  free: "Take a piece the other side left unguarded. Counts in lessons, and first try in the Free-Piece Hunt warm-up.",
  mates: "Checkmate the bot in a lesson, or solve a Mate in One warm-up on the first try.",
  cleanBoss: "Every lesson ends with a boss game. Earn 2 or 3 stars in one with no serious mistake.",
  soloBoss: "Earn 2 or 3 stars in a boss game without a clue showing.",
  realBoard: "After a boss game, tap Real board and copy every move onto a real chess set.",
  comebacks: "Play today brings back a position you once got wrong. Get it right first try, with no clue.",
  bossCrowns: "Each opening has a lesson called Boss. Earn 2 or 3 stars in its boss game.",
  goldCrowns: "Earn 3 stars on an opening's Boss lesson against its toughest opponent.",
  playDays: "Any day you play counts. Days need not be in a row and are never taken away.",
};
