# CLAUDE.md

Guidance for Claude Code in this repository.

## What this is

An offline iPad PWA that teaches two K–1 tournament players a London System (White) +
Caro-Kann (Black) repertoire, with live Stockfish grading, spoken coaching and Duolingo-style
lessons. The full design is in `SPEC.md` (locked; log changes in its §12).
Sibling repos it copies from: `../chess-openings` (OpeningLab: engine client, explorer data,
local stores) and `../chess-club` (Chess Quest: Gemini asset pipeline, voice validation,
parent gate). Copy and adapt; never import across repos.

## Architecture

- `src/plugins/openings/<id>/` holds one opening each: `index.ts`, `predicates.ts`, `assets.ts`.
  `src/plugins/registry.ts` finds them with `import.meta.glob`. **Core code never names an
  opening.** Adding one = adding a folder (see `docs/ADDING_AN_OPENING_PLUGIN.md`).
- `src/engine/`: `StockfishWorkerClient` (serialized queue), `CoachEvaluator` (grades kid
  moves), `KidBotAdapter` (explorer frequencies then shallow MultiPV softmax; never `UCI_Elo`),
  `ThreatTranslator` (finite, pre-recorded line set).
- `src/audio/`: `SoundEngine` (Web Audio), `VoiceCoach` (plays recorded clips).
- `scripts/assets/`: build-time Gemini pipeline. `scripts/lib/engine.ts`: Node Stockfish for validation.

## Rules

- **No runtime network or AI calls.** `GEMINI_API_KEY` lives in `.env.local`, read only by
  `scripts/`. Never in `src/`, never `VITE_`-prefixed, never in CI.
- **Kid privacy:** names and progress only in localStorage. Never put kid names or data in
  code, tests, fixtures, commits or Gemini prompts.
- **Copyright:** `references/` (the user's books) is gitignored. Books decide topics only;
  all prose, voice lines and characters are original.
- **Every kid-facing line is a `{ voiceId, voiceText }` of ≤ 14 words with a recorded clip.**
  New or changed lines need `npm run assets -- --only=line/` then `npm run assets:build`.
- Positions are move lists (`after("d4 d5 Bf4")`), never hand-typed FENs.
- Lesson lines must pass the engine check in `npm run validate`.
- Never read localStorage during render; use `createLocalStore` + `useLocalStore`.
- `public/stockfish/` is copied from the `stockfish` package by `scripts/copy-stockfish.mjs`
  (GPL, shipped unmodified with its license).

## Commands

- `npm run dev` / `npm run build` (set `BASE_PATH=/<repo>/` to mimic GitHub Pages) / `npm run preview`
- `npm test`: unit + plugin contract tests, using the real Stockfish under Node (`scripts/lib/nodeEngine.ts`).
- `npm run validate`: plugin structure, engine check of every lesson line and nudge habit (depth 14),
  and a recorded clip for every line (`-- --no-voice` skips that last check before recording).
- `npm run test:e2e`: Playwright plays London 1.1 to the stars on iPad portrait + landscape
  (Chromium emulation; WebKit needs `sudo npx playwright install-deps`). `?seed=N` makes the bot repeatable.
- `npm run assets -- --dry | --check | --only=line/` then `npm run assets:build`: Gemini voice/art,
  capped by the ledger in `scripts/.cache/assets/ledger.json` ($30 total).

## Checks before claiming done

`npm run typecheck && npm run lint && npm test && npm run validate && npm run build && npm run test:e2e`
