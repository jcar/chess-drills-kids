// One lesson node, start to finish (SPEC §6, reworked in §12 round 2):
//   Blueprint → Guided → Cold Recall → Boss game (12 moves, or 8 once the plan is
//   built) → stars → Keep Playing, plus the "set it up on your real board" step.
// A plain class (no React) so the async engine flow is easy to follow and to
// cancel: every async step checks `run`, which bumps on each stage change.
import { Chess, type Color, type Square } from "chess.js";
import { CORE } from "../lines/core.ts";
import { PROGRESS } from "../lines/progress.ts";
import { gradeMove, type Grade, type Hunt, type LastMove, type Stage, type Verdict } from "../engine/CoachEvaluator.ts";
import { chooseBotMove } from "../engine/BotAdapter.ts";
import { COACH } from "../engine/config.ts";
import type { ExplorerTree } from "../engine/explorer.ts";
import { newDangers, type Danger } from "../engine/threats.ts";
import type { EngineLike } from "../engine/uci.ts";
import { legalDests, sanList, START_FEN } from "../chess/position.ts";
import type { DrawableShape, OpeningNode, OpeningPlugin, Persona, VoiceLine } from "../plugins/types.ts";
import type { MissedPosition, MissKind } from "../store/useProfileStore.ts";
import { isSpeaking, onSpeakingChange, speak, stopSpeaking } from "../audio/VoiceCoach.ts";
import { sfx } from "../audio/SoundEngine.ts";
import { LEVELS, type Level } from "./levels.ts";
import { advise, bookHint, type Advice } from "./advice.ts";
import { pickMoments, played, type Moment, type PlayedMove } from "./lookBack.ts";
import { clueLine, clueShapes, moveClue, NO_SHAPES, threatClue, wrongStep, type Clue, type ClueStep } from "./clues.ts";

/** Which coach pose to show beside the voice. */
export type CoachMood = "happy" | "cheer" | "think" | "oops";

export type Phase = "blueprint" | "guided" | "recall" | "boss" | "boss-result" | "free" | "game-over" | "real-board";

export interface StarResult {
  safe: boolean;
  plan: boolean;
  ready: boolean;
  total: number;
}

export interface LessonState {
  phase: Phase;
  fen: string;
  dests: Map<Square, Square[]>;
  lastMove?: [Square, Square];
  shapes: DrawableShape[];
  /** Board locked: engine thinking or animating. */
  busy: boolean;
  blueprintDone: boolean;
  playerMoves: number;
  /** Player moves in this boss game. */
  bossMoves: number;
  /** Great moves in a row. */
  streak: number;
  xp: number;
  /** Serious mistakes in the boss game (taken back or not). */
  blunders: number;
  /** Engine eval, player's view. */
  meterCp: number;
  threat: { dangers: Danger[]; tries: number } | null;
  /** A pre-move prompt: "Something's free!", "You can checkmate!", "Take it back!". */
  hunt: Hunt | null;
  /** Boss/free: a take-back is on offer for the move just played. */
  offer: boolean;
  takeBacksLeft: number;
  /** Boss games at Club level: a touched piece must move. */
  touchMove: boolean;
  /** The boss game's plan was built at some point. */
  planBuilt: boolean;
  stars: StarResult | null;
  /** The boss game's moves worth another look, once it is over (game/lookBack.ts). */
  moments: Moment[];
  outcome: "won" | "lost" | "draw" | null;
  persona: Persona;
  level: Level;
  levelChange: "up" | "down" | null;
  /** The coach's reaction to the last graded move. */
  mood: CoachMood;
  /** Clues shown in this stage (a boss game with none is a "solo" win): one per position. */
  cluesUsed: number;
  /** The clue ladder at the player's current position: 0 none, 1 the piece glows, 2 the move. */
  clue: ClueStep;
  /** Drawn on top of `shapes` while a clue is up. */
  clueShapes: DrawableShape[];
  /** Boss games without auto clues: the player has waited a while, so the clue button pulses. */
  cluePulse: boolean;
  /** The player is to move and may ask for a clue. */
  clueReady: boolean;
  /** The real-board walkthrough: next step and how many player moves it has. */
  realBoard: { step: number; total: number; done: boolean } | null;
  /** Guided: the arrow for the move the coach stands behind here (see game/advice.ts). Drawn on top of `shapes`. */
  hintShapes: DrawableShape[];
  /** Why the move on show here (Guided's arrow, or a full clue), for the "Why?" button. */
  why: VoiceLine | null;
  /** The player may take their last move back (the Back button). */
  canGoBack: boolean;
  /** The last move the coach graded, for players who read: what it was and what was stronger. */
  note: MoveNote | null;
  /** Moves graded in this stage (for tests: tells one grade from the next). */
  graded: number;
  /** The move the coach stands behind here, once known (for tests; never drawn from this). */
  adviceMove: string | null;
  /** The moves on the board, in SAN, from `movesFrom` (shown at levels with notation). */
  moves: string[];
  /** The position `moves` start from. */
  movesFrom: string;
}

/** A graded move in words (shown at levels with notation, never spoken). */
export interface MoveNote {
  san: string;
  verdict: Verdict;
  /** The engine's first choice, when the played move was not as good. */
  bestSan: string | null;
  /** The move was taken back (by the coach or the player). */
  undone: boolean;
}

