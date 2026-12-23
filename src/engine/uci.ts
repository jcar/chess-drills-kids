// A UCI client for Stockfish over any line transport: a Web Worker in the app
// (StockfishWorkerClient.ts) or a Node child process in tests and scripts
// (scripts/lib/nodeEngine.ts). Adapted from OpeningLab
// (../chess-openings/src/lib/chess/stockfish.ts):
//   • one serialized job queue, so searches never overlap
//   • bot-move jobs pre-empt pending analysis
//   • abortAnalysis() cancels stale coaching work when the player moves again
// and extended with full PVs, `searchmoves`, node limits and mate→cp mapping.

import { mateToCp } from "./score.ts";

export interface UciTransport {
  post(cmd: string): void;
  /** Subscribe to engine output, one line per call. Returns an unsubscribe. */
  onLine(cb: (line: string) => void): () => void;
  terminate(): void;
}

/** One principal variation. Scores are from the SIDE TO MOVE's view. */
export interface PvLine {
  /** First move, UCI ("e2e4"). */
  uci: string;
  /** The whole variation, UCI. */
  pv: string[];
  /** Centipawns; a mate is mapped to ±(10000 − 50·N). */
  cp: number;
  /** Moves to mate (positive: side to move mates), or null. */
  mate: number | null;
}

export interface Analysis {
  /** Best first. */
  lines: PvLine[];
  bestMove: string | null;
  depth: number;
  /** Cancelled before it finished; `lines` may be partial or empty. */
  aborted: boolean;
}

export interface AnalyzeOptions {
  depth?: number;
  /** Node limit (weak bots). */
  nodes?: number;
  /** Time cap in ms; with `depth`, whichever comes first. */
  movetime?: number;
  multiPV?: number;
  /** Only search these moves (UCI), e.g. to score the move the player played. */
  searchMoves?: string[];
  /** Bot moves jump the queue ahead of analysis. */
  priority?: "move" | "analysis";
  /** Clear the engine's hash first, so the result doesn't depend on earlier searches (content validation). */
  fresh?: boolean;
  signal?: AbortSignal;
}

export interface EngineLike {
  analyze(fen: string, opts?: AnalyzeOptions): Promise<Analysis>;
  abortAnalysis(): void;
  warmUp(): Promise<void>;
  dispose(): void;
}

interface Job {
  priority: "move" | "analysis";
  commands: string[];
  onInfo: (line: string) => void;
  finish: (bestmove: string | null, aborted: boolean) => Analysis;
  resolve: (a: Analysis) => void;
  aborted: boolean;
}

/** How long a start may take before it is tried again: the first try, and the most any later one gets. */
export const BOOT_MS = 10_000;
const BOOT_MAX_MS = 60_000;

export class UciEngine implements EngineLike {
  private bootTimer: ReturnType<typeof setTimeout> | undefined;
  private transport: UciTransport | null = null;
  private ready: Promise<void> | null = null;
  private listeners = new Set<(line: string) => void>();
  private queue: Job[] = [];
  private current: Job | null = null;
  private readonly makeTransport: (attempt: number) => UciTransport;

  /** `makeTransport` is told which try this is, from 0. */
  constructor(makeTransport: (attempt: number) => UciTransport) {
    this.makeTransport = makeTransport;
  }

