// Copies the single-threaded lite Stockfish build (JS + WASM) and its GPL
// license from node_modules/stockfish into public/stockfish/. Runs on
// postinstall and prebuild. Single-threaded on purpose: no SharedArrayBuffer,
// so no COOP/COEP headers, which GitHub Pages and iPad home-screen apps can't set.

import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const SRC = "node_modules/stockfish/bin";
const DEST = "public/stockfish";

if (!existsSync(SRC)) {
  console.warn("copy-stockfish: node_modules/stockfish not installed yet; skipping.");
  process.exit(0);
}

const files = readdirSync(SRC).filter((f) => /^stockfish-\d+-lite-single\.(js|wasm)$/.test(f));
if (files.length !== 2) {
  console.error(`copy-stockfish: expected one lite-single .js and .wasm in ${SRC}, found: ${files.join(", ") || "none"}`);
  process.exit(1);
}

mkdirSync(DEST, { recursive: true });
for (const f of files) {
  // A stable name, so the app doesn't care which Stockfish version is installed.
  // Both files must share it: in a worker the loader finds its WASM by swapping
  // ".js" for ".wasm" in its own URL.
  const out = f.endsWith(".js") ? "stockfish.js" : "stockfish.wasm";
  copyFileSync(join(SRC, f), join(DEST, out));
}
copyFileSync("node_modules/stockfish/Copying.txt", join(DEST, "LICENSE-stockfish.txt"));
console.log(`copy-stockfish: ${files.join(" + ")} → ${DEST}/`);