/** What the Back button restores: the position before one of the player's moves. */
interface Step {
  fen: string;
  plies: number;
  history: number;
  prevPlayedCp: number | undefined;
  lastOpp: LastMove | undefined;
  lastMove?: [Square, Square];
  meterCp: number;
  playerMoves: number;
  streak: number;
  xp: number;
  planBuilt: boolean;
}

export interface LessonDeps {
  engine: EngineLike;
  explorer: ExplorerTree | null;
  /** The player's level, read when a stage starts. */
  level: () => Level;
  /** Threat Check spots in a row for this player (fades the check). */
  threatStreak: () => number;
  onThreatSpot: (firstTry: boolean) => void;
  onMissed: (m: Omit<MissedPosition, "id" | "at">) => void;
  /** Returns a level change if finishing this boss game adapted the player's level. */
  onFinished: (stars: number, persona: Persona, xp: number, extra: { clean: boolean; solo: boolean }) => "up" | "down" | null;
  /** A skill shown (belts count these). */
  onStat?: (kind: "free" | "mates" | "realBoard") => void;
  /** The next belt wants a no-clue boss win: the coach says so before boss games. */
  soloChallenge?: () => boolean;
  /** A position got its first clue (the parent sees the count). */
  onClue?: () => void;
  /** Test-only: both clue timers, in ms (instead of the level's). */
  clueMs?: number | null;
  /** Is the coach talking? Clue timers wait while it is. Defaults to the voice coach. */
  speaking?: { now: () => boolean; subscribe: (l: () => void) => () => void };
  rng?: () => number;
}

/** The clue ladder at one position (`key` = FEN + whether a Threat Check is up). */
interface Ladder {
  key: string;
  step: ClueStep;
  wrong: number;
  clue: Clue | null;
  shapes: DrawableShape[];
  pulse: boolean;
  asking: boolean;
}
const ladder = (key = ""): Ladder => ({ key, step: 0, wrong: 0, clue: null, shapes: NO_SHAPES, pulse: false, asking: false });

/** Combo multiplier from a streak of great moves: 1×, 1×, 2×, 3×, 5×. */
export const multiplier = (streak: number) => [1, 1, 2, 3, 5][Math.min(streak, 4)];

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MISS_KINDS: Partial<Record<Grade["verdict"], MissKind>> = {
  blunder: "blunder",
  "missed-recapture": "missed-recapture",
  "missed-gift": "missed-gift",
  "missed-mate": "missed-mate",
};
/** A boss game may end early once the plan is built and the player has made this many moves. */
const BOSS_MIN_MOVES = 8;

export class LessonController {
  state: LessonState;
  private listeners = new Set<() => void>();
  private game: Chess;
  private gameStart: string;
  private history: string[] = [];
  private prevPlayedCp: number | undefined;
  private lastOpp: LastMove | undefined;
  private run = 0;
  private routineGreats = 0;
  private themeGreats = 0;
  private touchSaid = false;
  /** The move waiting on a take-back decision. */
  private pending: { grade: Grade; prevLast?: [Square, Square]; said: Promise<void>; step: Step } | null = null;
  private realMoves: string[] = [];
  private ladder: Ladder = ladder();
  /** The coach's advice at the player's current position (asked for once per position). */
  private advice: { fen: string; p: Promise<Advice>; ready: Advice | null } | null = null;
  /** A lesson-line hint shown before the engine has answered. */
  private adviceRetries = 0;
  private early: { fen: string; shapes: DrawableShape[] } | null = null;
  /** A Threat Check was answered here: the player works out the safe move without an arrow. */
  private noArrowFen = "";
  /** The player's moves that stand, oldest first (the Back button pops one). */
  private steps: Step[] = [];
  /** The boss game's moves that stood, in step with `steps`. */
  private bossLog: PlayedMove[] = [];
  /** Positions in this stage whose find already counted toward a belt. */
  private credited = new Set<string>();
  private clueTimer: ReturnType<typeof setTimeout> | null = null;
  private timerKey = "";
  private cluedFens = new Set<string>();
  private unwatch: (() => void) | null = null;
  private readonly player: Color;
  private readonly plugin: OpeningPlugin;
  private readonly node: OpeningNode;
  private readonly deps: LessonDeps;
  private readonly rng: () => number;

  constructor(plugin: OpeningPlugin, node: OpeningNode, deps: LessonDeps) {
    this.plugin = plugin;
    this.node = node;
    this.deps = deps;
    this.player = plugin.playerColor;
    this.rng = deps.rng ?? Math.random;
    this.game = new Chess(node.startingFen);
    this.gameStart = node.startingFen;
    const level = deps.level();
    this.state = {
      phase: "blueprint",
      fen: this.game.fen(),
      dests: new Map(),
      shapes: [],
      busy: true,
      blueprintDone: false,
      playerMoves: 0,
      bossMoves: node.bossMoves ?? 12,
      streak: 0,
      xp: 0,
      blunders: 0,
      mood: "happy",
      cluesUsed: 0,
      clue: 0,
      clueShapes: NO_SHAPES,
      cluePulse: false,
      clueReady: false,
      meterCp: 0,
      threat: null,
      hunt: null,
      offer: false,
      takeBacksLeft: LEVELS[level].takeBacks,
      touchMove: false,
      planBuilt: false,
      stars: null,
      moments: [],
      outcome: null,
      persona: "club-starter",
      level,
      levelChange: null,
      realBoard: null,
      hintShapes: NO_SHAPES,
      why: null,
      canGoBack: false,
      note: null,
      graded: 0,
      adviceMove: null,
      moves: [],
      movesFrom: node.startingFen,
    };
  }