  private ensureReady(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve, reject) => this.boot(0, resolve, reject));
    return this.ready;
  }

  /**
   * Start the engine. Its file can stall halfway down on a first visit (see net/download.ts),
   * and nothing reports that: if the engine has not answered in time it is started afresh,
   * with longer to do it each time.
   */
  private boot(attempt: number, resolve: () => void, reject: (err: unknown) => void) {
    try {
      const t = this.makeTransport(attempt);
      this.transport = t;
      t.onLine((line) => this.transport === t && this.listeners.forEach((l) => l(line)));
      const boot = (line: string) => {
        if (line === "uciok") this.send("isready");
        else if (line === "readyok") {
          clearTimeout(this.bootTimer);
          this.listeners.delete(boot);
          resolve();
        }
      };
      this.listeners.add(boot);
      this.bootTimer = setTimeout(() => {
        this.listeners.delete(boot);
        t.terminate();
        this.boot(attempt + 1, resolve, reject);
      }, Math.min(BOOT_MS * 2 ** attempt, BOOT_MAX_MS));
      this.send("uci");
    } catch (err) {
      reject(err);
    }
  }

  private send(cmd: string) {
    this.transport?.post(cmd);
  }

  warmUp(): Promise<void> {
    return this.ensureReady();
  }

  analyze(fen: string, opts: AnalyzeOptions = {}): Promise<Analysis> {
    const multiPV = Math.max(1, Math.min(50, opts.multiPV ?? 1));
    const latest = new Map<number, PvLine>();
    let seenDepth = 0;
    const onInfo = (line: string) => {
      const parsed = parseInfoLine(line);
      if (!parsed) return;
      // Keep only the deepest complete iteration.
      if (parsed.depth > seenDepth) {
        seenDepth = parsed.depth;
        latest.clear();
      }
      if (parsed.depth === seenDepth) latest.set(parsed.multipv, parsed.line);
    };
    const go = ["go"];
    if (opts.depth) go.push("depth", String(opts.depth));
    if (opts.nodes) go.push("nodes", String(opts.nodes));
    if (opts.movetime) go.push("movetime", String(opts.movetime));
    if (!opts.depth && !opts.nodes && !opts.movetime) go.push("depth", "10");
    if (opts.searchMoves?.length) go.push("searchmoves", ...opts.searchMoves);

    const p = this.enqueue({
      priority: opts.priority ?? "analysis",
      commands: [
        ...(opts.fresh ? ["ucinewgame"] : []),
        `setoption name MultiPV value ${multiPV}`,
        "setoption name UCI_LimitStrength value false",
        "setoption name Skill Level value 20",
        `position fen ${fen}`,
        go.join(" "),
      ],
      onInfo,
      finish: (bm, aborted) => ({
        lines: [...latest.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l),
        bestMove: bm,
        depth: seenDepth,
        aborted,
      }),
    });
    if (opts.signal) {
      const onAbort = () => this.abortAnalysis();
      if (opts.signal.aborted) onAbort();
      else opts.signal.addEventListener("abort", onAbort, { once: true });
    }
    return p;
  }

  private enqueue(job: Omit<Job, "resolve" | "aborted">): Promise<Analysis> {
    return new Promise<Analysis>((resolve) => {
      const full: Job = { ...job, resolve, aborted: false };
      if (job.priority === "move") {
        const idx = this.queue.findIndex((j) => j.priority === "analysis");
        if (idx === -1) this.queue.push(full);
        else this.queue.splice(idx, 0, full);
      } else {
        this.queue.push(full);
      }
      void this.pump();
    });
  }

  private stopCurrent() {
    if (this.current && !this.current.aborted) {
      this.current.aborted = true;
      this.send("stop");
    }
  }

  private async pump() {
    if (this.current) return;
    const job = this.queue.shift();
    if (!job) return;
    this.current = job;
    await this.ensureReady();
    await new Promise<void>((done) => {
      if (job.aborted) {
        job.resolve(job.finish(null, true));
        done();
        return;
      }
      const onLine = (line: string) => {
        if (line.startsWith("info")) job.onInfo(line);
        else if (line.startsWith("bestmove")) {
          this.listeners.delete(onLine);
          const bm = line.split(" ")[1];
          job.resolve(job.finish(bm && bm !== "(none)" ? bm : null, job.aborted));
          done();
        }
      };
      this.listeners.add(onLine);
      for (const c of job.commands) this.send(c);
    });
    this.current = null;
    void this.pump();
  }

  abortAnalysis(): void {
    for (const j of this.queue) if (j.priority === "analysis") j.aborted = true;
    if (this.current?.priority === "analysis") this.stopCurrent();
  }

  dispose(): void {
    clearTimeout(this.bootTimer);
    try {
      this.send("quit");
    } catch {
      /* already gone */
    }
    this.transport?.terminate();
    this.transport = null;
    this.ready = null;
    this.listeners.clear();
    for (const j of this.queue) j.resolve(j.finish(null, true));
    this.queue = [];
    this.current = null;
  }
}

/** Parse `info depth D ... multipv N ... score (cp|mate) X ... pv M1 M2 ...`. Bound (partial) lines are skipped. */
export function parseInfoLine(line: string): { depth: number; multipv: number; line: PvLine } | null {
  if (!line.startsWith("info") || !line.includes(" pv ")) return null;
  if (/\b(upperbound|lowerbound)\b/.test(line)) return null;
  const d = line.match(/\bdepth (\d+)/);
  const mp = line.match(/\bmultipv (\d+)/);
  const sc = line.match(/\bscore (cp|mate) (-?\d+)/);
  const pv = line.match(/\bpv (.+)$/);
  if (!sc || !pv) return null;
  const n = Number(sc[2]);
  const isMate = sc[1] === "mate";
  const moves = pv[1].trim().split(/\s+/);
  return {
    depth: d ? Number(d[1]) : 0,
    multipv: mp ? Number(mp[1]) : 1,
    line: { uci: moves[0], pv: moves, cp: isMate ? mateToCp(n) : n, mate: isMate ? n : null },
  };
}
