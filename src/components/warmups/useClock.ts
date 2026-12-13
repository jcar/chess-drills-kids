// The warm-up countdown.

import { useEffect, useState } from "react";

export interface Clock {
  /** 1 at the start, 0 when time is up. */
  fraction: number;
  over: boolean;
}

/** A countdown that ticks four times a second. `?warmupSecs=N` in the URL shortens it (tests, demos). */
export function useClock(totalMs: number): Clock {
  const [ms] = useState(() => {
    const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("warmupSecs") : null;
    return q && /^\d+$/.test(q) ? Number(q) * 1000 : totalMs;
  });
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  const left = Math.max(0, ms - (now - startedAt));
  useEffect(() => {
    if (left <= 0) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [left]);
  return { fraction: left / ms, over: left <= 0 };
}
