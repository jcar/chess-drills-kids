// Build-time puzzle generator for the warm-ups (SPEC §7.4, §12 round 2):
// Free-Piece Hunt and Mate in One positions, written as MOVE LISTS from the start
// to src/generated/puzzles.json.
//
// How: simulate low-rated games (bots on both sides: real sub-1200 explorer moves
// in the opening, then the KidBotAdapter personas, incl. "scholastic", which hangs
// pieces) and, before every move, ask whether the side to move has
//   • a free piece: the opponent's last move left a knight-or-bigger simply
//     undefended or attacked by something cheaper, and exactly one capture is
//     clearly best (engine, depth ≥ 12): it wins ≥ 2 pawns over the next-best move; or
//   • a mate in one: exactly one legal move mates (chess.js), engine agrees.
// Positions are de-duplicated and balanced between White and Black to move.
//
// Usage: npm run puzzles [-- --free=40 --mate=40 --seed=7 --depth=12]

import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import { readFileSync, writeFileSync } from "node:fs";
import { chooseBotMove } from "../src/engine/KidBotAdapter.ts";
import type { ExplorerTree } from "../src/engine/explorer.ts";
import { epd } from "../src/chess/position.ts";
import { PIECE_VALUE } from "../src/engine/score.ts";
import { newDangers } from "../src/engine/threats.ts";
import { seededRng } from "../src/game/rng.ts";
import type { Persona } from "../src/plugins/types.ts";
import { createNodeEngine } from "./lib/nodeEngine.ts";

const arg = (name: string, dflt: number) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? Number(a.split("=")[1]) : dflt;
};
const WANT_FREE = arg("free", 40);
const WANT_MATE = arg("mate", 40);
const SEED = arg("seed", 7);
const DEPTH = Math.max(12, arg("depth", 12));
const MAX_GAMES = arg("games", 1500);
const MAX_PLIES = 60;
/** Free pieces only from the first 22 moves each: a calmer, more game-like board. */
const MAX_FREE_PLY = 44;
/** Gift: the capture beats the next-best move by at least this much (2 pawns). */
const GIFT_GAP = 200;
/** And leaves the hunter clearly better. */
const MIN_AFTER_CP = 150;

const OUT = "src/generated/puzzles.json";
const rng = seededRng(SEED);
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rng() * xs.length)];

const trees: ExplorerTree[] = ["london-system", "caro-kann", "slav-defence"].map((id) => JSON.parse(readFileSync(`public/data/explorer/${id}.json`, "utf8")) as ExplorerTree);
// Mostly opponents who leave things hanging, like real K–1 games.
const PERSONAS: Persona[] = ["scholastic", "scholastic", "scholastic", "pawn-grabber", "pawn-grabber", "queen-rusher", "queen-rusher", "club-starter"];

export interface FreePiecePuzzle {
  id: string;
  moves: string;
  answer: string;
  toMove: Color;
  /** The square of the free piece. */
  target: Square;
  piece: PieceSymbol;
  gainCp: number;
}
export interface MatePuzzle {
  id: string;
  moves: string;
  answer: string;
  toMove: Color;
}

const engine = createNodeEngine();
const seen = new Set<string>();
const free: FreePiecePuzzle[] = [];
const mate: MatePuzzle[] = [];
const perColor = (list: { toMove: Color }[], c: Color) => list.filter((p) => p.toMove === c).length;
const wantMore = (list: { toMove: Color }[], want: number, c: Color) => perColor(list, c) < Math.ceil(want / 2);

function mateMoves(game: Chess): Move[] {
  return game.moves({ verbose: true }).filter((m) => {
    const g = new Chess(game.fen());
    g.move(m.san);
    return g.isCheckmate();
  });
}

async function tryMate(game: Chess, sans: string[]): Promise<boolean> {
  const c = game.turn();
  if (!wantMore(mate, WANT_MATE, c)) return false;
  const mates = mateMoves(game);
  if (mates.length !== 1) return false;
  const m = mates[0];
  // Kid-level: no under-promotion, no castling or en passant mates.
  if ((m.promotion && m.promotion !== "q") || m.san.startsWith("O-O") || m.flags.includes("e")) return false;
  const a = await engine.analyze(game.fen(), { depth: DEPTH, multiPV: 1 });
  const best = a.lines[0];
  if (!best || best.mate !== 1 || best.uci !== m.lan) return false;
  mate.push({ id: "", moves: sans.join(" "), answer: m.san, toMove: c });
  return true;
}

