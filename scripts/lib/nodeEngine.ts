// Stockfish under Node, for tests and validation scripts: the same lite WASM
// build the app ships, spoken to over stdio through the app's own UciEngine.

import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { UciEngine, type UciTransport } from "../../src/engine/uci.ts";

const BIN = "node_modules/stockfish/bin";

function enginePath(): string {
  const js = readdirSync(BIN).find((f) => /^stockfish-\d+-lite-single\.js$/.test(f));
  if (!js) throw new Error(`No lite-single Stockfish build in ${BIN}`);
  return `${BIN}/${js}`;
}

function nodeTransport(): UciTransport {
  const child = spawn(process.execPath, [enginePath()]);
  const subs = new Set<(line: string) => void>();
  let buf = "";
  child.stdout.on("data", (d: Buffer) => {
    buf += d.toString();
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) subs.forEach((s) => s(line));
    }
  });
  return {
    post: (cmd) => child.stdin.write(cmd + "\n"),
    onLine: (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    terminate: () => child.kill(),
  };
}

export function createNodeEngine(): UciEngine {
  return new UciEngine(nodeTransport);
}
