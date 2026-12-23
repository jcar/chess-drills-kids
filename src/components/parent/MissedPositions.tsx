// One player's missed positions: a list, and a board for the chosen one with the
// move they played in crimson and the engine's move in emerald.

import { Chess, type Square } from "chess.js";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { findNode } from "../../plugins/registry.ts";
import { clearMissed, deleteMissed, type MissedPosition, type Profile } from "../../store/useProfileStore.ts";
import { StaticBoard, type BoardArrow } from "../print/StaticBoard.tsx";
import { MISS_LABEL, MISS_TONE, shortDate } from "./labels.ts";
import { Section, type ConfirmRequest } from "./ui.tsx";

function squares(fen: string, san: string | null): { from: Square; to: Square } | null {
  if (!san) return null;
  try {
    const m = new Chess(fen).move(san);
    return { from: m.from, to: m.to };
  } catch {
    return null;
  }
}

function arrowsFor(m: MissedPosition): BoardArrow[] {
  const played = squares(m.fen, m.playedSan);
  const best = squares(m.fen, m.bestSan);
  // Emerald last, so it stays visible when both moves share a line.
  return [...(played ? [{ ...played, color: "crimson" as const }] : []), ...(best ? [{ ...best, color: "emerald" as const }] : [])];
}

export function MissedPositions({ profile, ask }: { profile: Profile; ask: (r: ConfirmRequest) => void }) {
  const list = [...profile.missed].reverse();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = list.find((m) => m.id === chosenId) ?? list[0];

  return (
    <Section
      title={`Missed positions (${list.length})`}
      testId="missed-positions"
      aside={
        list.length > 0 && (
          <button
            className="btn bg-slate-700 px-4 text-base"
            onClick={() => ask({ text: `Clear all ${list.length} missed positions for ${profile.name}?`, yes: "Clear all", danger: true, onYes: () => clearMissed(profile.id) })}
          >
            Clear all
          </button>
        )
      }
    >
      {!chosen ? (
        <p className="text-slate-400">Nothing yet. When {profile.name} blunders, misses a take-back, a free piece, a checkmate or a threat, or a boss game turns on a smaller mistake, the position shows up here and in the daily review.</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <div className="mx-auto max-w-[420px]">
              <StaticBoard fen={chosen.fen} orientation={chosen.playerColor} arrows={arrowsFor(chosen)} testId="missed-board" title="missed position" />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-base">
              <span className="flex items-center gap-2">
                <span className="h-3 w-8 rounded-full bg-rose-600" /> Played {chosen.playedSan}
              </span>
              {chosen.bestSan && (
                <span className="flex items-center gap-2">
                  <span className="h-3 w-8 rounded-full bg-emerald-600" /> Engine: {chosen.bestSan}
                </span>
              )}
            </div>
          </div>
          <ul className="flex max-h-[480px] flex-col gap-2 overflow-y-auto pr-1">
            {list.map((m) => {
              const node = findNode(m.nodeId)?.node;
              const on = m.id === chosen.id;
              return (
                <li key={m.id} className={`flex items-center gap-2 rounded-2xl ${on ? "bg-slate-700 ring-2 ring-amber-300" : "bg-slate-800/70"}`}>
                  <button className="flex min-h-[60px] min-w-0 flex-1 flex-col items-start justify-center px-4 py-2 text-left" onClick={() => setChosenId(m.id)} aria-pressed={on}>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-sm font-bold text-white ${MISS_TONE[m.kind]}`}>{MISS_LABEL[m.kind]}</span>
                      <span className="text-sm text-slate-400">{shortDate(m.at)}</span>
                    </span>
                    <span className="mt-1 truncate text-base">
                      {node?.title ?? "Lesson"}: played {m.playedSan}
                      {m.bestSan ? `, best ${m.bestSan}` : ""}
                    </span>
                  </button>
                  <button className="grid h-[60px] w-[60px] shrink-0 place-items-center rounded-2xl text-slate-400 active:bg-white/10" aria-label="Delete this position" onClick={() => deleteMissed(profile.id, m.id)}>
                    <Trash2 size={22} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Section>
  );
}
