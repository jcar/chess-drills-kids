// One lesson node, start to finish (SPEC §6):
//   Blueprint → Guided → Cold Recall → Boss spar (8 moves) → stars → Keep Playing.
// A plain class (no React) so the async engine flow is easy to follow and to
// cancel: every async step checks `run`, which bumps on each stage change.

import { Chess, type Color, type Square } from "chess.js";
import { CORE } from "../lines/core.ts";
import { gradeMove, type Stage } from "../engine/CoachEvaluator.ts";
import { chooseBotMove } from "../engine/KidBotAdapter.ts";
import { COACH } from "../engine/config.ts";
import type { ExplorerTree } from "../engine/explorer.ts";
import { newDangers, type Danger } from "../engine/threats.ts";
import type { EngineLike } from "../engine/uci.ts";
import { legalDests } from "../chess/position.ts";
import type { DrawableShape, OpeningNode, OpeningPlugin, Persona } from "../plugins/types.ts";
import { speak, stopSpeaking } from "../audio/VoiceCoach.ts";
import { sfx } from "../audio/SoundEngine.ts";

export type Phase = "blueprint" | "guided" | "recall" | "boss" | "boss-result" | "free" | "game-over";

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
  kidMoves: number;
  /** Great moves in a row. */
  streak: number;
  xp: number;
  /** Blunders tried during the boss spar (each was undone). */
  blunders: number;
  /** Engine eval, kid's view. */
  meterCp: number;
  threat: { dangers: Danger[]; tries: number } | null;
  stars: StarResult | null;
  outcome: "won" | "lost" | "draw" | null;
  persona: Persona;
}

export interface LessonDeps {
  engine: EngineLike;
  explorer: ExplorerTree | null;
  /** Threat Check spots in a row for this kid (fades the check). */
  threatStreak: () => number;
  onThreatSpot: (firstTry: boolean) => void;
  onFinished: (stars: number, persona: Persona, xp: number) => void;
  rng?: () => number;
}

