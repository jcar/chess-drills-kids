// The parent gate's question. Adapted from Chess Quest
// (../chess-club/src/app/parent/Parent.tsx `Gate`).

/** Two factors 6–9, so the product is never guessable from the question. */
export function makeGateQuestion(rand: () => number = Math.random): { text: string; answer: string } {
  const a = 6 + Math.floor(rand() * 4);
  const b = 6 + Math.floor(rand() * 4);
  return { text: `${a} × ${b}`, answer: String(a * b) };
}
