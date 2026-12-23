# CLAUDE.md

Guidance for Claude Code in this repository.

## What this is

An offline iPad PWA that teaches chess openings by playing them (London System, Caro-Kann,
Italian Game and Slav Defense so far), with live Stockfish grading, spoken coaching and Duolingo-style lessons.
It began for two K–1 tournament players and is now for players of any age: Starter and Club
levels need no reading; Advanced adds captions, notation and book names for players who read.
More openings, and later middlegames, are planned. The full design is in `SPEC.md` (locked;
log changes in its §12; where it says "kid", read "player").
Sibling repos it copies from: `../chess-openings` (OpeningLab: engine client, explorer data,
local stores) and `../chess-club` (Chess Quest: Gemini asset pipeline, voice validation,
parent gate). Copy and adapt; never import across repos.

## Architecture

- `src/plugins/openings/<id>/` holds one opening each: `index.ts`, `predicates.ts`, `assets.ts`.
  `src/plugins/registry.ts` finds them with `import.meta.glob`. **Core code never names an
  opening.** Adding one = adding a folder (see `docs/ADDING_AN_OPENING_PLUGIN.md`).
- `src/engine/`: `StockfishWorkerClient` (serialized queue), `CoachEvaluator` (grades the
  player's moves), `BotAdapter` (explorer frequencies then shallow MultiPV softmax; never `UCI_Elo`),
  `ThreatTranslator` (finite, pre-recorded line set).
- `src/game/advice.ts`: the one answer to "what should the player do here?". The Guided arrow, the
  clues, "try this one", the "Why?" button, the review drills and the grader all read it. Never
  point at a move, or grade one, from anywhere else.
- `src/game/reasons.ts`: what "Why?" says when no lesson has words for the advised move. Each rule
  checks on the board that its line (`src/lines/why.ts`) is true; where none fits, nothing is said.
- `src/game/lookBack.ts`: which boss-game moves the look-back shows again. It uses the grades given
  during the game and never grades a move a second time.
- `src/game/levels.ts`: one settings object per level. A feature for readers hangs off a level
  flag (`captions`, `notation`, `autoClue`), never off a separate "adult mode".
- `src/mates/`: "Finish the Game", lessons on winning with a queen or rooks against a bare king. Not
  openings, so not plugins. `method.ts` is the one answer to what to play there (arrows, clues, "Why?"
  and grading read it); its queen and rook moves come from `src/generated/mateTables.json`, rebuilt with
  `npm run mates:build` after any change to `options()`. Positions are piece lists (`place("Kg1 Ra1 kd5")`).
  Progress is in `Profile.nodes` under `finish.*`: no crowns, and it never changes the level.
- `src/tactics/`: "Tactics", two-move puzzles (fork, pin, skewer) from the player's own openings. Not
  plugins. `motifs.ts` reads a trick off the board; `puzzles.ts` picks a lesson's puzzles from
  `src/generated/tactics.json`, which `npm run tactics` finds and engine-checks. Progress is in
  `Profile.nodes` under `tactics.*`, as for the mates. Both pages of cards are `LessonCards.tsx`.
- `src/components/print/`: one page per opening, as picture cards (`recipe.ts`) or reader's sheets
  (`sheet.ts`). Both are built from the plugin; a sheet must fit one Letter page (`e2e/parent.spec.ts`).
- `src/net/download.ts`: how code fetches the app's own files. The browser's connection can freeze on a
  first visit; this notices and uses a separate one. A bare `fetch` can wait for ever.
- `src/audio/`: `SoundEngine` (Web Audio), `VoiceCoach` (plays recorded clips, and nothing else).
- `src/store/openings.ts`: which openings a player sees (`shownOpenings`). Each player can turn
  openings off in Settings; anything a player chooses from or reviews reads this, not the registry.
- `src/pwa/`: the app's version (`version.ts`: commits on main, baked in by `vite.config.ts`) and its
  updater (`updateState.ts` pure state machine, `updater.ts` service-worker wiring, the home card and
  the Settings section). A new version downloads in the background and waits; it is switched to on a
  tap or a fresh open, never mid-lesson.
- `scripts/assets/`: build-time Gemini pipeline. `scripts/lib/engine.ts`: Node Stockfish for validation.

## Rules

- **No runtime network or AI calls.** `GEMINI_API_KEY` lives in `.env.local`, read only by
  `scripts/`. Never in `src/`, never `VITE_`-prefixed, never in CI. The one exception is the app
  fetching itself: the service worker's update check and `version.json`, both from the app's own
  hosting, sending nothing about the player.
- **Player privacy (two of the players are young children):** names and progress only in
  localStorage. Never put player names or data in code, tests, fixtures, commits or Gemini prompts.
- **Saved progress must survive every change.** Profiles are versioned (`migrateProfiles`);
  a renamed or new saved field needs a migration and a test that loads the old shape.
- **Starter and Club stay as they are** unless the user asks: young players use them daily.
- **Copyright:** `references/` (the user's books) is gitignored. Books decide topics only;
  all prose, voice lines and characters are original.
- **Every line the coach says is a `{ voiceId, voiceText }` of ≤ 14 words with a recorded clip.**
  New or changed lines need `npm run assets -- --only=line/` then `npm run assets:build`.
  Text that is only shown at Advanced (book names, the move list) is not spoken and needs no clip.
- **The device's built-in voice is never used.** No `speechSynthesis` anywhere in `src/` (a test
  scans for it). A clip that will not play is retried once, then the line passes in silence.
- **The coach never contradicts its own advice.** A move the app points at is graded as a good
  move. `npm run audit:advice` plays every lesson and fails on a contradiction.
- Every icon button on a board screen shows its name (`IconButton`); a new icon also goes in the
  key (`src/components/key/`).
- Positions are move lists (`after("d4 d5 Bf4")`), never hand-typed FENs.
- Lesson lines must pass the engine check in `npm run validate` (within 45 cp of the best move).
  The one declared exception is a node's `isCalmChoice`: see `docs/ADDING_AN_OPENING_PLUGIN.md`.
- Never read localStorage during render; use `createLocalStore` + `useLocalStore`.
- `public/stockfish/` is copied from the `stockfish` package by `scripts/copy-stockfish.mjs`
  (GPL, shipped unmodified with its license).

## Commands

- `npm run dev` / `npm run build` (set `BASE_PATH=/<repo>/` to mimic GitHub Pages) / `npm run preview`
- `npm test`: unit + plugin contract tests, using the real Stockfish under Node (`scripts/lib/nodeEngine.ts`).
- `npm run validate`: plugin structure, engine check of every lesson line and nudge habit (depth 14),
  and a recorded clip for every line (`-- --no-voice` skips that last check before recording).
- `npm run audit:advice`: plays Build and Remember of every lesson against the bot and grades every
  move the app points at (`-- --level=club --seeds=8 --weak` for more). Under a minute.
- `npm run test:e2e`: Playwright plays London 1.1 to the stars on iPad portrait + landscape
  (Chromium emulation; WebKit needs `sudo npx playwright install-deps`). `?seed=N` makes the bot repeatable.
- `npm run mates:build`: works out the checkmate method's move for every queen and rook ending (6 s).
- `npm run tactics`: finds more tactics puzzles (4 min), then picks and checks the best (`-- --pick` for only that,
  `-- --lines` for only pins and skewers). Finds are kept in `scripts/.cache/tactics/`.
- `npm run assets -- --dry | --check | --only=line/` then `npm run assets:build`: Gemini voice/art,
  capped by the ledger in `scripts/.cache/assets/ledger.json` ($30 total).

## Checks before claiming done

`npm run typecheck && npm run lint && npm test && npm run validate && npm run audit:advice && npm run build && npm run test:e2e`
