// The lesson screen: board + stage pips + one big action at a time. Almost no
// reading: icons, the coach's voice, and arrows on the board.

import confetti from "canvas-confetti";
import { Brain, Eye, Hand, Hammer, Crown, Play, RotateCcw, Swords, Volume1, Volume2, VolumeX, X, Star, Flame } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { OpeningNode, OpeningPlugin } from "../../plugins/types.ts";
import { LessonController, multiplier, type Phase } from "../../game/LessonController.ts";
import { getEngine } from "../../engine/StockfishWorkerClient.ts";
import { loadExplorer, type ExplorerTree } from "../../engine/explorer.ts";
import { replayLast, useSpeaking } from "../../audio/VoiceCoach.ts";
import { settingsStore, useLocalStore } from "../../store/localStore.ts";
import { addXp, profilesStore, recordNodeResult, recordThreatSpot } from "../../store/useProfileStore.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import { AdvantageMeter } from "./AdvantageMeter.tsx";
import { rngFromUrl } from "../../game/rng.ts";

const STAGES: { phase: Phase[]; icon: typeof Eye; label: string }[] = [
  { phase: ["blueprint"], icon: Eye, label: "Watch" },
  { phase: ["guided"], icon: Hand, label: "Build" },
  { phase: ["recall"], icon: Brain, label: "Remember" },
  { phase: ["boss", "boss-result", "free", "game-over"], icon: Swords, label: "Boss" },
];

export function LessonRunner({ plugin, node, onExit }: { plugin: OpeningPlugin; node: OpeningNode; onExit: () => void }) {
  const explorerId = node.explorer ?? plugin.explorer;
  const [explorer, setExplorer] = useState<ExplorerTree | null | undefined>(explorerId ? undefined : null);
  useEffect(() => {
    if (explorerId) void loadExplorer(explorerId).then(setExplorer);
  }, [explorerId]);
  if (explorer === undefined) return <div className="h-app grid place-items-center text-slate-400">…</div>;
  return <Lesson plugin={plugin} node={node} explorer={explorer} onExit={onExit} />;
}

function activeThreatStreak() {
  const s = profilesStore.getSnapshot();
  return s.profiles.find((p) => p.id === s.activeId)?.threatStreak ?? 0;
}