/** Combo multiplier from a streak of great moves: 1×, 1×, 2×, 3×, 5×. */
export const multiplier = (streak: number) => [1, 1, 2, 3, 5][Math.min(streak, 4)];

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class LessonController {
  state: LessonState;
  private listeners = new Set<() => void>();
  private game: Chess;
  private history: string[] = [];
  private prevPlayedCp: number | undefined;
  private run = 0;
  private readonly kid: Color;
  private readonly plugin: OpeningPlugin;
  private readonly node: OpeningNode;
  private readonly deps: LessonDeps;
  private readonly rng: () => number;

  constructor(plugin: OpeningPlugin, node: OpeningNode, deps: LessonDeps) {
    this.plugin = plugin;
    this.node = node;
    this.deps = deps;
    this.kid = plugin.playerColor;
    this.rng = deps.rng ?? Math.random;
    this.game = new Chess(node.startingFen);
    this.state = {
      phase: "blueprint",
      fen: this.game.fen(),
      dests: new Map(),
      shapes: [],
      busy: true,
      blueprintDone: false,
      kidMoves: 0,
      streak: 0,
      xp: 0,
      blunders: 0,
      meterCp: 0,
      threat: null,
      stars: null,
      outcome: null,
      persona: "club-starter",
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
    this.listeners.forEach((l) => l());
  }
  private syncBoard(extra: Partial<LessonState> = {}) {
    this.set({ fen: this.game.fen(), dests: legalDests(this.game), ...extra });
  }

  get kidColor(): Color {
    return this.kid;
  }

  dispose() {
    this.run++;
    stopSpeaking();
    this.deps.engine.abortAnalysis();
  }

  // --- Stage 1: Blueprint ---
  async startBlueprint() {
    const run = ++this.run;
    this.game = new Chess(this.node.startingFen);
    this.set({ phase: "blueprint", blueprintDone: false, busy: true, shapes: [], lastMove: undefined });
    this.syncBoard();
    await pause(500);
    for (const step of this.node.blueprintSteps) {
      if (run !== this.run) return;
      const mv = this.game.move(step.moveSan);
      if (mv.captured) sfx.capture();
      else sfx.move();
      this.syncBoard({ lastMove: [mv.from, mv.to], shapes: step.shapes });
      await (step.voice ? speak(step.voice) : pause(900));
      await pause(300);
    }
    if (run !== this.run) return;
    this.set({ shapes: [] });
    await speak(this.node.blueprintOutro);
    if (run !== this.run) return;
    this.set({ blueprintDone: true });
  }

  // --- Stages 2–4 ---
  async startStage(phase: "guided" | "recall" | "boss") {
    const run = ++this.run;
    stopSpeaking();
    this.deps.engine.abortAnalysis();
    this.game = new Chess(this.node.startingFen);
    this.history = [];
    this.prevPlayedCp = undefined;
    const personas = this.node.bossPersonas;
    const persona: Persona = phase === "boss" ? personas[Math.floor(this.rng() * personas.length)] : "club-starter";
    this.set({ phase, busy: true, shapes: [], lastMove: undefined, kidMoves: 0, threat: null, stars: null, outcome: null, blunders: 0, meterCp: 0, persona });
    this.syncBoard();
    const prompt = phase === "guided" ? this.node.guidedPrompt : phase === "recall" ? this.node.recallPrompt : CORE.bossIntro;
    const said = speak(phase === "guided" ? [CORE.letsBuild, prompt] : prompt);
    if (this.kid === "b" && this.node.leadInOpponentMoveSan) {
      await pause(900);
      if (run !== this.run) return;
      this.playOpponent(this.node.leadInOpponentMoveSan);
    } else if (this.game.turn() !== this.kid) {
      await said;
      if (run !== this.run) return;
      await this.botMove(run);
      return;
    }
    this.set({ busy: false, shapes: this.hints() });
  }

  private hints(): DrawableShape[] {
    return this.state.phase === "guided" ? (this.node.guidedHintShapes?.(new Chess(this.game.fen())) ?? []) : [];
  }

  private playOpponent(san: string) {
    const mv = this.game.move(san);
    this.history.push(mv.san);
    if (mv.captured) sfx.capture();
    else sfx.move();
    this.syncBoard({ lastMove: [mv.from, mv.to] });
    return mv;
  }

  async kidMove(from: Square, to: Square) {
    const s = this.state;
    if (s.busy || s.threat || this.game.turn() !== this.kid || !["guided", "recall", "boss", "free"].includes(s.phase)) return;
    const run = this.run;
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
    this.syncBoard({ lastMove: [from, to], shapes: [], busy: true });

    const stage: Stage = s.phase === "free" ? "free" : (s.phase as Stage);
    const g = await gradeMove(this.deps.engine, fenBefore, mv.lan, { node: this.node, stage, prevPlayedCp: this.prevPlayedCp }, COACH);
    if (run !== this.run) return;

    let { streak, xp, blunders } = this.state;
    if (g.verdict === "great" || g.verdict === "gift") {
      streak += 1;
      xp += 10 * multiplier(streak);
      sfx.chime(multiplier(streak));
    } else if (g.verdict === "blunder" || g.verdict === "habit") {
      streak = 0;
      sfx.retry();
      if (stage === "boss") blunders += 1;
    } else if (g.verdict === "off-plan") {
      sfx.retry();
    }
    this.set({ shapes: g.shapes, streak, xp, blunders });
    const said = speak(g.line);

    if (g.undo) {
      await Promise.all([said, pause(1600)]);
      if (run !== this.run) return;
      this.game.undo();
      this.syncBoard({ lastMove: prevLast, shapes: [...g.shapes.filter((sh) => sh.brush !== "crimson"), ...this.hints()], busy: false });
      return;
    }

    this.history.push(mv.san);
    this.prevPlayedCp = g.aborted ? this.prevPlayedCp : g.playedCp;
    const kidMoves = this.state.kidMoves + 1;
    this.set({ kidMoves, meterCp: g.aborted ? this.state.meterCp : g.playedCp });

    if (this.game.isGameOver()) return this.finishGame(run);

    const p = this.state.phase;
    if ((p === "guided" || p === "recall") && kidMoves >= this.node.stageMoves[p]) {
      await said;
      await pause(500);
      if (run !== this.run) return;
      return this.startStage(p === "guided" ? "recall" : "boss");
    }
    if (p === "boss" && kidMoves >= 8) {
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
    });
    if (run !== this.run || !choice) return;
    await pause(300);
    if (run !== this.run) return;
    const before = this.game.fen();
    this.playOpponent(choice.san);
    if (this.game.isGameOver()) return this.finishGame(run);

    const dangers = newDangers(before, this.game.fen(), this.kid);
    if (this.game.inCheck()) {
      void speak(CORE.checkAbc);
    } else if (dangers.length && this.threatCheckOn()) {
      this.set({ threat: { dangers, tries: 0 }, shapes: [], busy: false });
      void speak(CORE.threatAsk);
      return;
    }
    this.set({ busy: false, shapes: this.hints() });
  }

  /** Always on while learning; fades as the kid keeps spotting threats; never in boss games. */
  private threatCheckOn(): boolean {
    const p = this.state.phase;
    if (p !== "guided" && p !== "recall") return false;
    const streak = this.deps.threatStreak();
    if (streak < 3) return true;
    return this.rng() < (streak < 8 ? 0.35 : 0.15);
  }

  tapSquare(sq: Square) {
    const t = this.state.threat;
    if (!t) return;
    const hit = t.dangers.find((d) => d.square === sq);
    if (hit) {
      sfx.clang();
      this.deps.onThreatSpot(t.tries === 0);
      void speak(CORE.threatRight);
      const arrows: DrawableShape[] = hit.attackers.map((a) => ({ orig: a, dest: sq, brush: "crimson" }));
      this.set({ threat: null, shapes: [{ orig: sq, brush: "emerald" }, ...arrows] });
      return;
    }
    sfx.retry();
    void speak(CORE.threatWrong);
    const arrows: DrawableShape[] = t.dangers.flatMap((d) => d.attackers.map((a) => ({ orig: a, dest: d.square, brush: "crimson" as const })));
    this.set({ threat: { ...t, tries: t.tries + 1 }, shapes: arrows });
  }

  private computeStars(): StarResult {
    const eval_ = this.state.meterCp;
    const structure = this.node.evaluateStructure(new Chess(this.game.fen()), [...this.history]);
    const safe = eval_ >= -120;
    const plan = structure.achieved;
    const ready = eval_ >= (this.kid === "w" ? -25 : -55) && this.state.blunders === 0;
    return { safe, plan, ready, total: [safe, plan, ready].filter(Boolean).length };
  }

  private async scoreBoss(run: number) {
    const stars = this.computeStars();
    this.set({ phase: "boss-result", stars, busy: true, shapes: this.node.evaluateStructure(new Chess(this.game.fen()), [...this.history]).celebrationShapes ?? [] });
    this.deps.onFinished(stars.total, this.state.persona, this.state.xp);
    await speak(CORE.bossMove8);
    for (let i = 0; i < stars.total; i++) {
      sfx.star();
      await pause(350);
    }
    if (stars.total === 3) sfx.fanfare();
    if (run !== this.run) return;
    await speak(CORE.stars[stars.total]);
    if (run !== this.run) return;
    this.set({ busy: false });
  }

  /** "Keep playing to checkmate!" after the boss spar. */
  async keepPlaying() {
    if (this.state.phase !== "boss-result") return;
    const run = ++this.run;
    this.set({ phase: "free", shapes: [], busy: true });
    await speak(CORE.keepPlaying);
    if (run !== this.run) return;
    if (this.game.turn() !== this.kid) await this.botMove(run);
    else this.set({ busy: false });
  }

  private async finishGame(run: number) {
    const outcome = this.game.isCheckmate() ? (this.game.turn() === this.kid ? "lost" : "won") : "draw";
    if (this.state.phase === "boss") {
      // The game ended before move 8: still award stars for the boss game.
      const stars = this.computeStars();
      this.set({ stars });
      this.deps.onFinished(outcome === "won" ? 3 : stars.total, this.state.persona, this.state.xp);
    }
    this.set({ phase: "game-over", outcome, busy: true });
    if (outcome === "won") sfx.fanfare();
    await speak(outcome === "won" ? CORE.won : outcome === "lost" ? CORE.lost : CORE.draw);
    if (run !== this.run) return;
    this.set({ busy: false });
  }

  /** For the UI: which plugin this lesson belongs to. */
  get pluginId() {
    return this.plugin.id;
  }
}
