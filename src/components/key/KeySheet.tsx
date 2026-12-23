// "What things mean": a plain list of everything on a screen that is shown as a
// picture, with its name and one sentence. For players and grown-ups who read; it is
// on-screen text only (never spoken), so the lessons still need no reading.

import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

export interface KeyItem {
  /** The picture exactly as the screen shows it. */
  icon: ReactNode;
  name: string;
  text: string;
}

export interface KeyGroup {
  title: string;
  items: KeyItem[];
}

export function KeySheet({ title, groups, onClose }: { title: string; groups: KeyGroup[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label={title} data-testid="key-sheet" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-3xl flex-col rounded-3xl bg-slate-900 ring-1 ring-white/15" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
          <h2 className="text-2xl font-black">{title}</h2>
          <button className="btn grid h-[52px] w-[52px] shrink-0 place-items-center bg-slate-700" style={{ minHeight: 52 }} onClick={onClose} aria-label="close">
            <X size={26} />
          </button>
        </div>
        <div className="gap-x-6 overflow-y-auto px-5 pt-4 md:columns-2">
          {groups.map((g) => (
            <section key={g.title} className="mb-5 break-inside-avoid">
              <h3 className="mb-2 text-sm font-black tracking-wide text-amber-300 uppercase">{g.title}</h3>
              <ul className="grid gap-2.5">
                {g.items.map((it) => (
                  <li key={it.name} className="flex items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-800 text-slate-100">{it.icon}</span>
                    <span className="min-w-0 leading-snug">
                      <span className="block font-extrabold">{it.name}</span>
                      <span className="block text-[15px] text-slate-300">{it.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
