// The app's engine: Stockfish 19 lite single-threaded WASM, served from
// public/stockfish/ (copied there by scripts/copy-stockfish.mjs) and run in a
// Web Worker. Single-threaded means no SharedArrayBuffer and no COOP/COEP headers.

import { download } from "../net/download.ts";
import { UciEngine, type EngineLike, type UciTransport } from "./uci.ts";

const FILE = `${import.meta.env.BASE_URL}stockfish/stockfish`;

/** The usual start; every second try uses files fetched past a frozen connection instead. */
const workerTransport = (attempt: number): UciTransport => (attempt % 2 ? rescueTransport() : overWorker(new Worker(`${FILE}.js`)));

/** Fetch the engine's two files first, then start it from memory. */
function rescueTransport(): UciTransport {
  const waiting: string[] = [];
  const subs = new Set<(line: string) => void>();
  let inner: UciTransport | null = null;
  let over = false;
  let urls: string[] = [];
  /** Asks again until it has the file, for as long as this start has. */
  const persist = async (url: string): Promise<Blob | null> => {
    while (!over) {
      const file = await download(url).catch(() => null);
      if (file) return file;
      await new Promise((r) => setTimeout(r, 1000));
    }
    return null;
  };
  void Promise.all([persist(`${FILE}.js`), persist(`${FILE}.wasm`)]).then(([js, wasm]) => {
    if (over || !js || !wasm) return;
    urls = [URL.createObjectURL(new Blob([js], { type: "text/javascript" })), URL.createObjectURL(new Blob([wasm], { type: "application/wasm" }))];
    // Stockfish reads the address of its .wasm from the part after the #.
    inner = overWorker(new Worker(`${urls[0]}#${encodeURIComponent(urls[1])}`));
    inner.onLine((line) => subs.forEach((s) => s(line)));
    waiting.splice(0).forEach((cmd) => inner!.post(cmd));
  });
  return {
    post: (cmd) => (inner ? inner.post(cmd) : void waiting.push(cmd)),
    onLine: (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    terminate: () => {
      over = true;
      inner?.terminate();
      urls.forEach((u) => URL.revokeObjectURL(u));
    },
  };
}

function overWorker(worker: Worker): UciTransport {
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