  // --- store plumbing for useSyncExternalStore ---
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getSnapshot = () => this.state;
  private set(patch: Partial<LessonState>) {
    this.state = { ...this.state, ...patch };
    this.refreshHint();
    this.refreshClue();
    this.listeners.forEach((l) => l());
  }
  private syncBoard(extra: Partial<LessonState> = {}) {
    this.set({ fen: this.game.fen(), dests: legalDests(this.game), moves: this.game.history(), movesFrom: this.gameStart, ...extra });
  }
  /** A fresh board; the move list starts over from here. */
  private newGame(fen: string) {
    this.game = new Chess(fen);
    this.gameStart = fen;
  }

  get playerColor(): Color {
    return this.player;
  }
  private get cfg() {
    return LEVELS[this.state.level];
  }
  private get stage(): Stage | null {
    const p = this.state.phase;
    return p === "guided" || p === "recall" || p === "boss" || p === "free" ? p : null;
  }

  dispose() {
    this.run++;
    this.clearClueTimer();
    this.unwatch?.();
    this.unwatch = null;
    stopSpeaking();
    this.deps.engine.abortAnalysis();
  }

  // --- Stage 1: Blueprint ---
  async startBlueprint() {
    const run = ++this.run;
    this.watchSpeaking();
    this.newGame(this.node.startingFen);
    this.set({ phase: "blueprint", blueprintDone: false, busy: true, shapes: [], lastMove: undefined });
    this.syncBoard();
    await pause(500);
    for (const step of this.node.blueprintSteps) {
      if (run !== this.run) return;
      const mv = this.game.move(step.moveSan);
      if (mv.captured) sfx.capture();
      else sfx.move();
      this.syncBoard({ lastMove: [mv.from, mv.to], shapes: step.shapes });
      // Opponent moves usually have no line: keep them brisk so the blueprint stays short.
      await (step.voice ? speak(step.voice) : pause(550));
      await pause(300);
    }
    if (run !== this.run) return;
    this.set({ shapes: [] });
    await speak(this.node.blueprintOutro);
    if (run !== this.run) return;
    this.set({ blueprintDone: true });
  }

  // --- Stages 2–4 ---
  async startStage(requested: "guided" | "recall" | "boss") {
    // A boss node (an arena) is just the boss game after its recap.
    const phase = this.node.kind === "boss" ? "boss" : requested;
    const run = ++this.run;
    stopSpeaking();
    this.deps.engine.abortAnalysis();
    this.newGame(this.node.startingFen);
    this.history = [];
    this.prevPlayedCp = undefined;
    this.lastOpp = undefined;
    this.pending = null;
    this.touchSaid = false;
    this.ladder = ladder();
    this.cluedFens.clear();
    this.advice = null;
    this.early = null;
    this.noArrowFen = "";
    this.steps = [];
    this.bossLog = [];
    this.credited.clear();
    this.watchSpeaking();
    const level = this.deps.level();
    const personas = this.node.bossPersonas;
    const persona: Persona = phase === "boss" ? personas[Math.floor(this.rng() * personas.length)] : "club-starter";
    this.set({
      phase,
      level,
      busy: true,
      shapes: [],
      lastMove: undefined,
      playerMoves: 0,
      threat: null,
      hunt: null,
      offer: false,
      takeBacksLeft: LEVELS[level].takeBacks,
      touchMove: phase === "boss" && LEVELS[level].touchMove,
      planBuilt: false,
      stars: null,
      moments: [],
      outcome: null,
      blunders: 0,
      meterCp: 0,
      persona,
      levelChange: null,
      realBoard: null,
      cluesUsed: 0,
      note: null,
      graded: 0,
    });
    this.syncBoard();
    const prompt = phase === "guided" ? this.node.guidedPrompt : phase === "recall" ? this.node.recallPrompt : CORE.bossIntro;
    const solo = phase === "boss" && this.deps.soloChallenge?.() ? [PROGRESS.soloChallenge] : [];
    const said = speak(phase === "guided" ? [CORE.letsBuild, prompt] : [prompt, ...solo]);
    if (this.player === "b" && this.node.leadInOpponentMoveSan) {
      await pause(900);
      if (run !== this.run) return;
      this.playOpponent(this.node.leadInOpponentMoveSan);
    } else if (this.game.turn() !== this.player) {
      await said;
      if (run !== this.run) return;
      await this.botMove(run);
      return;
    }
    this.set({ busy: false, shapes: [] });
    this.prefetch(run);
  }

  // --- The coach's advice: one answer for the arrow, the clue and the grade ---

  /** The advice at `fen` (the player's current position), asked for once. */
  private adviceAt(fen: string): Promise<Advice> {
    if (this.advice?.fen === fen) return this.advice.p;
    const stage = this.stage ?? "free";
    const entry: NonNullable<LessonController["advice"]> = { fen, ready: null, p: advise(this.deps.engine, fen, this.node, { stage, prevPlayedCp: this.prevPlayedCp, last: this.lastOpp, siblings: this.plugin.nodes }, COACH) };
    this.advice = entry;
    void entry.p.then((a) => {
      if (this.advice !== entry) return;
      if (a.aborted) {
        // An interrupted search: ask again shortly if the player is still looking at this position.
        this.advice = null;
        const run = this.run;
        if (this.adviceRetries++ < 3) setTimeout(() => run === this.run && this.game.fen() === fen && !this.advice && void this.adviceAt(fen), 400);
      } else {
        this.adviceRetries = 0;
        entry.ready = a;
        this.set({});
      }
    });
    return entry.p;
  }

