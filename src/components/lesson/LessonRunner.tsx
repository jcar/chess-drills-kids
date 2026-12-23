// The lesson screen: board + stage pips + one big action at a time. Almost no
// reading: icons, the coach's voice, and arrows on the board.

import confetti from "canvas-confetti";
import { ArrowRight, Brain, CircleHelp, Eye, Flame, Gift, Grid3x3, Hand, Hammer, Crown, Medal, Play, Rewind, RotateCcw, Sparkles, Swords, Undo2, Volume1, Volume2, VolumeX, X, Star, TrendingUp } from "lucide-react";
import type { Square } from "chess.js";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { OpeningNode, OpeningPlugin } from "../../plugins/types.ts";
import { LessonController, multiplier, type Phase } from "../../game/LessonController.ts";
import { getEngine } from "../../engine/StockfishWorkerClient.ts";
import { loadExplorer, type ExplorerTree } from "../../engine/explorer.ts";
import { replayLast, useSpeaking } from "../../audio/VoiceCoach.ts";
import { settingsStore, useLocalStore } from "../../store/localStore.ts";
import { activeProfile, addXp, recordMissed, recordNodeResult, recordPlayDay, recordStat, recordThreatSpot, useLevelConfig } from "../../store/useProfileStore.ts";
import { soloChallengeOn } from "../../game/belts.ts";
import { BOSS_NODE_IDS } from "../../plugins/registry.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";
import { ArtImage } from "../ArtImage.tsx";
import { AdvantageMeter } from "./AdvantageMeter.tsx";
import { LEVELS } from "../../game/levels.ts";
import { rngFromUrl } from "../../game/rng.ts";
import { clueMsFromUrl } from "../../game/clues.ts";
import { ClueButton } from "../board/ClueButton.tsx";
import { MoveList } from "../board/MoveList.tsx";
import { CoachCaption } from "../CoachCaption.tsx";
import { IconButton } from "../IconButton.tsx";
import { KeySheet } from "../key/KeySheet.tsx";
import { lessonKey } from "../key/lessonKey.tsx";
import { LookBack } from "./LookBack.tsx";
import { noteText } from "./moveNote.ts";

