// Small pictures of a fork, a pin and a skewer: your piece (white) and the ones it hits.

import type { Motif } from "../../tactics/motifs.ts";

export function MotifIcon({ motif, size = 52 }: { motif: Motif; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" aria-hidden>
      {motif === "fork" ? (
        <>
          <path d="M21 31 13 17M27 31 35 17" />
          <circle cx={24} cy={38} r={6} fill="currentColor" stroke="none" />
          <circle cx={10} cy={11} r={5} className="fill-amber-400 stroke-none" />
          <circle cx={38} cy={11} r={5} className="fill-amber-400 stroke-none" />
        </>
      ) : (
        <>
          <path d="M13 35 40 8" strokeDasharray={motif === "pin" ? "1 7" : undefined} />
          <circle cx={9} cy={39} r={6} fill="currentColor" stroke="none" />
          {/* A pin: the small one is in front. A skewer: the big one is. */}
          <circle cx={24} cy={24} r={motif === "pin" ? 4.5 : 7.5} className="fill-amber-400 stroke-none" />
          <circle cx={39} cy={9} r={motif === "pin" ? 7.5 : 4.5} className="fill-amber-400 stroke-none" />
        </>
      )}
    </svg>
  );
}