  /**
   * Guided's arrow (called from every set()): the advice once the engine has answered.
   * Until then only a move from the lesson's own checked lines is drawn, since that
   * needs no second opinion. Patches state silently.
   */
  private refreshHint() {
    const s = this.state;
    let shapes = NO_SHAPES;
    const fen = this.game.fen();
    if (s.phase === "guided" && !s.busy && !s.offer && !s.threat && this.game.turn() === this.player && fen !== this.noArrowFen) {
      const ready = this.advice?.fen === fen ? this.advice.ready : null;
      if (ready) shapes = ready.shapes;
      else {
        if (this.early?.fen !== fen) this.early = { fen, shapes: bookHint(this.node, fen) ?? NO_SHAPES };
        shapes = this.early.shapes;
      }
    }
    const canGoBack = !!this.stage && !s.busy && !s.offer && !s.threat && this.game.turn() === this.player && this.steps.length > 0 && (s.phase !== "boss" || s.takeBacksLeft > 0);
    const adviceMove = this.advice?.fen === fen ? (this.advice.ready?.move ?? null) : null;
    if (s.hintShapes !== shapes || s.canGoBack !== canGoBack || s.adviceMove !== adviceMove) this.state = { ...s, hintShapes: shapes, canGoBack, adviceMove };
  }

  private playOpponent(san: string) {
    const mv = this.game.move(san);
    this.history.push(mv.san);
    this.lastOpp = { to: mv.to, captured: mv.captured };
    if (mv.captured) sfx.capture();
    else sfx.move();
    this.syncBoard({ lastMove: [mv.from, mv.to] });
    return mv;
  }

  /** Touch-move: the UI reports the first touch of a piece; the coach explains the rule once. */
  touched() {
    if (!this.state.touchMove || this.touchSaid) return;
    this.touchSaid = true;
    void speak(CORE.touchMove);
  }

  async playerMove(from: Square, to: Square) {
    const s = this.state;
    if (s.busy || s.threat || s.offer || this.game.turn() !== this.player || !this.stage) return;
    const run = this.run;
    const stage = this.stage;
    const fenBefore = this.game.fen();
    const prevLast = s.lastMove;
    let mv;
    try {
      mv = this.game.move({ from, to, promotion: "q" });
    } catch {
      this.syncBoard();
      return;
    }
    if (mv.captured) sfx.capture();
    else sfx.move();
    this.syncBoard({ lastMove: [from, to], shapes: [], busy: true, hunt: null });

    const step: Step = { fen: fenBefore, plies: this.game.history().length - 1, history: this.history.length, prevPlayedCp: this.prevPlayedCp, lastOpp: this.lastOpp, lastMove: prevLast, meterCp: s.meterCp, playerMoves: s.playerMoves, streak: s.streak, xp: s.xp, planBuilt: s.planBuilt };
    const advice = await this.adviceAt(fenBefore);
    if (run !== this.run) return;
    const g = await gradeMove(this.deps.engine, fenBefore, mv.lan, { node: this.node, stage, prevPlayedCp: this.prevPlayedCp, lastOpponentMove: this.lastOpp, advice: advice.aborted ? undefined : advice }, COACH);
    if (run !== this.run) return;

    // Score and sounds.
    let { streak, xp, blunders } = this.state;
    const good = g.verdict === "great" || g.verdict === "gift";
    if (good) {
      streak += 1;
      xp += (g.mates ? 50 : 10) * multiplier(streak);
      sfx.chime(multiplier(streak));
    } else if (g.verdict !== "okay") {
      streak = 0;
      if (g.verdict !== "slip") sfx.retry();
    }
    if (stage === "boss" && g.serious) blunders += 1;
    const mood: CoachMood = good ? "cheer" : g.serious || MISS_KINDS[g.verdict] ? "oops" : g.verdict === "okay" ? "happy" : "think";
    const better = g.verdict !== "great" && g.verdict !== "gift" && g.bestSan !== g.san ? g.bestSan : null;
    this.set({ shapes: g.shapes, streak, xp, blunders, mood, note: g.aborted ? null : { san: g.san, verdict: g.verdict, bestSan: better, undone: g.undo }, graded: this.state.graded + 1 });

    // Belts count each find once, even if the player takes it back and plays it again.
    if (!g.aborted && (g.verdict === "gift" || g.mates) && !this.credited.has(fenBefore)) {
      this.credited.add(fenBefore);
      if (g.verdict === "gift") this.deps.onStat?.("free");
      if (g.mates) this.deps.onStat?.("mates");
    }

    const kind = MISS_KINDS[g.verdict];
    if (kind && !g.aborted) {
      this.deps.onMissed({ fen: fenBefore, playerColor: this.player, kind, playedSan: g.san, bestSan: g.bestSan, nodeId: this.node.id, context: { prevPlayedCp: step.prevPlayedCp, last: step.lastOpp } });
    }

    // Practice stages: show, explain, rewind.
    if (g.undo) {
      await this.rewind(run, g, prevLast);
      return;
    }

    // Boss and free play: a serious mistake offers a take-back.
    if (g.serious && (stage === "boss" || stage === "free")) {
      const free = stage === "free";
      if (free || this.state.takeBacksLeft > 0) {
        const said = speak([g.line, CORE.takeBackAsk].filter(Boolean) as VoiceLine[]);
        this.pending = { grade: g, prevLast, said, step };
        this.set({ offer: true, busy: false });
        return;
      }
      const said = speak([g.line, CORE.takeBackNone].filter(Boolean) as VoiceLine[]);
      return this.proceed(run, g, said, step);
    }

    return this.proceed(run, g, this.say(g, stage), step);
  }

