// The updater's small card on the home screen: it appears only while something is
// happening (a new version downloading, ready, being switched to, or just installed) and
// floats over the bottom of the page, so the layout never moves. Never shown in a lesson.
import { Check, Download, RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { newerThan } from "./updateState.ts";
import { applyUpdate, dismissUpdated, useUpdateState } from "./updater.ts";
import { BUILD, versionLabel } from "./version.ts";

export function UpdateToast() {
  const s = useUpdateState();
  // "Later" hides a waiting update until the app is opened again; it stays in Settings.
  const [later, setLater] = useState(false);
  const justUpdated = s.updatedFrom !== null && s.phase !== "ready" && s.phase !== "applying" && s.phase !== "downloading";
  // The "you were updated" note leaves by itself.
  useEffect(() => {
    if (!justUpdated) return;
    const t = setTimeout(dismissUpdated, 10_000);
    return () => clearTimeout(t);
  }, [justUpdated]);

  const next = newerThan(s, BUILD);
  const named = next ? `Version ${next.n}` : "A new version";
  let body: { icon: React.ReactNode; text: string; sub?: string; action?: React.ReactNode; busy?: boolean; onClose?: () => void } | null = null;
  if (s.phase === "downloading") body = { icon: <Download size={24} />, text: `${named} is downloading`, sub: "Keep playing. It will be ready in a moment.", busy: true };
  else if (s.phase === "ready" && !later)
    body = {
      icon: <RefreshCw size={24} />,
      text: `${named} is ready`,
      sub: "Updating takes a second. Progress is kept.",
      action: (
        <button className="btn min-h-[52px] shrink-0 bg-amber-400 px-5 text-lg text-slate-950" onClick={() => void applyUpdate()} data-testid="update-now">
          Update
        </button>
      ),
      onClose: () => setLater(true),
    };
  else if (s.phase === "applying") body = { icon: <RefreshCw size={24} className="animate-spin" />, text: `Updating${next ? ` to version ${next.n}` : ""}…`, busy: true };
  else if (justUpdated) body = { icon: <Check size={24} strokeWidth={3} />, text: `Updated to ${versionLabel(BUILD).toLowerCase()}`, sub: `It was version ${s.updatedFrom}.`, onClose: dismissUpdated };
  if (!body) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3" role="status" aria-live="polite">
      <div className="pointer-events-auto flex w-full max-w-[520px] items-center gap-3 overflow-hidden rounded-2xl bg-slate-800 p-3 pl-4 shadow-2xl ring-1 ring-white/15" data-testid="update-toast" data-phase={justUpdated ? "updated" : s.phase}>
        <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${justUpdated ? "bg-emerald-500 text-white" : "bg-slate-900 text-amber-300"}`}>{body.icon}</div>
        <div className="min-w-0 flex-1">
          <div className="text-lg font-extrabold leading-tight">{body.text}</div>
          {body.sub && <div className="text-sm leading-snug text-slate-300">{body.sub}</div>}
          {body.busy && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-900" aria-hidden>
              <div className="update-bar h-full w-1/3 rounded-full bg-amber-400" />
            </div>
          )}
        </div>
        {body.action}
        {body.onClose && (
          <button className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-white/10 active:bg-white/10" onClick={body.onClose} aria-label="close">
            <X size={22} />
          </button>
        )}
      </div>
    </div>
  );
}