const STAGES: { phase: Phase[]; icon: typeof Eye; label: string }[] = [
  { phase: ["blueprint"], icon: Eye, label: "Watch" },
  { phase: ["guided"], icon: Hand, label: "Build" },
  { phase: ["recall"], icon: Brain, label: "Remember" },
  { phase: ["boss", "boss-result", "free", "game-over", "real-board"], icon: Swords, label: "Boss" },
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


function Lesson({ plugin, node, explorer, onExit }: { plugin: OpeningPlugin; node: OpeningNode; explorer: ExplorerTree | null; onExit: () => void }) {
  const ctl = useMemo(
    () =>
      new LessonController(plugin, node, {
        engine: getEngine(),
        explorer,
        level: () => activeProfile().level,
        threatStreak: () => activeProfile().threatStreak,
        onThreatSpot: (first) => {
          recordThreatSpot(first);
          recordStat("threats");
        },
        onMissed: recordMissed,
        onFinished: (stars, persona, xp, extra) => {
          addXp(xp);
          return recordNodeResult(node.id, stars, persona === "tournament-challenger", extra);
        },
        onStat: (kind) => recordStat(kind),
        soloChallenge: () => soloChallengeOn(activeProfile(), BOSS_NODE_IDS),
        onClue: () => recordStat("clues"),
        clueMs: clueMsFromUrl(),
        rng: rngFromUrl(),
      }),
    [plugin, node, explorer],
  );
  const s = useSyncExternalStore(ctl.subscribe, ctl.getSnapshot);
  const settings = useLocalStore(settingsStore);
  const speaking = useSpeaking();
  // Captions, notation and book names: on for players who read (Advanced), off otherwise.
  const level = useLevelConfig();

  const [keyOpen, setKeyOpen] = useState(false);
  const [lookingBack, setLookingBack] = useState(false);
  const closeKey = useCallback(() => setKeyOpen(false), []);

  // Touch-move: the piece the player touched first (reset whenever the position changes).
  const [touched, setTouched] = useState<{ fen: string; sq: Square } | null>(null);
  const touchedSq = touched?.fen === s.fen ? touched.sq : null;
  const dests = s.touchMove && touchedSq ? new Map([[touchedSq, s.dests.get(touchedSq) ?? []]]) : s.dests;
  const onSelect = (sq: Square) => {
    if (!s.touchMove || touchedSq || s.busy || s.offer || !s.dests.get(sq)?.length) return;
    setTouched({ fen: s.fen, sq });
    ctl.touched();
  };

  useEffect(() => {
    recordPlayDay();
    void getEngine().warmUp();
    void ctl.startBlueprint();
    return () => ctl.dispose();
  }, [ctl]);

  useEffect(() => {
    if ((s.stars?.total === 3 && s.phase === "boss-result") || s.outcome === "won") void confetti({ particleCount: 140, spread: 75, origin: { y: 0.6 } });
  }, [s.stars, s.phase, s.outcome]);

  const stageIndex = STAGES.findIndex((st) => st.phase.includes(s.phase));
  const playing = ["guided", "recall", "boss", "free"].includes(s.phase);
  // Knight-Bot's pose: point at a prompt, "oops" at an undo offer, cheer good results, else the last move's mood.
  const pose = s.threat || s.hunt || s.clue > 0 || s.phase === "real-board" ? "point" : s.offer ? "oops" : s.phase === "boss-result" || s.phase === "game-over" ? (s.stars && s.stars.total >= 2) || s.outcome === "won" ? "cheer" : "happy" : s.mood;
  const HuntIcon = s.hunt?.kind === "mate" ? Crown : s.hunt?.kind === "recapture" ? RotateCcw : Gift;
  const player = ctl.playerColor;
  const shapes = useMemo(() => {
    // The same arrow can come from the hint, the coach's correction and a clue: draw it once, the latest on top.
    const all = [...s.hintShapes, ...s.shapes, ...s.clueShapes];
    const at = new Map(all.map((sh, i) => [`${sh.orig}${sh.dest ?? ""}`, i]));
    return all.filter((sh, i) => at.get(`${sh.orig}${sh.dest ?? ""}`) === i);
  }, [s.hintShapes, s.shapes, s.clueShapes]);
  const solo = s.cluesUsed === 0 && !!s.stars && s.stars.total >= 2;
  const accent = { emerald: "bg-emerald-500", amber: "bg-amber-500", sapphire: "bg-blue-500", crimson: "bg-rose-600" }[plugin.accentTheme];

  if (lookingBack && s.moments.length) return <LookBack moments={s.moments} playerColor={player} planMissed={!!s.stars && !s.stars.plan} onDone={() => setLookingBack(false)} />;

  const lookBackButton = s.moments.length > 0 && (
    <button className="btn flex items-center justify-center gap-3 bg-violet-600 text-2xl" onClick={() => setLookingBack(true)} disabled={s.busy} data-testid="open-look-back">
      <Rewind size={28} /> Look back
    </button>
  );
  return (
    <div
      className="h-app mx-auto landscape:max-w-[calc(100dvh+19.5rem)] flex flex-col landscape:flex-row gap-3 p-3"
      data-testid="lesson"
      data-phase={s.phase}
      data-busy={s.busy ? "1" : "0"}
      data-fen={s.fen}
      data-dangers={s.threat?.dangers.map((d) => d.square).join(" ") ?? ""}
      data-hunt={s.hunt?.kind ?? ""}
      data-answers={s.hunt?.answers.join(" ") ?? ""}
      data-offer={s.offer ? "1" : "0"}
      data-touch={s.touchMove ? "1" : "0"}
      data-hint={s.hintShapes.filter((sh) => sh.dest).map((sh) => `${sh.orig}${sh.dest}`).join(" ")}
      data-advice={s.adviceMove ?? ""}
      data-verdict={s.note?.verdict ?? ""}
      data-graded={s.graded}
    >
      {keyOpen && <KeySheet title="What everything means" groups={lessonKey({ takeBacks: LEVELS[s.level].takeBacks, touchMove: LEVELS[s.level].touchMove, reads: level.notation })} onClose={closeKey} />}
      {/* Board */}
      <div className="board-stage flex-1" data-clue={s.clue}>
        <div className="board-box">
          <ChessgroundBoard
            fen={s.fen}
            orientation={player}
            turnColor={s.fen.split(" ")[1] === "b" ? "b" : "w"}
            movableColor={playing && !s.busy && !s.offer ? player : null}
            dests={dests}
            lastMove={s.lastMove}
            shapes={shapes}
            onMove={(from, to) => void ctl.playerMove(from, to)}
            onSquareTap={s.threat ? (sq) => ctl.tapSquare(sq) : undefined}
            onSelect={onSelect}
          />
        </div>
      </div>

      {/* Side panel */}
      <div className="flex shrink-0 flex-col gap-3 landscape:w-72">
        {/* Landscape: the lesson's controls on one row, the player's help on the next. Portrait: all on one row, around the coach. */}
        <div className="flex items-center gap-2 landscape:grid landscape:grid-cols-4">
          <IconButton icon={X} label="Exit" name="exit, back to map" onClick={onExit} />
          <button className="flex min-w-0 flex-1 justify-center landscape:hidden" onClick={replayLast} aria-label="coach, say it again" data-mood={pose}>
            <ArtImage name={`coach.${pose}`} size={84} className={`-my-3 drop-shadow-xl transition-transform duration-200 ${speaking ? "scale-110" : ""}`} fallback={<span />} />
          </button>
          <IconButton icon={Volume2} label="Again" name="say it again" onClick={replayLast} look={speaking ? "bg-sky-500" : "bg-sky-700"} />
          <IconButton
            icon={settings.voiceMuted ? VolumeX : Volume1}
            label="Sound"
            name={settings.voiceMuted ? "turn voice on" : "turn voice off"}
            onClick={() => settingsStore.update((x) => ({ ...x, voiceMuted: !x.voiceMuted }))}
            iconClass={settings.voiceMuted ? "text-rose-400" : ""}
          />
          <IconButton icon={CircleHelp} label="Key" name="what everything means" onClick={() => setKeyOpen(true)} testId="open-key" />
          {playing && (
            <div className="contents landscape:col-span-4 landscape:grid landscape:grid-cols-3 landscape:gap-2">
              <IconButton
                icon={Undo2}
                label={s.phase === "boss" ? `Back (${s.takeBacksLeft})` : "Back"}
                name={s.phase === "boss" ? `undo my last move, ${s.takeBacksLeft} left` : "undo my last move"}
                onClick={() => ctl.goBack()}
                disabled={!s.canGoBack}
                look={s.canGoBack ? "bg-violet-600" : "bg-slate-700 text-slate-400"}
                testId="go-back"
              />
              <IconButton icon={Sparkles} label="Why?" name="why this move" onClick={() => ctl.askWhy()} disabled={!s.why} look={s.why ? "bg-emerald-600" : "bg-slate-700 text-slate-400"} testId="ask-why" />
              <ClueButton step={s.clue} ready={s.clueReady} pulse={s.cluePulse} onTap={() => ctl.askClue()} />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:portrait:flex-row sm:portrait:items-center">
          <div className="flex shrink-0 justify-center gap-2" aria-label="lesson stages">
            {STAGES.map((st, i) => {
              const Icon = st.icon;
              return (
                <div key={st.label} className="flex w-16 flex-col items-center gap-1" aria-current={i === stageIndex ? "step" : undefined}>
                  <div className={`grid h-11 w-11 place-items-center rounded-full ${i < stageIndex ? accent : i === stageIndex ? `${accent} ring-4 ring-white/70` : "bg-slate-700/70"}`}>
                    <Icon size={22} />
                  </div>
                  <span className={`text-[12px] leading-none font-extrabold ${i === stageIndex ? "text-white" : "text-slate-400"}`}>{st.label}</span>
                </div>
              );
            })}
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-between rounded-2xl bg-panel/80 px-4 py-2">
            <div className="min-w-0">
              <div className="text-lg leading-tight font-extrabold">{node.title}</div>
              {level.notation && node.bookName && (
                <div className="text-sm leading-tight font-semibold text-slate-400" data-testid="book-name">
                  {node.bookName}
                </div>
              )}
            </div>
            <div className="flex shrink-0 flex-col items-center text-amber-400" aria-label="combo">
              <span className="flex items-center gap-1">
                <Flame size={22} />
                <span className="text-xl leading-none font-black">{multiplier(s.streak)}×</span>
              </span>
              <span className="mt-0.5 text-[12px] leading-none font-extrabold text-slate-400">Combo</span>
            </div>
          </div>
        </div>

        {level.captions ? (
          // With captions the coach is small and its words sit beside it.
          <div className="flex items-start gap-2">
            <button className="hidden shrink-0 landscape:block" onClick={replayLast} aria-label="coach, say it again" tabIndex={-1}>
              <ArtImage name={`coach.${pose}`} size={72} className={`drop-shadow-xl transition-transform duration-200 ${speaking ? "scale-110" : ""}`} fallback={<span />} />
            </button>
            <CoachCaption className="min-w-0 flex-1" />
          </div>
        ) : (
          // Landscape has room for a bigger coach.
          <button className="hidden justify-center landscape:flex" onClick={replayLast} aria-label="coach, say it again" tabIndex={-1}>
            <ArtImage name={`coach.${pose}`} size={150} className={`drop-shadow-xl transition-transform duration-200 ${speaking ? "scale-110" : ""}`} fallback={<span />} />
          </button>
        )}

        {level.notation && s.phase !== "boss-result" && s.phase !== "game-over" && (
          <div className="flex flex-col gap-2 sm:portrait:flex-row">
            <div className="min-w-0 flex-1">
              <MoveList startFen={s.movesFrom} moves={s.moves} />
            </div>
            {playing && (
              // A fixed height, so the panel doesn't jump as notes come and go.
              <p className="min-h-10 min-w-0 px-1 text-[15px] leading-5 font-semibold text-slate-300 sm:portrait:flex-1 sm:portrait:self-center" data-testid="move-note">
                {s.note ? noteText(s.note) : ""}
              </p>
            )}
          </div>
        )}

        {(s.phase === "boss" || s.phase === "free" || s.phase === "boss-result") && (
          <div>
            <div className="mb-1 flex justify-between px-1 text-[12px] leading-none font-extrabold text-slate-400" aria-hidden>
              <span>You</span>
              <span>Who's ahead</span>
              <span>Them</span>
            </div>
            <AdvantageMeter cp={s.meterCp} playerColor={player} />
          </div>
        )}

        {s.phase === "boss" && (
          <div className="flex flex-col items-center gap-2">
            <div className="flex flex-wrap justify-center gap-1.5" aria-label={`move ${s.playerMoves} of ${s.bossMoves}`}>
              {Array.from({ length: s.bossMoves }, (_, i) => (
                <div key={i} className={`h-3.5 w-3.5 rounded-full ${i < s.playerMoves ? "bg-amber-400" : "bg-slate-700"}`} />
              ))}
            </div>
            <div className="flex items-center gap-3 text-[13px] leading-none font-extrabold text-slate-300">
              <span>
                Move {Math.min(s.playerMoves + 1, s.bossMoves)} of {s.bossMoves}
              </span>
              {s.touchMove && (
                <span className="flex items-center gap-1 text-sky-300">
                  <Hand size={18} /> Touch-move
                </span>
              )}
            </div>
          </div>
        )}

        {s.threat && (
          <div className="flex items-center gap-3 rounded-2xl bg-rose-600/90 px-4 py-3 text-xl font-black" role="status">
            <Eye size={30} /> Tap the piece in danger!
          </div>
        )}

        {s.hunt && !s.threat && (
          <div className="flex items-center gap-3 rounded-2xl bg-amber-500/90 px-4 py-3 text-xl font-black text-slate-900" role="status">
            <HuntIcon size={30} /> {s.hunt.kind === "mate" ? "Find checkmate!" : s.hunt.kind === "recapture" ? "Take it back!" : "Find the free piece!"}
          </div>
        )}

        {s.offer && (
          <div className="flex gap-3" role="group" aria-label="take it back?">
            <button className="btn flex flex-1 items-center justify-center gap-2 bg-amber-500 text-xl text-slate-900" onClick={() => ctl.acceptTakeBack()} aria-label="take it back">
              <Undo2 size={30} /> Undo
            </button>
            <button className="btn flex flex-1 items-center justify-center gap-2 bg-slate-700 text-xl" onClick={() => void ctl.declineTakeBack()} aria-label="keep my move">
              <Play size={28} /> Keep
            </button>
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
              <div className="flex items-center justify-center gap-2">
                <div className="flex justify-center gap-2" aria-label={`${s.stars.total} stars`}>
                  {([["Safe", s.stars.safe], ["Plan", s.stars.plan], ["Ready", s.stars.ready]] as const).map(([name, on]) => (
                    <div key={name} className="flex flex-col items-center gap-1">
                      <Star size={56} className={on ? "fill-amber-400 text-amber-400" : "text-slate-600"} />
                      <span className={`text-sm leading-none font-extrabold ${on ? "text-amber-300" : "text-slate-400"}`}>{name}</span>
                    </div>
                  ))}
                </div>
                {solo && (
                  <div className="flex flex-col items-center rounded-2xl bg-violet-600 px-2 py-1 shadow-lg" data-testid="solo-badge" aria-label="solo, no clues">
                    <Medal size={30} className="text-amber-300" />
                    <span className="text-sm font-black">Solo!</span>
                  </div>
                )}
              </div>
              {s.levelChange === "up" && (
                <div className="flex items-center justify-center gap-2 text-xl font-black text-emerald-300">
                  <TrendingUp size={28} /> Level up!
                </div>
              )}
              {/* Landscape: the two main choices full width, the extras side by side. Portrait: two by two, so the board stays big. */}
              <div className="grid grid-cols-2 gap-3 landscape:*:first:col-span-2">
              {lookBackButton}
              <button className={`btn flex items-center justify-center gap-3 bg-amber-500 text-2xl text-slate-900 ${lookBackButton ? "landscape:col-span-2" : "col-span-2"}`} onClick={onExit} disabled={s.busy}>
                <Crown size={28} /> Claim crown
              </button>
              <button className="btn flex items-center justify-center gap-1.5 bg-emerald-700 text-base sm:portrait:text-xl" onClick={() => void ctl.startRealBoard()} disabled={s.busy} aria-label="set it up on a real board">
                <Grid3x3 size={22} /> Real board
              </button>
              <button className="btn flex items-center justify-center gap-1.5 bg-sky-600 text-base sm:portrait:text-xl" onClick={() => void ctl.keepPlaying()} disabled={s.busy} aria-label="Keep playing to checkmate!">
                <Play size={22} /> Play on
              </button>
              </div>
            </>
          )}

          {s.phase === "real-board" && s.realBoard && (
            <>
              <div className="flex flex-wrap justify-center gap-1.5" aria-label={`step ${s.realBoard.step} of ${s.realBoard.total}`}>
                {Array.from({ length: s.realBoard.total }, (_, i) => (
                  <div key={i} className={`h-4 w-4 rounded-full ${i < s.realBoard!.step ? "bg-emerald-400" : "bg-slate-700"}`} />
                ))}
              </div>
              {!s.realBoard.done ? (
                <button className="btn flex items-center justify-center gap-3 bg-emerald-500 text-2xl text-slate-900" onClick={() => void ctl.realBoardNext()} disabled={s.busy} aria-label="I did it, next move">
                  <ArrowRight size={30} /> Next
                </button>
              ) : (
                <button className="btn flex items-center justify-center gap-3 bg-amber-500 text-2xl text-slate-900" onClick={onExit}>
                  <Crown size={28} /> Done
                </button>
              )}
            </>
          )}

          {s.phase === "game-over" && (
            <>
              <div className="text-center text-3xl font-black">{s.outcome === "won" ? "You won!" : s.outcome === "lost" ? "Good fight!" : "Draw"}</div>
              {lookBackButton}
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