  /** What the coach says after a move that stands. */
  private say(g: Grade, stage: Stage): Promise<void> {
    if (g.mates) return Promise.resolve();
    const practice = stage === "guided" || stage === "recall";
    let line: VoiceLine | null = null;
    if (g.verdict === "great" || g.verdict === "gift") {
      const streak = this.state.streak;
      if (g.praise) line = g.praise;
      else if (streak === 5) line = CORE.combo5;
      else if (streak === 3) line = CORE.combo3;
      else if (practice && this.node.isThemeMove && g.isTheme && this.themeGreats++ % 2 === 0) line = CORE.plan;
      else if (this.routineGreats++ % 3 === 0) line = CORE.great[Math.floor(this.routineGreats / 3) % CORE.great.length];
    } else if (practice || g.verdict === "principle" || (g.verdict === "habit" && g.line)) {
      // In boss games only principles and habits speak up; misses are saved for review.
      line = g.line;
    }
    return speak(line);
  }

  /** Practice-stage undo. A blunder plays the opponent's punishing reply first, then rewinds. */
  private async rewind(run: number, g: Grade, prevLast?: [Square, Square]) {
    let undos = 1;
    if (g.verdict === "blunder" && g.refutationUci) {
      await pause(450);
      if (run !== this.run) return;
      try {
        const r = this.game.move({ from: g.refutationUci.slice(0, 2), to: g.refutationUci.slice(2, 4), promotion: g.refutationUci[4] ?? "q" });
        if (r.captured) sfx.capture();
        else sfx.move();
        this.syncBoard({ lastMove: [r.from, r.to], shapes: g.shapes });
        undos = 2;
      } catch {
        /* the line didn't apply: just explain */
      }
    }
    await Promise.all([speak(g.line), pause(1600)]);
    if (run !== this.run) return;
    for (let i = 0; i < undos; i++) this.game.undo();
    this.syncBoard({ lastMove: prevLast, shapes: g.afterShapes, busy: false });
    this.wrongTry();
  }

  /** Boss/free: the player takes the last move back. */
  acceptTakeBack() {
    const p = this.pending;
    if (!this.state.offer || !p) return;
    this.pending = null;
    stopSpeaking();
    this.game.undo();
    const left = this.state.phase === "boss" ? this.state.takeBacksLeft - 1 : this.state.takeBacksLeft;
    sfx.move();
    const note = this.state.note;
    this.syncBoard({ lastMove: p.prevLast, shapes: p.grade.afterShapes.length ? p.grade.afterShapes : p.grade.shapes, offer: false, takeBacksLeft: left, busy: false, note: note ? { ...note, undone: true } : null });
  }

  /**
   * The Back button: the player's last move comes back, with the reply to it. Free while
   * practicing and in free play; in a boss game it uses one of the game's take-backs.
   */
  goBack() {
    if (!this.state.canGoBack) return;
    const step = this.steps.pop();
    if (!step) return;
    if (this.bossLog.at(-1)?.fen === step.fen) this.bossLog.pop();
    const run = ++this.run;
    stopSpeaking();
    this.deps.engine.abortAnalysis();
    while (this.game.history().length > step.plies) this.game.undo();
    this.history.length = step.history;
    this.prevPlayedCp = step.prevPlayedCp;
    this.lastOpp = step.lastOpp;
    this.pending = null;
    this.advice = null;
    this.noArrowFen = "";
    sfx.move();
    const boss = this.state.phase === "boss";
    this.syncBoard({
      lastMove: step.lastMove,
      shapes: [],
      busy: false,
      hunt: null,
      threat: null,
      offer: false,
      note: null,
      mood: "think",
      streak: step.streak,
      xp: step.xp,
      planBuilt: step.planBuilt,
      meterCp: step.meterCp,
      playerMoves: step.playerMoves,
      takeBacksLeft: boss ? this.state.takeBacksLeft - 1 : this.state.takeBacksLeft,
    });
    this.prefetch(run);
  }

  /** Boss/free: the player keeps the move. */
  async declineTakeBack() {
    const p = this.pending;
    if (!this.state.offer || !p) return;
    this.pending = null;
    stopSpeaking();
    this.set({ offer: false, busy: true });
    await this.proceed(this.run, p.grade, Promise.resolve(), p.step);
  }

  /** The move stands: update the game, maybe end the stage, then the bot replies. */
  private async proceed(run: number, g: Grade, said: Promise<void>, step: Step) {
    const last = this.game.history({ verbose: true }).at(-1);
    if (last) this.history.push(last.san);
    this.steps.push(step);
    if (this.state.phase === "boss" && !g.aborted) this.bossLog.push(played(step.fen, g, { prevPlayedCp: step.prevPlayedCp, last: step.lastOpp }));
    this.prevPlayedCp = g.aborted ? this.prevPlayedCp : g.playedCp;
    const playerMoves = this.state.playerMoves + 1;
    this.set({ playerMoves, meterCp: g.aborted ? this.state.meterCp : g.playedCp });

    if (this.game.isGameOver()) {
      await said;
      return this.finishGame(run);
    }

    const p = this.state.phase;
    if (p === "boss" && !this.state.planBuilt && this.node.evaluateStructure(new Chess(this.game.fen()), [...this.history]).achieved) {
      this.set({ planBuilt: true });
    }
    const practiceMoves = p === "guided" ? this.node.stageMoves.guided + this.cfg.guidedExtra : p === "recall" ? this.node.stageMoves.recall : Infinity;
    if ((p === "guided" || p === "recall") && playerMoves >= practiceMoves) {
      await said;
      await pause(500);
      if (run !== this.run) return;
      return this.startStage(p === "guided" ? "recall" : "boss");
    }
    if (p === "boss" && (playerMoves >= this.state.bossMoves || (this.state.planBuilt && playerMoves >= BOSS_MIN_MOVES))) {
      await said;
      if (run !== this.run) return;
      return this.scoreBoss(run);
    }
    await pause(400);
    if (run !== this.run) return;
    await this.botMove(run);
  }

