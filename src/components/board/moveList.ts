// Groups a list of SAN moves into numbered pairs for display. Pure, so it is
// unit-tested. The first move's number and colour come from the starting FEN
// (a lesson may start a few moves in, or with Black to move).

export interface MovePair {
  n: number;
  white?: { san: string; index: number };
  black?: { san: string; index: number };
}

export function movePairs(startFen: string, moves: string[]): MovePair[] {
  const parts = startFen.split(" ");
  let n = Number(parts[5]) || 1;
  let white = parts[1] !== "b";
  const pairs: MovePair[] = [];
  moves.forEach((san, index) => {
    if (white || !pairs.length) pairs.push({ n });
    const pair = pairs[pairs.length - 1];
    if (white) pair.white = { san, index };
    else {
      pair.black = { san, index };
      n += 1;
    }
    white = !white;
  });
  return pairs;
}
