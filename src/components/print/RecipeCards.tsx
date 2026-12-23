// Printable picture recipe cards, one per installed opening: the dream setup on
// a big board with numbered arrows for the player's moves, and the same moves as a
// strip of circled numbers + piece pictures. No notation: a pre-reader follows
// the numbers. Players who read have their own style (ReaderSheet.tsx). Reached from the
// parent area; prints one page per opening.

import { ArrowLeft, Castle, Crown, Printer, Shield, Star, Swords, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { PLUGINS } from "../../plugins/registry.ts";
import type { OpeningPlugin } from "../../plugins/types.ts";
import { buildRecipe, recipeStages, type Recipe, type RecipeStage } from "./recipe.ts";
import { PIECE_IMAGES } from "./pieces.ts";
import { ReaderSheet } from "./ReaderSheet.tsx";
import { StaticBoard, type BoardArrow } from "./StaticBoard.tsx";
import "./print.css";

const WORLD_ICONS: Record<OpeningPlugin["fallbackIcon"], LucideIcon> = { castle: Castle, shield: Shield, swords: Swords, crown: Crown, star: Star };
const ACCENT_BG: Record<OpeningPlugin["accentTheme"], string> = { emerald: "bg-emerald-600", amber: "bg-amber-500", sapphire: "bg-blue-600", crimson: "bg-rose-600" };

function stageArrows(st: RecipeStage): BoardArrow[] {
  return st.steps.flatMap((s): BoardArrow[] => {
    const color = s.n % 2 ? "emerald" : "sapphire";
    const main: BoardArrow = { from: s.from, to: s.to, color, label: s.n };
    return s.rook ? [main, { from: s.rook.from, to: s.rook.to, color, minor: true }] : [main];
  });
}

function safeRecipe(plugin: OpeningPlugin): Recipe | null {
  try {
    return buildRecipe(plugin);
  } catch {
    return null;
  }
}

function Card({ plugin }: { plugin: OpeningPlugin }) {
  const recipe = safeRecipe(plugin);
  const Icon = WORLD_ICONS[plugin.fallbackIcon];
  return (
    <article className="recipe-card mx-auto mb-8 w-full max-w-[720px] rounded-3xl bg-white p-6 text-slate-900 shadow-2xl" data-testid="recipe-card">
      <header className="mb-4 flex items-center gap-4">
        <div className={`grid h-20 w-20 shrink-0 place-items-center rounded-2xl text-white ${ACCENT_BG[plugin.accentTheme]}`}>
          <Icon size={48} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-3xl font-black">{plugin.title}</h2>
          <div className="text-lg font-bold text-slate-500">{plugin.subtitle}</div>
        </div>
        {/* The player's side, as a picture: a white or black king. */}
        <img src={PIECE_IMAGES[`${plugin.playerColor}k`]} alt={plugin.playerColor === "w" ? "You play White" : "You play Black"} className="h-20 w-20 rounded-full bg-slate-200 p-1" />
      </header>
      {recipe ? (
        <div className="recipe-stages grid grid-cols-2 gap-x-5 gap-y-4">
          {recipeStages(recipe).map((st, i, all) => (
            <section key={i} className={`flex flex-col items-center ${all.length % 2 && i === all.length - 1 ? "col-span-2" : ""}`} aria-label={st.castle ? "castle" : `moves ${st.steps[0].n} to ${st.steps.at(-1)!.n}`}>
              <div className="recipe-board w-full">
                <StaticBoard fen={st.fen} orientation={recipe.color} arrows={stageArrows(st)} title={`${plugin.title} step ${i + 1}`} />
              </div>
              <ol className="mt-2 flex flex-wrap justify-center gap-1" aria-label="moves in order">
                {st.steps.map((s) => (
                  <li key={s.n} className="flex items-center gap-0.5 rounded-2xl bg-slate-100 py-0.5 pr-1.5 pl-0.5" aria-label={`${s.n}: ${s.san}`}>
                    <span className={`grid h-8 w-8 place-items-center rounded-full text-lg font-black text-white ${s.n % 2 ? "bg-emerald-600" : "bg-blue-600"}`}>{s.n}</span>
                    <img src={PIECE_IMAGES[recipe.color + s.piece]} alt="" className="h-9 w-9" />
                    {s.rook && <img src={PIECE_IMAGES[`${recipe.color}r`]} alt="" className="-ml-3 h-9 w-9" />}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <p className="text-lg text-rose-700">This world's recipe has a move that doesn't work.</p>
      )}
      <p className="mt-4 text-center text-sm text-slate-500">Set up a real board and play the numbered moves in order, 1, 2, 3…</p>
    </article>
  );
}

const STYLES = [
  { id: "pictures", label: "Picture cards" },
  { id: "reader", label: "Reader's sheets" },
] as const;

export function RecipeCards({ onExit }: { onExit: () => void }) {
  const [style, setStyle] = useState<(typeof STYLES)[number]["id"]>("pictures");
  return (
    <div className="print-view h-app overflow-y-auto bg-slate-200 px-4 pb-8" data-testid="print-view">
      <div className="print-toolbar sticky top-0 z-10 mb-4 flex items-center justify-between gap-3 bg-slate-200/95 py-3">
        <button className="btn flex items-center gap-2 bg-slate-700 px-5 text-lg text-white" onClick={onExit}>
          <ArrowLeft size={22} /> Back
        </button>
        <div className="flex gap-1 rounded-2xl bg-slate-300 p-1" role="group" aria-label="What to print">
          {STYLES.map((s) => (
            <button key={s.id} className={`min-h-[48px] rounded-xl px-4 text-lg font-bold ${style === s.id ? "bg-white text-slate-900 shadow" : "text-slate-600"}`} aria-pressed={style === s.id} onClick={() => setStyle(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <button className="btn flex items-center gap-2 bg-emerald-600 px-5 text-lg text-white" onClick={() => window.print()}>
          <Printer size={22} /> Print
        </button>
      </div>
      {PLUGINS.map((p) =>
        style === "reader" ? <ReaderSheet key={p.id} plugin={p} /> : <Card key={p.id} plugin={p} />,
      )}
    </div>
  );
}
