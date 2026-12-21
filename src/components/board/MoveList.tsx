// The moves played so far, in standard notation, for levels with notation
// (Advanced): "1. d4 d5 2. Bf4". Only the tail is shown, so a long game stays
// on a few lines. Numbering starts from the lesson's starting position.

import { movePairs } from "./moveList.ts";

/** How many full moves the list shows at most. */
const TAIL = 8;

export function MoveList({ startFen, moves }: { startFen: string; moves: string[] }) {
  const pairs = movePairs(startFen, moves);
  const shown = pairs.slice(-TAIL);
  const lastIndex = moves.length - 1;
  return (
    <ol className="flex min-h-[3.75rem] flex-wrap content-start gap-x-3 gap-y-0.5 rounded-2xl bg-panel/80 px-4 py-2 font-mono text-base text-slate-200" aria-label="moves so far" data-testid="move-list">
      {shown.length < pairs.length && <li className="text-slate-500">…</li>}
      {!pairs.length && <li className="text-slate-500">{Number(startFen.split(" ")[5]) || 1}.</li>}
      {shown.map((p) => (
        <li key={p.n} className="whitespace-nowrap">
          <span className="text-slate-500">{p.n}.</span>
          {p.white ? <Move san={p.white.san} last={p.white.index === lastIndex} /> : <span className="text-slate-500"> …</span>}
          {p.black && <Move san={p.black.san} last={p.black.index === lastIndex} />}
        </li>
      ))}
    </ol>
  );
}

function Move({ san, last }: { san: string; last: boolean }) {
  return <span className={last ? "font-black text-amber-300" : ""}> {san}</span>;
}
