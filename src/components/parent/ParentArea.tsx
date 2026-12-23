// The settings area (behind ParentGate), for a parent or a player who manages
// their own profile. Whoever is here can read, so this screen uses plain text and no voice. Layout inspired by Chess Quest's grown-up corner
// (../chess-club/src/app/parent/Parent.tsx): players, settings, printables, backup.

import { ArrowLeft, Download, Printer, Upload, UserPlus } from "lucide-react";
import { useRef, useState } from "react";
import { settingsStore, useLocalStore } from "../../store/localStore.ts";
import { backupFilename, downloadJson, makeBackup, parseBackupText } from "../../store/backup.ts";
import { addProfile, MAX_NAME_LENGTH, replaceAllProfiles, useProfiles } from "../../store/useProfileStore.ts";
import { CrestBadge } from "../profile/CrestBadge.tsx";
import { PlayerPanel } from "./PlayerPanel.tsx";
import { ConfirmDialog, Section, Toggle, type ConfirmRequest } from "./ui.tsx";
import { AppVersion } from "../../pwa/AppVersion.tsx";

export function ParentArea({ onExit, onPrint, onTournamentWarmup }: { onExit: () => void; onPrint: () => void; onTournamentWarmup?: () => void }) {
  const state = useProfiles();
  const settings = useLocalStore(settingsStore);
  const [selectedId, setSelectedId] = useState(state.activeId);
  const [newName, setNewName] = useState("");
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const selected = state.profiles.find((p) => p.id === selectedId) ?? state.profiles.find((p) => p.id === state.activeId) ?? state.profiles[0];

  return (
    <div className="h-app overflow-y-auto" data-testid="parent-area">
      <header className="sticky top-0 z-20 flex items-center gap-3 bg-slate-950/90 px-5 py-3 backdrop-blur">
        <button className="btn flex items-center gap-2 bg-slate-700 px-5 text-lg" onClick={onExit} data-testid="parent-exit">
          <ArrowLeft size={22} /> Back to the map
        </button>
        <h1 className="flex-1 text-right text-2xl font-black">Settings</h1>
      </header>

      <div className="mx-auto flex max-w-5xl flex-col gap-5 p-5">
        <Section title="Players">
          <div className="flex flex-wrap gap-3" role="tablist" aria-label="Players">
            {state.profiles.map((p) => {
              const on = p.id === selected.id;
              return (
                <button
                  key={p.id}
                  role="tab"
                  aria-selected={on}
                  onClick={() => setSelectedId(p.id)}
                  className={`flex min-h-[64px] items-center gap-3 rounded-2xl px-4 py-2 ${on ? "bg-white/15 ring-4 ring-amber-300" : "bg-slate-800/70"}`}
                  data-testid="parent-player-tab"
                >
                  <CrestBadge crest={p.crest} size={44} />
                  <span className="text-lg font-bold">{p.name}</span>
                  {p.id === state.activeId && <span className="rounded-full bg-slate-600 px-2 py-0.5 text-xs font-bold">playing now</span>}
                </button>
              );
            })}
          </div>
          <form
            className="mt-4 flex flex-wrap items-center gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              setSelectedId(addProfile(newName, "starter"));
              setNewName("");
            }}
          >
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New player's name"
              maxLength={MAX_NAME_LENGTH}
              autoComplete="off"
              spellCheck={false}
              aria-label="New player's name"
              className="h-[60px] min-w-0 flex-1 rounded-2xl bg-slate-800 px-4 text-xl font-bold select-text ring-2 ring-white/10 focus:ring-amber-300 focus:outline-none"
              data-testid="new-profile-name"
            />
            <button type="submit" className="btn flex items-center gap-2 bg-emerald-600 px-6 disabled:opacity-40" disabled={!newName.trim()} data-testid="add-profile">
              <UserPlus size={22} /> Add player
            </button>
          </form>
          <p className="mt-2 text-sm text-slate-400">Names stay on this iPad only. Switch players by tapping a crest on the home screen.</p>
        </Section>

        <PlayerPanel key={selected.id} profile={selected} canRemove={state.profiles.length > 1} ask={setConfirm} onTournamentWarmup={onTournamentWarmup} />

        <Section title="Sound">
          <div className="grid gap-3 md:grid-cols-2">
            <Toggle label="Coach voice" hint="The spoken coaching in lessons." on={!settings.voiceMuted} onChange={(on) => settingsStore.update((s) => ({ ...s, voiceMuted: !on }))} testId="voice-toggle" />
            <Toggle label="Sound effects" hint="Move clicks and chimes." on={settings.sfx} onChange={(on) => settingsStore.update((s) => ({ ...s, sfx: on }))} testId="sfx-toggle" />
          </div>
        </Section>

        <Section title="Printables">
          <p className="mb-3 text-slate-300">One page per opening, in two styles. Picture cards need no reading: numbered arrows show each move. Reader's sheets have the moves, the ideas and three tricks to find.</p>
          <button className="btn flex items-center gap-2 bg-blue-600 px-6" onClick={onPrint} data-testid="open-print">
            <Printer size={22} /> Open printables
          </button>
        </Section>

        <Section title="Backup">
          <p className="mb-3 text-slate-300">Progress lives only on this iPad. Save a backup file before resetting the iPad or moving to a new one.</p>
          <div className="flex flex-wrap gap-3">
            <button
              className="btn flex items-center gap-2 bg-slate-700 px-6"
              onClick={() => {
                downloadJson(backupFilename(), makeBackup(state));
                setNote({ ok: true, text: "Backup saved." });
              }}
              data-testid="backup"
            >
              <Download size={22} /> Save backup
            </button>
            <button className="btn flex items-center gap-2 bg-slate-700 px-6" onClick={() => fileRef.current?.click()} data-testid="restore">
              <Upload size={22} /> Restore backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              data-testid="restore-file"
              onChange={async (e) => {
                const input = e.currentTarget;
                const f = input.files?.[0];
                input.value = "";
                if (!f) return;
                const res = parseBackupText(await f.text());
                if (!res.ok) {
                  setNote({ ok: false, text: res.error });
                  return;
                }
                const names = res.state.profiles.map((p) => p.name).join(", ");
                setConfirm({
                  text: `Replace all ${state.profiles.length} player${state.profiles.length === 1 ? "" : "s"} on this iPad with the backup's ${res.state.profiles.length} (${names})? Progress not in the backup will be lost.`,
                  yes: "Replace",
                  danger: true,
                  onYes: () => {
                    replaceAllProfiles(res.state);
                    setSelectedId(res.state.activeId);
                    setNote({ ok: true, text: "Backup restored." });
                  },
                });
              }}
            />
          </div>
          {note && (
            <p className={`mt-3 ${note.ok ? "text-emerald-300" : "text-rose-300"}`} role="status" data-testid="backup-note">
              {note.text}
            </p>
          )}
        </Section>

        <AppVersion />
      </div>

      {confirm && <ConfirmDialog req={confirm} onClose={() => setConfirm(null)} />}
    </div>
  );
}
