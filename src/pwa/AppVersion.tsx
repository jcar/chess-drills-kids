// Settings → "App version": which version this device runs, whether it is saved for
// offline use, and the updater: check now, watch a download, switch to the new version.
import { Check, CloudOff, Download, RefreshCw, TriangleAlert, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Section } from "../components/parent/ui.tsx";
import { newerThan, statusText, type UpdatePhase } from "./updateState.ts";
import { applyUpdate, checkForUpdate, useUpdateState } from "./updater.ts";
import { BUILD, buildDate, versionLabel } from "./version.ts";

const TONE: Record<UpdatePhase, string> = {
  unsupported: "text-slate-400",
  idle: "text-emerald-300",
  saving: "text-amber-300",
  checking: "text-amber-300",
  downloading: "text-amber-300",
  ready: "text-amber-300",
  applying: "text-amber-300",
  offline: "text-slate-300",
  error: "text-rose-300",
};

export function AppVersion() {
  const s = useUpdateState();
  // "Checked 5 minutes ago" keeps time while the screen is open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const busy = s.phase === "checking" || s.phase === "downloading" || s.phase === "saving" || s.phase === "applying";
  const next = newerThan(s, BUILD);
  const Icon = s.phase === "idle" ? Check : s.phase === "offline" ? WifiOff : s.phase === "error" ? TriangleAlert : s.phase === "unsupported" ? CloudOff : s.phase === "downloading" || s.phase === "saving" ? Download : RefreshCw;
  return (
    <Section title="App version" testId="app-version">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <div className="text-3xl font-black tabular-nums" data-testid="version-label">
            {versionLabel(BUILD)}
          </div>
          <div className="text-sm text-slate-400" data-testid="version-detail">
            {[buildDate(BUILD), BUILD.sha].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="min-w-[240px] flex-1">
          <div className={`flex items-center gap-2 text-base font-bold ${TONE[s.phase]}`} data-testid="update-status" data-phase={s.phase}>
            <Icon size={20} className={`shrink-0 ${s.phase === "checking" || s.phase === "applying" ? "animate-spin" : ""}`} />
            <span>{statusText(s, BUILD, now)}</span>
          </div>
          {busy && (
            <div className="mt-2 h-1.5 max-w-[420px] overflow-hidden rounded-full bg-slate-800" aria-hidden>
              <div className="update-bar h-full w-1/3 rounded-full bg-amber-400" />
            </div>
          )}
        </div>
        {s.phase === "ready" ? (
          // Keyed apart from "Check for updates": a tap aimed at that button must never land on this one.
          <button key="update" className="btn flex items-center gap-2 bg-amber-400 px-6 text-slate-950" onClick={() => void applyUpdate()} data-testid="update-now">
            <RefreshCw size={22} /> Update{next ? ` to version ${next.n}` : " now"}
          </button>
        ) : (
          s.phase !== "unsupported" && (
            <button key="check" className="btn flex items-center gap-2 bg-slate-700 px-6 disabled:opacity-50" onClick={() => void checkForUpdate()} disabled={busy} data-testid="check-update">
              <RefreshCw size={22} /> Check for updates
            </button>
          )
        )}
      </div>
      <p className="mt-3 text-sm text-slate-400">
        {s.savedOffline ? "The whole app is saved on this device, so it works with no connection. " : ""}
        New versions download by themselves in the background and never interrupt a lesson: the home screen shows a card when one is ready, and opening the app afresh switches to it. Progress is kept.
      </p>
    </Section>
  );
}