  private async botMove(run: number) {
    this.set({ busy: true });
    const choice = await chooseBotMove({
      fen: this.game.fen(),
      persona: this.state.persona,
      engine: this.deps.engine,
      explorer: this.deps.explorer,
      node: this.node,
      rng: this.rng,
      tempScale: this.cfg.botTempScale,
      hangBonus: this.cfg.botHangBonus,
      hangScale: this.cfg.botHangScale,
      depthBonus: this.cfg.botDepthBonus,
    });
    if (run !== this.run || !choice) return;
    await pause(300);
    if (run !== this.run) return;
    const before = this.game.fen();
    this.playOpponent(choice.san);
    if (this.game.isGameOver()) return this.finishGame(run);

    const dangers = newDangers(before, this.game.fen(), this.player);
    if (this.game.inCheck()) {
      void speak(CORE.checkAbc);
    } else if (dangers.length && this.threatCheckOn()) {
      this.set({ threat: { dangers, tries: 0 }, shapes: [], busy: false });
      void speak(CORE.threatAsk);
      this.prefetch(run, false);
      return;
    }
    this.set({ busy: false, shapes: [] });
    this.prefetch(run);
  }

  /** Ask for the coach's advice at the player's position now; when it lands, maybe prompt a hunt. */
  private prefetch(run: number, hunts = true) {
    const fen = this.game.fen();
    const a = this.adviceAt(fen);
    const p = this.state.phase;
    const on = hunts && (p === "guided" || p === "recall" || (p === "free" && this.cfg.huntsInFreePlay));
    if (!on) return;
    void a.then((advice) => {
      const s = this.state;
      if (run !== this.run || this.game.fen() !== fen || s.busy || s.threat || s.offer || s.hunt) return;
      const hunt = advice.hunt;
      if (!hunt) return;
      this.set({ hunt, shapes: [...hunt.shapes, ...s.shapes] });
      void speak(hunt.line);
    });
  }

  /** Always on while learning; fades as the player keeps spotting threats; never in boss games. */
  private threatCheckOn(): boolean {
    const p = this.state.phase;
    if (p !== "guided" && p !== "recall") return false;
    const streak = this.deps.threatStreak();
    const c = this.cfg;
    if (streak < c.threatAlwaysUntil) return true;
    return this.rng() < (streak < 8 ? c.threatLaterChance[0] : c.threatLaterChance[1]);
  }

  tapSquare(sq: Square) {
    const t = this.state.threat;
    if (!t) return;
    const hit = t.dangers.find((d) => d.square === sq);
    if (hit) {
      sfx.clang();
      this.deps.onThreatSpot(t.tries === 0);
      void speak(CORE.threatRight);
      this.noArrowFen = this.game.fen();
      const arrows: DrawableShape[] = hit.attackers.map((a) => ({ orig: a, dest: sq, brush: "crimson" }));
      this.set({ threat: null, shapes: [{ orig: sq, brush: "emerald" }, ...arrows] });
      return;
    }
    sfx.retry();
    void speak(CORE.threatWrong);
    if (t.tries === 0) this.deps.onMissed({ fen: this.game.fen(), playerColor: this.player, kind: "threat", playedSan: "", bestSan: null, nodeId: this.node.id });
    const arrows: DrawableShape[] = t.dangers.flatMap((d) => d.attackers.map((a) => ({ orig: a, dest: d.square, brush: "crimson" as const })));
    this.set({ threat: { ...t, tries: t.tries + 1 }, shapes: arrows });
    this.wrongTry();
  }

  private computeStars(): StarResult {
    const eval_ = this.state.meterCp;
    const safe = eval_ >= -120;
    const plan = this.state.planBuilt || this.node.evaluateStructure(new Chess(this.game.fen()), [...this.history]).achieved;
    const ready = eval_ >= (this.player === "w" ? -25 : -55) && this.state.blunders === 0;
    return { safe, plan, ready, total: [safe, plan, ready].filter(Boolean).length };
  }

  /**
   * The moves the look-back will show. The smaller mistakes among them join the daily
   * review here; blunders and missed chances were saved when they were played.
   */
  private lookBack(): Moment[] {
    const moments = pickMoments(this.bossLog);
    for (const m of moments) {
      if (m.kind !== "mistake" || MISS_KINDS[m.verdict]) continue;
      this.deps.onMissed({ fen: m.fen, playerColor: this.player, kind: "slip", playedSan: m.san, bestSan: m.bestSan, nodeId: this.node.id, context: { prevPlayedCp: m.prevPlayedCp, last: m.last } });
    }
    return moments;
  }

