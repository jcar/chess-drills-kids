// Small building blocks for the parent screens.

import type { ReactNode } from "react";

export function Section({ title, children, testId, aside }: { title: string; children: ReactNode; testId?: string; aside?: ReactNode }) {
  return (
    <section className="rounded-3xl bg-slate-900/60 p-5 ring-1 ring-white/10" data-testid={testId}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xl font-black">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Toggle({ label, hint, on, onChange, testId }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void; testId?: string }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-[60px] w-full items-center justify-between gap-4 rounded-2xl bg-slate-800/70 px-4 py-2 text-left" data-testid={testId}>
      <span>
        <span className="block text-lg font-bold">{label}</span>
        {hint && <span className="block text-sm text-slate-400">{hint}</span>}
      </span>
      <span className={`relative h-8 w-14 shrink-0 rounded-full transition ${on ? "bg-emerald-500" : "bg-slate-600"}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${on ? "left-7" : "left-1"}`} />
      </span>
    </button>
  );
}

export interface ConfirmRequest {
  text: string;
  yes: string;
  danger?: boolean;
  onYes: () => void;
}

/** In-app confirm (window.confirm is unreliable in an installed iPad web app). */
export function ConfirmDialog({ req, onClose }: { req: ConfirmRequest; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-6" role="dialog" aria-modal="true" data-testid="confirm-dialog">
      <div className="w-full max-w-md rounded-3xl bg-slate-800 p-6 ring-1 ring-white/15">
        <p className="text-lg">{req.text}</p>
        <div className="mt-5 flex justify-end gap-3">
          <button className="btn bg-slate-600 px-5" onClick={onClose}>
            Cancel
          </button>
          <button
            className={`btn px-5 ${req.danger ? "bg-rose-600" : "bg-emerald-600"}`}
            onClick={() => {
              req.onYes();
              onClose();
            }}
          >
            {req.yes}
          </button>
        </div>
      </div>
    </div>
  );
}