async function tryFree(game: Chess, sans: string[], prevFen: string): Promise<boolean> {
  const c = game.turn();
  if (!wantMore(free, WANT_FREE, c) || game.inCheck() || mateMoves(game).length) return false;
  const them: Color = c === "w" ? "b" : "w";
  // The opponent's last move is what left it hanging ("they just gave it away").
  const fresh = new Set(newDangers(prevFen, game.fen(), them).map((d) => d.square));
  // Static pre-filter: a capture of a knight-or-bigger that is undefended or attacked by something cheaper.
  const simple = (m: Move) => {
    if (!m.captured || m.captured === "p" || m.promotion || m.flags.includes("e") || !fresh.has(m.to)) return false;
    const defended = game.attackers(m.to, them).length > 0;
    return !defended || PIECE_VALUE[m.piece] < PIECE_VALUE[m.captured];
  };
  const candidates = game.moves({ verbose: true }).filter(simple);
  if (!candidates.length) return false;
  const a = await engine.analyze(game.fen(), { depth: DEPTH, multiPV: 2 });
  const [best, second] = a.lines;
  if (!best || !second || best.mate !== null) return false;
  const m = candidates.find((x) => x.lan === best.uci);
  if (!m) return false;
  if (best.cp < MIN_AFTER_CP || best.cp - second.cp < GIFT_GAP) return false;
  // The runner-up must not take the same piece another way (one clear answer).
  const runnerUp = game.moves({ verbose: true }).find((x) => x.lan === second.uci);
  if (runnerUp?.to === m.to && runnerUp.captured) return false;
  free.push({ id: "", moves: sans.join(" "), answer: m.san, toMove: c, target: m.to, piece: m.captured!, gainCp: best.cp - second.cp });
  return true;
}

const done = () => free.length >= WANT_FREE && mate.length >= WANT_MATE;
let games = 0;
const t0 = Date.now();
while (!done() && games < MAX_GAMES) {
  games++;
  const tree = pick(trees);
  const persona: Record<Color, Persona> = { w: pick(PERSONAS), b: pick(PERSONAS) };
  const game = new Chess();
  const sans: string[] = [];
  let freeHere = 0;
  let mateHere = 0;
  let prevFen = game.fen();
  for (let ply = 0; ply < MAX_PLIES && !game.isGameOver(); ply++) {
    const key = epd(game.fen());
    if (ply >= 5 && !seen.has(key)) {
      seen.add(key);
      if (mateHere < 1 && (await tryMate(game, sans))) mateHere++;
      else if (freeHere < 1 && ply <= MAX_FREE_PLY && (await tryFree(game, sans, prevFen))) freeHere++;
    }
    const choice = await chooseBotMove({ fen: game.fen(), persona: persona[game.turn()], engine, explorer: tree, rng, tempScale: 1.2, hangBonus: 0.05 });
    if (!choice) break;
    prevFen = game.fen();
    sans.push(game.move(choice.san).san);
  }
  if (games % 10 === 0 || done()) console.log(`game ${games}: free ${free.length}/${WANT_FREE} (w ${perColor(free, "w")}), mate ${mate.length}/${WANT_MATE} (w ${perColor(mate, "w")}), ${Math.round((Date.now() - t0) / 1000)}s`);
}
engine.dispose();

// Shortest games first: fewer moves to replay, and usually a calmer board.
const byLength = (a: { moves: string }, b: { moves: string }) => a.moves.split(" ").length - b.moves.split(" ").length;
free.sort(byLength).forEach((p, i) => (p.id = `free-${String(i + 1).padStart(2, "0")}`));
mate.sort(byLength).forEach((p, i) => (p.id = `mate-${String(i + 1).padStart(2, "0")}`));

const out = {
  v: 1,
  note: "Generated by scripts/gen-puzzles.ts (npm run puzzles). Positions are move lists from the start; engine-verified.",
  depth: DEPTH,
  seed: SEED,
  freePiece: free,
  mateInOne: mate,
};
writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
console.log(`Wrote ${free.length} free-piece and ${mate.length} mate-in-one puzzles to ${OUT} from ${games} games.`);
if (free.length < WANT_FREE || mate.length < WANT_MATE) process.exitCode = 1;