  private async scoreBoss(run: number) {
    const stars = this.computeStars();
    const moments = this.lookBack();
    this.set({ phase: "boss-result", stars, moments, busy: true, shapes: this.node.evaluateStructure(new Chess(this.game.fen()), [...this.history]).celebrationShapes ?? [] });
    const solo = this.state.cluesUsed === 0;
    const levelChange = this.deps.onFinished(stars.total, this.state.persona, this.state.xp, { clean: this.state.blunders === 0, solo });
    await speak(CORE.bossDone);
    for (let i = 0; i < stars.total; i++) {
      if (run !== this.run) return;
      sfx.star();
      await pause(350);
    }
    if (stars.total === 3) sfx.fanfare();
    if (run !== this.run) return;
    await speak(CORE.stars[stars.total]);
    if (run !== this.run) return;
    if (solo && stars.total >= 2) await speak(PROGRESS.soloWin);
    if (run !== this.run) return;
    if (levelChange === "up") await speak(CORE.levelUp);
    if (run !== this.run) return;
    this.set({ busy: false, levelChange, level: this.deps.level() });
    if (moments.length) void speak(PROGRESS.lookBack.invite);
  }

  /** "Keep playing to checkmate!" after the boss game. */
  async keepPlaying() {
    if (this.state.phase !== "boss-result") return;
    const run = ++this.run;
    this.watchSpeaking();
    this.set({ phase: "free", shapes: [], busy: true, touchMove: false });
    await speak(CORE.keepPlaying);
    if (run !== this.run) return;
    if (this.game.turn() !== this.player) await this.botMove(run);
    else {
      this.set({ busy: false });
      this.prefetch(run);
    }
  }

  private async finishGame(run: number) {
    const outcome = this.game.isCheckmate() ? (this.game.turn() === this.player ? "lost" : "won") : "draw";
    const fromBoss = this.state.phase === "boss";
    if (fromBoss) {
      // The game ended before the boss count: still award stars for the boss game.
      const stars = this.computeStars();
      this.set({ stars, moments: this.lookBack() });
      this.deps.onFinished(outcome === "won" ? 3 : stars.total, this.state.persona, this.state.xp, { clean: this.state.blunders === 0, solo: this.state.cluesUsed === 0 });
    }
    this.set({ phase: "game-over", outcome, busy: true, offer: false, hunt: null });
    if (outcome === "won") sfx.fanfare();
    await speak(outcome === "won" ? CORE.won : outcome === "lost" ? CORE.lost : CORE.draw);
    if (run !== this.run) return;
    this.set({ busy: false });
    if (fromBoss && this.state.moments.length) void speak(PROGRESS.lookBack.invite);
  }

  // --- "Now set it up on your real board!" ---

  /** The world's dream setup, from the plugin's recipe (or this node's blueprint). */
  private recipeMoves(): { start: string; moves: string[] } {
    if (this.plugin.recipe) return { start: START_FEN, moves: sanList(this.plugin.recipe) };
    return { start: this.node.startingFen, moves: this.node.blueprintSteps.map((s) => s.moveSan) };
  }

  async startRealBoard() {
    const run = ++this.run;
    stopSpeaking();
    const { start, moves } = this.recipeMoves();
    this.newGame(start);
    this.realMoves = moves;
    const total = moves.filter((_, i) => (new Chess(start).turn() === "w" ? i % 2 === 0 : i % 2 === 1) === (this.player === "w")).length;
    this.set({ phase: "real-board", busy: true, shapes: [], lastMove: undefined, hunt: null, offer: false, realBoard: { step: 0, total, done: false } });
    this.syncBoard();
    await speak(CORE.realBoard);
    if (run !== this.run) return;
    await this.realBoardAdvance(run);
  }

  /** Play opponent moves automatically, then show an arrow for the player's next move. */
  private async realBoardAdvance(run: number) {
    while (this.game.history().length < this.realMoves.length && this.game.turn() !== this.player) {
      await pause(500);
      if (run !== this.run) return;
      const mv = this.game.move(this.realMoves[this.game.history().length]);
      sfx.move();
      this.syncBoard({ lastMove: [mv.from, mv.to] });
    }
    const next = this.realMoves[this.game.history().length];
    const rb = this.state.realBoard!;
    if (!next) {
      this.deps.onStat?.("realBoard");
      this.set({ realBoard: { ...rb, done: true }, shapes: [], busy: false });
      // A player who reads notation has no grown-up to show: a plain "Nice one!" instead.
      await speak(this.cfg.notation ? CORE.great[2] : CORE.realBoardDone);
      return;
    }
    const mv = new Chess(this.game.fen()).move(next);
    this.set({ shapes: [{ orig: mv.from, dest: mv.to, brush: "sapphire" }], busy: false });
  }

  /** The player made the move on the real board: show it here too. */
  async realBoardNext() {
    const rb = this.state.realBoard;
    if (this.state.phase !== "real-board" || !rb || rb.done || this.state.busy) return;
    const run = this.run;
    const next = this.realMoves[this.game.history().length];
    if (!next) return;
    const mv = this.game.move(next);
    sfx.move();
    this.syncBoard({ lastMove: [mv.from, mv.to], shapes: [], busy: true, realBoard: { ...rb, step: rb.step + 1 } });
    await this.realBoardAdvance(run);
  }

  // --- Clues when stuck ---

  private watchSpeaking() {
    if (this.unwatch) return;
    const sp = this.deps.speaking ?? { now: isSpeaking, subscribe: onSpeakingChange };
    this.unwatch = sp.subscribe(() => this.set({}));
  }
  private speakingNow() {
    return (this.deps.speaking?.now ?? isSpeaking)();
  }
  private get idleMs() {
    return this.deps.clueMs ?? this.cfg.clueIdleMs;
  }
  private get stepMs() {
    return this.deps.clueMs ?? this.cfg.clueStepMs;
  }

