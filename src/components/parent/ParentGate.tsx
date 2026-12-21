// The door to the settings area (players, levels, backup). Adapted from Chess Quest
// (../chess-club/src/app/parent/Parent.tsx `Gate`): a times-table question a
// 5–7-year-old can't answer by tapping around, with the answer typed in.

import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { makeGateQuestion } from "./gate.ts";

export function ParentGate({ onPass, onCancel }: { onPass: () => void; onCancel: () => void }) {
  const [q, setQ] = useState(() => makeGateQuestion());
  const [entry, setEntry] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <main className="h-app flex flex-col items-center justify-center gap-6 px-6 text-center" data-testid="parent-gate">
      <h1 className="text-3xl font-black">Settings</h1>
      <form
        className="flex flex-col items-center gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (entry.trim() === q.answer) onPass();
          else {
            setWrong(true);
            setEntry("");
            setQ(makeGateQuestion());
          }
        }}
      >
        <label htmlFor="parent-gate-answer" className="text-xl" data-testid="gate-question">
          What is {q.text}?
        </label>
        <input
          id="parent-gate-answer"
          value={entry}
          onChange={(e) => setEntry(e.target.value.replace(/\D/g, "").slice(0, 3))}
          inputMode="numeric"
          autoComplete="off"
          className="h-16 w-36 rounded-2xl bg-slate-800 text-center text-3xl font-black ring-2 ring-white/15 focus:ring-amber-300 focus:outline-none"
          data-testid="gate-answer"
        />
        {wrong && <p className="text-rose-300">Not quite. Here's another one.</p>}
        <button type="submit" className="btn bg-emerald-600 px-10 text-xl">
          Open
        </button>
      </form>
      <button className="btn flex items-center gap-2 bg-slate-700 px-6 text-lg" onClick={onCancel}>
        <ArrowLeft size={22} /> Back
      </button>
    </main>
  );
}
