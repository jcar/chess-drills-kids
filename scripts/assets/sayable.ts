// Copied from ../chess-club/scripts/assets/sayable.ts.
// How the coach should say a line, for the voice model's transcript and the
// check that the clip says it. The app's text and the clip key don't change.
// The voice model stumbles on what reads fine on screen: chess notation
// ("Nf3" becomes an ad-libbed pirate speech), bracketed numbers (skipped),
// "Black: ..." (taken for a speaker label and dropped), quoted words (the
// whole line gets read twice) and acronyms ("CCA" heard as "Sea Captain").

const PIECE: Record<string, string> = { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight" };

/** Acronyms the voice can't say cleanly ("CCA Habit" came out as "CC Rabbit"). */
const SPELLED_OUT: Record<string, string> = { CCA: "Checks, Captures, Attacks" };

/** One square, spelled so it's read as a letter and a number ("f 3"). */
const square = (sq: string) => `${sq[0]} ${sq[1]}`;

/** A move or square in notation, in words: "Qxf7+" → "queen takes f 7, check". */
function sayMove(tok: string): string {
  if (/^O-O-O[+#]?$/.test(tok)) return "castles queenside";
  if (/^O-O[+#]?$/.test(tok)) return "castles";
  const m = /^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([QRBN]))?([+#])?$/.exec(tok);
  if (!m) return tok;
  const [, piece, fromFile, fromRank, takes, to, promo, mark] = m;
  const who = piece ? `${PIECE[piece]} ` : fromFile && takes ? `${fromFile} pawn ` : "";
  const from = piece && (fromFile || fromRank) ? `from ${[fromFile, fromRank].filter(Boolean).join(" ")} ` : "";
  let out = `${who}${from}${takes ? "takes " : who ? "to " : ""}${square(to)}`;
  if (promo) out += `, becomes a ${PIECE[promo]}`;
  if (mark) out += mark === "#" ? ", checkmate" : ", check";
  return out;
}

export function sayable(text: string): string {
  return (
    text
      // Move numbers: "1.e4" → "1. e4".
      .replace(/\b(\d+)\.(?=[KQRBNa-hO])/g, "$1. ")
      // Notation tokens (a square, a move, castling), not ordinary words.
      .replace(/(?<![\w-])(O-O(?:-O)?[+#]?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?[+#]?)(?![\w-])/g, (t) => sayMove(t))
      // "knight (3)" → "knight, worth 3,"; other brackets become a pause.
      .replace(/\s*\((\d+)\)/g, ", worth $1,")
      .replace(/\s*\(([^)]*)\)/g, ", $1,")
      // Quoted words ('Developing' means...) make the model read the line twice. Apostrophes stay.
      .replace(/(^|\s)['‘"“]([^'’"”]+)['’"”](?=[\s,.!?:;]|$)/g, "$1$2")
      // "Black: wake up..." isn't a speaker label.
      .replace(/^(White|Black):\s*/, "$1, ")
      // Acronyms: said in full where we know them, else letter by letter.
      .replace(/\b([A-Z]{2,4})\b/g, (a) => (a === "OK" ? a : (SPELLED_OUT[a] ?? a.split("").join(" "))))
      .replace(/,\s*([,.?!])/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
  );
}