  /** The position the player has to solve right now, or null (not their turn, busy, an offer up…). */
  private clueKey(): string | null {
    const s = this.state;
    if (!this.stage || s.busy || s.offer || this.game.turn() !== this.player) return null;
    return `${this.game.fen()}|${s.threat ? "threat" : "move"}`;
  }

  private clearClueTimer() {
    if (this.clueTimer) clearTimeout(this.clueTimer);
    this.clueTimer = null;
    this.timerKey = "";
  }

  /**
   * Keeps the ladder in step with the state (called from every set()): resets it when
   * the position changes, hides it while the player can't move, and (re)arms the idle
   * timer, which never runs while the coach is talking. Patches state silently.
   */
  private refreshClue() {
    const key = this.clueKey();
    if (key && key !== this.ladder.key) this.ladder = ladder(key);
    const L = this.ladder;
    const on = !!key && key === L.key;
    const clue: ClueStep = on ? L.step : 0;
    const shapes = on ? L.shapes : NO_SHAPES;
    const pulse = on && L.pulse;
    const s = this.state;
    // "Why?" explains only a move that is on show, so it never gives one away.
    const ready = this.advice?.ready;
    const arrow = s.hintShapes.some((sh) => sh.dest) || (!!s.hunt?.shapes.length && s.phase === "guided");
    const why = on && !s.threat && ready?.fen === this.game.fen() && (clue === 2 || arrow) ? ready.why : null;
    if (s.clue !== clue || s.clueShapes !== shapes || s.cluePulse !== pulse || s.clueReady !== on || s.why !== why) {
      this.state = { ...s, clue, clueShapes: shapes, cluePulse: pulse, clueReady: on, why };
    }

    // The idle timer.
    let next: { ms: number; fire: () => void } | null = null;
    if (on && !L.asking && L.step < 2 && !this.speakingNow()) {
      if (this.autoClue()) next = { ms: L.step === 0 ? this.idleMs : this.stepMs, fire: () => void this.raiseClue((L.step + 1) as ClueStep) };
      else if (L.step === 0 && !L.pulse)
        next = {
          ms: this.idleMs,
          fire: () => {
            L.pulse = true;
            this.set({});
          },
        };
    }
    const tkey = next ? `${key}|${L.step}|${L.pulse}` : "";
    if (tkey === this.timerKey) return;
    this.clearClueTimer();
    if (!next) return;
    const run = this.run;
    const fire = next.fire;
    this.timerKey = tkey;
    this.clueTimer = setTimeout(() => {
      this.clueTimer = null;
      this.timerKey = "";
      if (run === this.run && this.ladder === L && this.clueKey() === L.key) fire();
    }, next.ms);
  }

  /** What the clue points at, by priority: Threat Check, a hunt, then the plan / best move. */
  private async findClue(): Promise<Clue | null> {
    const s = this.state;
    if (s.threat) return threatClue(s.threat.dangers);
    // The same move the arrow and the grader go by. Usually already asked for by prefetch().
    const uci = (await this.adviceAt(this.game.fen())).move;
    return uci ? moveClue(uci) : null;
  }

  /** Climb the ladder to `to` (if the player is still at the same position). */
  private async raiseClue(to: ClueStep) {
    const L = this.ladder;
    if (L.asking || L.step >= to || this.clueKey() !== L.key) return;
    const run = this.run;
    L.asking = true;
    this.set({});
    const clue = L.clue ?? (await this.findClue());
    L.asking = false;
    if (run !== this.run || this.ladder !== L || this.clueKey() !== L.key || !clue) {
      this.set({});
      return;
    }
    L.clue = clue;
    L.step = to;
    L.pulse = false;
    L.shapes = clueShapes(clue, to);
    const fen = this.game.fen();
    let cluesUsed = this.state.cluesUsed;
    if (!this.cluedFens.has(fen)) {
      this.cluedFens.add(fen);
      cluesUsed += 1;
      this.deps.onClue?.();
    }
    this.set({ cluesUsed });
    void speak(clueLine(to === 1 ? 1 : 2));
  }

  /** Do clues come by themselves here (the level's choice)? If not, the clue button pulses and waits. */
  private autoClue(): boolean {
    const p = this.state.phase;
    const mode = this.cfg.autoClue;
    return mode === "always" || (mode === "practice" && p !== "boss" && p !== "free");
  }

  /** Guided/recall: an undo or a wrong Threat Check tap at the same position. */
  private wrongTry() {
    const L = this.ladder;
    if (this.clueKey() !== L.key) return;
    L.wrong += 1;
    const to = wrongStep(L.wrong, this.cfg.clueAfterWrong);
    if (to <= L.step) return;
    if (this.autoClue()) void this.raiseClue(to);
    else if (L.step === 0 && !L.pulse) {
      L.pulse = true;
      this.set({});
    }
  }

  /** The "Why?" button: the lesson's own reason for the move on show. */
  askWhy() {
    if (this.state.why) void speak(this.state.why);
  }

  /** The lightbulb: one step per tap. */
  askClue() {
    const L = this.ladder;
    if (L.step >= 2 || this.clueKey() !== L.key) return;
    void this.raiseClue((L.step + 1) as ClueStep);
  }

  /** For the UI: which plugin this lesson belongs to. */
  get pluginId() {
    return this.plugin.id;
  }
}