function Lesson({ plugin, node, explorer, onExit }: { plugin: OpeningPlugin; node: OpeningNode; explorer: ExplorerTree | null; onExit: () => void }) {
  const ctl = useMemo(
    () =>
      new LessonController(plugin, node, {
        engine: getEngine(),
        explorer,
        threatStreak: activeThreatStreak,
        onThreatSpot: recordThreatSpot,
        onFinished: (stars, persona, xp) => {
          recordNodeResult(node.id, stars, persona === "tournament-challenger");
          addXp(xp);
        },
        rng: rngFromUrl(),
      }),
    [plugin, node, explorer],
  );
  const s = useSyncExternalStore(ctl.subscribe, ctl.getSnapshot);
  const settings = useLocalStore(settingsStore);
  const speaking = useSpeaking();

  useEffect(() => {
    void getEngine().warmUp();
    void ctl.startBlueprint();
    return () => ctl.dispose();
  }, [ctl]);

  useEffect(() => {
    if ((s.stars?.total === 3 && s.phase === "boss-result") || s.outcome === "won") void confetti({ particleCount: 140, spread: 75, origin: { y: 0.6 } });
  }, [s.stars, s.phase, s.outcome]);

  const stageIndex = STAGES.findIndex((st) => st.phase.includes(s.phase));
  const playing = ["guided", "recall", "boss", "free"].includes(s.phase);
  const kid = ctl.kidColor;
  const accent = { emerald: "bg-emerald-500", amber: "bg-amber-500", sapphire: "bg-blue-500", crimson: "bg-rose-600" }[plugin.accentTheme];

  return (
    <div
      className="h-app flex flex-col landscape:flex-row gap-3 p-3"
      data-testid="lesson"
      data-phase={s.phase}
      data-busy={s.busy ? "1" : "0"}
      data-fen={s.fen}
      data-dangers={s.threat?.dangers.map((d) => d.square).join(" ") ?? ""}
    >
      {/* Board */}
      <div className="board-stage flex-1">
        <div className="board-box">
          <ChessgroundBoard
            fen={s.fen}
            orientation={kid}
            turnColor={s.fen.split(" ")[1] === "b" ? "b" : "w"}
            movableColor={playing && !s.busy ? kid : null}
            dests={s.dests}
            lastMove={s.lastMove}
            shapes={s.shapes}
            onMove={(from, to) => void ctl.kidMove(from, to)}
            onSquareTap={s.threat ? (sq) => ctl.tapSquare(sq) : undefined}
          />
        </div>
      </div>

      {/* Side panel */}
      <div className="flex shrink-0 flex-col gap-3 landscape:w-72">
        <div className="flex items-center gap-2">
          <button className="btn grid h-[60px] w-[60px] place-items-center bg-slate-700" onClick={onExit} aria-label="back to map">
            <X size={30} />
          </button>
          <div className="flex-1" />
          <button className={`btn grid h-[60px] w-[60px] place-items-center ${speaking ? "bg-sky-500" : "bg-sky-700"}`} onClick={replayLast} aria-label="say it again">
            <Volume2 size={30} />
          </button>
          <button className="btn grid h-[60px] w-[60px] place-items-center bg-slate-700" onClick={() => settingsStore.update((x) => ({ ...x, voiceMuted: !x.voiceMuted }))} aria-label={settings.voiceMuted ? "turn voice on" : "turn voice off"}>
            {settings.voiceMuted ? <VolumeX size={28} className="text-rose-400" /> : <Volume1 size={28} />}
          </button>
        </div>

        <div className="flex justify-center gap-3" aria-label="lesson stages">
          {STAGES.map((st, i) => {
            const Icon = st.icon;
            return (
              <div key={st.label} title={st.label} className={`grid h-12 w-12 place-items-center rounded-full ${i < stageIndex ? accent : i === stageIndex ? `${accent} ring-4 ring-white/70` : "bg-slate-700/70"}`}>
                <Icon size={24} />
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-panel/80 px-4 py-2">
          <div className="text-lg font-extrabold">{node.title}</div>
          <div className="flex items-center gap-1 text-amber-400" aria-label="combo">
            <Flame size={24} />
            <span className="text-2xl font-black">{multiplier(s.streak)}×</span>
          </div>
        </div>

        {(s.phase === "boss" || s.phase === "free" || s.phase === "boss-result") && <AdvantageMeter cp={s.meterCp} kidColor={kid} />}

        {s.threat && (
          <div className="flex items-center gap-3 rounded-2xl bg-rose-600/90 px-4 py-3 text-xl font-black" role="status">
            <Eye size={30} /> Tap the piece in danger!
          </div>
        )}

        {s.busy && playing && !s.threat && <div className="text-center text-3xl tracking-widest text-slate-400" aria-label="thinking">• • •</div>}

        <div className="mt-auto flex flex-col gap-3">
          {s.phase === "blueprint" && (
            <>
              <button className={`btn flex items-center justify-center gap-3 text-2xl ${s.blueprintDone ? accent : "bg-slate-700 text-slate-400"}`} onClick={() => void ctl.startStage("guided")} disabled={!s.blueprintDone}>
                <Hammer size={28} /> Let's build it!
              </button>
              {!s.blueprintDone && (
                <button className="btn bg-slate-800 text-lg text-slate-300" onClick={() => void ctl.startStage("guided")}>
                  Skip
                </button>
              )}
            </>
          )}

          {s.phase === "boss-result" && s.stars && (
            <>
              <div className="flex justify-center gap-2" aria-label={`${s.stars.total} stars`}>
                {[s.stars.safe, s.stars.plan, s.stars.ready].map((on, i) => (
                  <Star key={i} size={56} className={on ? "fill-amber-400 text-amber-400" : "text-slate-600"} />
                ))}
              </div>
              <button className="btn flex items-center justify-center gap-3 bg-amber-500 text-2xl text-slate-900" onClick={onExit} disabled={s.busy}>
                <Crown size={28} /> Claim crown
              </button>
              <button className="btn flex items-center justify-center gap-3 bg-sky-600 text-xl" onClick={() => void ctl.keepPlaying()} disabled={s.busy}>
                <Play size={26} /> Keep playing to checkmate!
              </button>
            </>
          )}

          {s.phase === "game-over" && (
            <>
              <div className="text-center text-3xl font-black">{s.outcome === "won" ? "You won!" : s.outcome === "lost" ? "Good fight!" : "Draw"}</div>
              <button className="btn flex items-center justify-center gap-3 bg-sky-600 text-xl" onClick={() => void ctl.startStage("boss")} disabled={s.busy}>
                <RotateCcw size={26} /> Play again
              </button>
              <button className="btn bg-slate-700 text-xl" onClick={onExit}>
                Map
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
