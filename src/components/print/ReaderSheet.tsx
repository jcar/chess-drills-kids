// One opening on one printed page, for a player who reads: the setup and its moves, why each
// first move is played, what to do against each answer, and three tricks to find.

import { Fragment } from "react";
import type { OpeningPlugin } from "../../plugins/types.ts";
import { PIECE_IMAGES } from "./pieces.ts";
import { buildSheet } from "./sheet.ts";
import { StaticBoard } from "./StaticBoard.tsx";

const H = "mb-1 text-[13px] font-black tracking-wide text-slate-500 uppercase";

/** A line of moves that only breaks between move numbers. */
function Moves({ text }: { text: string }) {
  return text.split(/ (?=\d+\.)/).map((m, i) => (
    <Fragment key={i}>
      <span className="whitespace-nowrap">{m}</span>{" "}
    </Fragment>
  ));
}

export function ReaderSheet({ plugin }: { plugin: OpeningPlugin }) {
  const s = buildSheet(plugin);
  const side = plugin.playerColor === "w" ? "White" : "Black";
  return (
    <article className="recipe-card reader-sheet mx-auto mb-8 w-full max-w-[760px] rounded-3xl bg-white p-6 text-slate-900 shadow-2xl" data-testid="reader-sheet">
      <header className="mb-3 flex items-center gap-3 border-b-2 border-slate-900 pb-1">
        <img src={PIECE_IMAGES[`${plugin.playerColor}k`]} alt="" className="h-11 w-11" />
        <h2 className="flex-1 text-3xl font-black">{plugin.title}</h2>
        <span className="text-lg font-bold text-slate-600">You play {side}</span>
      </header>
      <div className="grid grid-cols-[2.25in_1fr] gap-5">
        <div>
          <StaticBoard fen={s.setupFen} orientation={plugin.playerColor} title={`${plugin.title}: the setup`} />
        </div>
        <div className="text-[14px] leading-snug">
          <h3 className={H}>The setup</h3>
          <p className="mb-3 font-bold"><Moves text={s.setup} /></p>
          <h3 className={H}>Why these moves</h3>
          <ul>
            {s.why.map((w, i) => (
              <li key={i} className="mb-0.5 flex gap-2">
                <b className="w-12 shrink-0">{w.san}</b>
                <span>{w.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <h3 className={`${H} mt-3`}>What to play against what</h3>
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-[12px] leading-snug">
        {s.topics.map((t) => (
          <section key={t.title}>
            <h4 className="text-[13px] font-black">{t.bookName ?? t.title}</h4>
            <p className="font-bold text-slate-700">
              {t.later && <span className="font-normal text-slate-500">Later on: </span>}
              <Moves text={t.moves} />
            </p>
            {t.idea && <p>{t.idea}</p>}
          </section>
        ))}
      </div>
      {s.tricks.length > 0 && (
        <>
          <h3 className={`${H} mt-3`}>Find the trick ({side} to move)</h3>
          <div className="flex justify-around">
            {s.tricks.map((t, i) => (
              <figure key={t.motif} className="w-[1.65in]">
                <StaticBoard fen={t.fen} orientation={plugin.playerColor} title={`Find the ${t.motif}`} />
                <figcaption className="mt-1 text-center text-[13px] font-bold">
                  {i + 1}. Find the {t.motif}
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-2 rotate-180 text-[10px] text-slate-500">
            Answers: {s.tricks.map((t, i) => `(${i + 1}) ${t.answer}`).join("   ")}
          </p>
        </>
      )}
    </article>
  );
}
