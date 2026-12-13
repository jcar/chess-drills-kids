// A seedable random source (mulberry32). `?seed=N` in the URL makes the bot's
// choices repeatable, for end-to-end tests and for reproducing a reported game.

export function seededRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngFromUrl(): (() => number) | undefined {
  if (typeof window === "undefined") return undefined;
  const seed = new URLSearchParams(window.location.search).get("seed");
  return seed !== null && /^\d+$/.test(seed) ? seededRng(Number(seed)) : undefined;
}
