// The app's engine: Stockfish 19 lite single-threaded WASM, served from
// public/stockfish/ (copied there by scripts/copy-stockfish.mjs) and run in a
// Web Worker. Single-threaded means no SharedArrayBuffer and no COOP/COEP headers.

import { UciEngine, type EngineLike, type UciTransport } from "./uci.ts";

function workerTransport(): UciTransport {
  const worker = new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish.js`);
  const subs = new Set<(line: string) => void>();
  worker.onmessage = (e: MessageEvent) => {
    const text = typeof e.data === "string" ? e.data : String(e.data);
    for (const line of text.split("\n")) if (line.trim()) subs.forEach((s) => s(line.trim()));
  };
  return {
    post: (cmd) => worker.postMessage(cmd),
    onLine: (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    terminate: () => worker.terminate(),
  };
}

let singleton: EngineLike | null = null;

/** One shared engine per page. */
export function getEngine(): EngineLike {
  singleton ??= new UciEngine(workerTransport);
  return singleton;
}
