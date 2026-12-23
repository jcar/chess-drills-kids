# SPEC: Opening Trainer for Two K–1 Tournament Players

Status: **locked after the Phase 0 interview (2026-12-13).** Changes need a note in §12.

## 1. What this is

A touch-first, offline PWA for an iPad that teaches two young tournament players
(a 1st grader and a kindergartener) a small, connected opening repertoire:

| World | Side | Plugin id | Covers |
|---|---|---|---|
| London Fortress | White | `london-system` | Every game as White |
| Caro-Kann Shield | Black | `caro-kann` | Black vs `1.e4`, plus one lesson using the same shield vs `1.d4` |

The Slav is **deferred**. K–1 Black games are mostly against `1.e4`, and young `1.d4`
players rarely reach Queen's Gambit lines. The Caro-Kann world's lesson 2.5 gives a
working plan against `1.d4` until a `slav-defense` plugin is added as a drop-in.

### The learners

- **Older (1st grade):** makes good instinctive moves but follows no opening plan.
- **Younger (kindergarten):** knows how the pieces move; has no idea of an opening yet.
- **Shared weak spot from their last tournament:** not noticing what the opponent's
  last move attacks. This drives the Threat Check (§6.3) and the bot styles.

Kids' names and progress live **only in the iPad's localStorage**, typed in by a
parent. They never appear in the repo, tests, fixtures, or any Gemini prompt.

### Hard rules

- **No runtime network calls.** No AI, analytics, or API keys in `src/`. Gemini runs only
  from local build scripts.
- **No reading required.** All guidance is spoken (≤ 14 words per clip) plus board
  overlays. Large icons, minimal labels, an always-visible Replay button.
- **The engine decides what's good chess.** The engine grades every kid move, and the
  plugins only add the teaching layer.
- **Opening plugins are drop-in folders.** Core code never names an opening.

## 2. Reuse from sibling repos

| From | What | Into |
|---|---|---|
| `../chess-openings` (OpeningLab) | `src/lib/chess/stockfish.ts` serialized job queue, `analyzeMulti`, abort, `scriptedEngine` test seam | `src/engine/StockfishWorkerClient.ts` (adapted to Stockfish 19) |
| `../chess-openings` | `public/data/explorer/{london-system,caro-kann,slav-defence}.json`: Lichess sub-1200 move frequencies (CC0 data) | `public/data/explorer/`, used by `KidBotAdapter` for the first plies |
| `../chess-openings` | `createLocalStore` / `useLocalStore` (never read localStorage during render) | `src/store/` |
| `../chess-club` | `scripts/assets/{gemini,config,run,build,manifest,sayable}.ts`: plain REST, `.env.local`, pinned models + `--check`, content-hash cache, cost ledger + budget cap, voice transcription check | `scripts/assets/` |
| `../chess-club` | `scripts/lib/engine.ts` (Node Stockfish for validation), `analyze.ts` | `scripts/lib/`, `npm run analyze` |
| `../chess-club` | Parent gate, backup/restore parsing, Web Audio chimes | `src/components/parent/`, `src/audio/SoundEngine.ts` |

Copy and adapt, don't import across repos. Keep each copied file's provenance in a
header comment.

## 3. Pedagogy

### 3.1 Two shared ideas (ours; the book doesn't cover them)

- **The Pawn Pyramid:** `c3–d4–e3` (London) = `c6–d5–e6` (Caro-Kann). A glowing
  triangle overlay.
- **Bishop Out First:** get the light-square / dark-square "gate" bishop out (`Bf4` / `…Bf5`)
  **before** `e3` / `…e6` shuts the door.

### 3.2 Ideas taken from *Chess for Children* (Chandler & Milligan)

The book sets topics and order only. **All prose, voice lines and mascot are original.**
Don't reuse its characters (Kirsty, "Grand Alligator"). `references/` is gitignored.

| Idea | Where it's used |
|---|---|
| **Pawn prices** (N/B = 3, R = 5, Q = 9) | ThreatTranslator lines, trade feedback ("Your bishop is worth three pawns!") |
| **ABC out of check** (Away, Block, Capture) | Coach line whenever the kid is in check |
| **Kick the early queen** | Caro-Kann 2.4, `queen-rusher` bot, London 1.4 |
| **Three opening goals** (develop, take the center, castle) + a "dream position" | London 1.1 intro; Star 2 checks in every boss spar |
| **Mini-game warm-ups:** Pawn Game, Knight Game, Hungry Horse | Optional 2-minute warm-ups (§7.4) |

### 3.3 UX for ages 5–7

- Big tap targets (≥ 60px), tap-then-tap **and** drag, board auto-oriented to the kid's color.
- `overscroll-behavior: none`, `touch-action: manipulation`, safe-area padding;
  portrait and landscape; board is the biggest square that fits (container queries).
- Look: sleek arcade, slate/emerald/sapphire/gold, not babyish.
- All worlds are open from day 1 (they play both colors every tournament). Lessons
  unlock in order **within** a world. The parent area can unlock anything.

## 4. Plugin architecture

```
src/plugins/
  types.ts        OpeningPlugin, OpeningNode, predicates (as in the brief, §4.1 deltas)
  registry.ts     import.meta.glob('./openings/*/index.ts', { eager: true }), sort by order, validate
  openings/<id>/
    index.ts      plugin + nodes
    predicates.ts pure chess.js helpers (structure, habit traps, theme moves)
    assets.ts     pure data: badge/emblem art specs + every voice line (imported by Node scripts)
```

Adding an opening = adding one folder. `docs/ADDING_AN_OPENING_PLUGIN.md` is the checklist.

### 4.1 Changes from the original brief's `types.ts`

- `repertoireSlot` keeps `'black-vs-d4'` for the future Slav. A node may set its own
  `leadInOpponentMoveSan`, so Caro-Kann 2.5 starts with `1.d4`.
- Every voice field is `{ voiceId, voiceText }`, and every `voiceId` must have a recorded clip (§8).
- `detectHabitTrap` returns `severity: 'nudge' | 'undo'`. `'nudge'` is for a sound move
  that breaks our plan (e.g. `…e6` before `…Bf5`, which Stockfish rates fine). `'undo'` is
  only for moves Stockfish also rates as a mistake.
- `OpeningNode.engineCheckedLines: string[]`: move lists that `npm run validate` sends
  through Stockfish (§10).
- No `fenPrefix` hand-typed FENs. Positions are written as move lists via `after("d4 d5 Bf4")`.

## 5. Engine (`src/engine/`)

- **`StockfishWorkerClient`:** `stockfish@19.0.2` `bin/stockfish-19-lite-single.{js,wasm}`
  copied to `public/stockfish/` by `scripts/copy-stockfish.mjs` (postinstall + prebuild),
  with its GPL license file. Single-threaded only (no COOP/COEP needed on Pages).
  It uses a FIFO job queue, aborts stale analysis on a new kid move, and lets bot moves pre-empt analysis.
  Scores are normalized to side-to-move and to the kid's color, with `mate N → ±(10000 − 50N)`.
- **`CoachEvaluator`:** full strength. Runs MultiPV 6 on the pre-move FEN. If the played
  move is among the lines, use that score; otherwise `searchmoves <played>` at the **same depth**.
  The depth is tuned on the real iPad: start at 10 and drop if a grade takes > 1.5 s.
  Classification in priority order:
  1. **Punished a gift:** the opponent's last move dropped ≥ 120 cp and `cpLoss ≤ 25` → "Sharp eyes!"
  2. **Blunder:** `cpLoss ≥ 95`, or it allows mate, or it loses material for nothing →
     crimson arrow of `refutationPv[0]` + ThreatTranslator line + undo + retry.
  3. **Habit trap `undo`** (rare, see §4.1) → plugin shapes + line + undo.
  4. **Great / theme move:** `cpLoss ≤ 45` and theme move (or the node has no theme
     check) → XP, combo, chime.
  5. **Good, off-plan** (`cpLoss ≤ 45`, habit trap `nudge` or not a theme move, during
     Guided/Recall) → "Good move! Now try our plan move." Combo kept, gentle undo, hint shapes.
     In boss spars this is never undone.
- **`KidBotAdapter`:** for the first plies it samples from the baked sub-1200 explorer
  frequencies (softmax τ, persona bias, node `opponentBranchBiases`). After that it uses
  shallow Stockfish MultiPV candidates + softmax + persona bias. Never uses `UCI_Elo` (1320 floor).
  Personas: `club-starter`, `queen-rusher`, `pawn-grabber`, `tournament-challenger`, with
  depth/MultiPV/τ/bias as in the brief, tuned by playtesting.
  `queen-rusher` and `pawn-grabber` also **create threats on purpose** (attack a loose
  piece), feeding the Threat Check.
- **`ThreatTranslator`:** a **finite set of lines** with no square names, e.g.
  "Their knight can grab your queen!", "Checkmate is coming! Block it!", "Their knight
  attacks two pieces!" (attacker × target × {free, trade}, plus mate/fork/check), all ≤ 14 words
  and all recorded. The arrow shows *where*.

## 6. Lesson loop (per node, 2–4 minutes)

1. **Blueprint (15–20 s):** animated plan with overlays and spoken hooks → "Let's build it!"
2. **Guided:** the White lead-in move is animated first for Black nodes. Pulsing hint shapes.
   Engine replies vary.
3. **Cold recall:** no hints. The bot varies early replies across the node's branches.
4. **Boss spar (8 moves) + "Keep playing to checkmate!":** Advantage Meter (tug-of-war bar,
   no numbers). At move 8, stars:
   - ⭐ **Safe army:** no pieces lost for nothing, eval ≥ −120 cp.
   - ⭐ **Plan built:** `evaluateStructure` achieved (the node's goal + the three goals).
   - ⭐ **Tournament ready:** eval ≥ −25 (White) / ≥ −55 (Black), no blunders.

### 6.3 Threat Check (targets "missed the opponent's threat")

When the bot's move attacks a kid piece that is undefended or worth more than its attacker,
the coach pauses: **"What are they attacking? Tap it!"** The kid taps the piece (a wrong tap
pulses the attacker's arrow), then moves. It fades per kid: always on early, then it shows
up less often after N correct spots in a row, and **never in boss spars**. Misses feed
the Missed Positions list and the review queue.

## 7. Content

### 7.1 `london-system`: London Fortress (White, order 1, emerald)

| # | id | Teaches |
|---|---|---|
| 1.1 | `escape-the-gate` | **The three goals** + `1.d4`, `Bf4` before `e3`. Branches `1…d5`, `1…Nf6`, `1…e6`. |
| 1.2 | `pawn-pyramid` | `c3–d4–e3`, `Nf3`, `Nbd2` (nudge if `Nc3` blocks `c3`). |
| 1.3 | `bishop-hideout-castle` | `h3` "little house" so `Bf4` can drop to `h2`; `Bd3`; `O-O`. |
| 1.4 | `chaos-punisher` | `1…e5?! dxe5`; early `…Qb6` vs `b2`; `…Bb4+` → `c3`/`Nbd2`. |
| 1.5 | `london-boss-arena` | Boss spar, rotating all four personas. |
| 1.6 | `queen-raid-masters` | Advanced, after the boss. `1…e5 2.dxe5 Nc6 3.Nf3 Qe7 4.Bf4 Qb4+` → `Bd2` only; `…Qxb2` → `Nc3`; `…Bb4` → `Rb1`; `…Qa3` → `Nd5`. Early `…Qf6`/`…Qh4` after `1…e6 2.Bf4` → `Bxc7`. |

### 7.2 `caro-kann`: Caro-Kann Shield (Black, order 2, amber)

| # | id | Teaches |
|---|---|---|
| 2.1 | `helper-pawn` | `1.e4 c6 2.d4 d5`; on `3.exd5 cxd5` the helper pawn keeps a center pawn. |
| 2.2 | `advance-escape` | `3.e5 Bf5!` then `…e6`; `…Bg6` if chased. Bishop Out First. |
| 2.3 | `exchange-activate` | `3.exd5 cxd5`; `Nc6`, `Nf6`, bishop out, castle. Lines engine-checked before authoring. |
| 2.4 | `kick-the-queen` | `2.Bc4 d5!`; early `Qh5`/`Qf3` → develop with tempo, guard `f7`. |
| 2.5 | `same-shield-vs-d4` | `1.d4 d5`, `…c6`, `…Bf5` before `…e6`, pyramid, castle. For London-ish and random `d4` setups. |
| 2.6 | `caro-boss-arena` | Classical `3.Nc3 dxe4 4.Nxe4 Bf5` intro + boss spar. |
| 2.7 | `shield-vs-anything` | After the boss. White opens with neither e4 nor d4 (no lead-in; the bot picks). `1.Nf3 d5 2.g3 Bg4`, `…e6`, `…c6`, knights, castle; `…Bf5` elsewhere; vs `1.c4` close the door first (`…e6`, `…d5`). |

**Engine-checked before authoring:** every blueprint and branch line runs through Stockfish
first (§10). Known traps found in Phase 0: in Slav-type positions `…Bf5` can hang to `e4`, and
`Qb3` hits `b7`. The answer is `…Qc7`/`…Qc8` or `…Qb6` only where the engine agrees.

### 7.3 Rewards (first build)

Kept: XP, combo multiplier (2×–5×), 1–3 stars, Bronze/Silver/Gold crowns, a gentle daily
streak (no loss messages). **Deferred:** freeze-shield shop, board themes.

### 7.4 Warm-ups and review

- **Shield Check (`ts-fsrs`):** up to 5 due positions per kid per day, graded live.
- **Mini-game warm-ups:** Pawn Game, Knight Game, Hungry Horse (2 minutes each).

### 7.5 Profiles and parent area

- Two kid profiles, one-tap switch. Name typed in by a parent. Crest picked from generated art.
  Each profile keeps its own progress.
- **Parent area** (behind a gate): Missed Positions (per kid, on a board), Tournament Warm-up
  (one tap, 3-minute mixed run), Unlock override, Backup/Restore (JSON).

## 8. Voice and art (build time only)

- `scripts/assets/` copied from chess-club. Plain REST to the Gemini API (no SDK), key in
  `.env.local`, models pinned and checked with `--check`: `gemini-3-pro-image` (hero art),
  `gemini-nano-banana-2.1` (badges/crests), `gemini-3.8-flash-tts` (voice), `gemini-3.5-flash`
  (clip transcription check). **Budget cap: $30**, enforced by the ledger.
- Every kid-facing line comes from plugin `assets.ts` + core line files. Each line's clip is
  transcribed and re-recorded if it says anything else. `npm run validate` fails if
  any line has no clip. The device's built-in voice is never used (see §12, round 7): a clip that
  will not play is retried once, then the line passes in silence.
- **New mascot** (original), 4 bot portraits, 2 world badges, crowns/emblems, 6 crests.
  Concept round first (a few styles) before bulk art.
- Prompts are art direction and lesson text only, never kid data.
- Every image component has an inline SVG/Lucide fallback so the app looks finished
  before any art exists.

## 9. Stack

Vite + React + TypeScript + Tailwind + `vite-plugin-pwa` (precache JS/CSS/WASM/art/voice,
`display: standalone`). `@lichess-org/chessground@^10.5` (+ base/brown/cburnett CSS),
`chess.js@^1.4`, `stockfish@19.0.2` (devDependency, ~200 MB unpacked, copied not bundled),
`ts-fsrs`, `lucide-react`, `canvas-confetti`, Vitest, Playwright (iPad portrait/landscape
profiles). Hosting: **GitHub Pages**, with the base path from env and a deploy workflow.

## 10. Validation and tests

- **Plugin contract tests** (every registered plugin): legal blueprint plies, valid lead-ins,
  unique namespaced ids, voice lines ≤ 14 words, predicates pure (same in = same out, no mutation).
- **Engine line check** (`npm run validate`, Node Stockfish, cached): every
  `engineCheckedLines` move by the kid's side is within 45 cp of best at depth ≥ 14, and every
  `'nudge'` habit trap really is sound (else it must be `'undo'`).
- **CoachEvaluator tests** using the real engine on fixed positions: one per classification.
- **Voice coverage:** every `voiceId` has a clip (fails validate, not unit tests, so CI
  doesn't need the API).
- **Bundle check:** no Gemini strings or keys in `dist/`; worker + WASM paths resolve under the Pages base path.
- e2e (Playwright, scripted engine): play London 1.1 start to finish on iPad portrait and landscape.

## 11. Milestones

1. **Vertical slice.** Scaffold, copy-stockfish, engine client, CoachEvaluator,
   KidBotAdapter (explorer + engine), board, and **London 1.1 playable end to end** with
   voice clips for its lines. Deploy to Pages; the parent tries it on the iPad
   (engine speed, voice, touch).
2. **Plugins.** Registry, types, contract + engine-line tests, all London and Caro-Kann
   nodes, ThreatTranslator line set + clips.
3. **Full lesson loop.** All four stages, Threat Check with fading, boss spar, Advantage Meter,
   stars, Keep Playing to checkmate.
4. **Kids and parents.** Profiles, world map + skill path, crowns/combos/streak, Shield
   Check (FSRS), warm-up mini-games, parent area.
5. **Art and docs.** Mascot/bots/badges/crests art round, `CLAUDE.md`,
   `docs/ADDING_AN_OPENING_PLUGIN.md`, full checks, production deploy.

## 12. Decision log

- 2026-12-13: New Vite app that copies code from chess-openings / chess-club (not merged into Chess Quest).
- 2026-12-13: London + Caro-Kann only; Slav deferred; Caro-Kann 2.5 covers `1.d4`.
- 2026-12-13: No separate Basics world; three goals taught in London 1.1 + warm-ups.
- 2026-12-13: Every line recorded; browser voice only on load failure.
- 2026-12-13: Vertical slice first; shield shop and board themes deferred.
- 2026-12-13: Threat Check fades out per kid; off in boss spars.
- 2026-12-13: New mascot; GitHub Pages; Gemini budget $30.
- 2026-12-13: Parent area: missed positions, tournament warm-up, unlock override, backup.
- 2026-12-13: Coach voice: Gemini "Leda".
- 2026-12-13 (round 2, after a coach review backed by engine experiments):
  - **Blunder = material, not centipawns.** Undo only when the refutation wins ≥ 2 pawns of
    material within a few moves, allows mate, or loses ≥ 300 cp. Smaller slips get a calm
    "there was a stronger move" with no undo.
  - **New coach moments:** recapture ("They took your bishop! Take it back!"), free piece
    (pre-move "Something's free! Find it!" + missed-gift undo), mate in one (pre-move prompt
    + missed-mate undo), checkmate celebration.
  - **Praise names the idea** (`OpeningNode.praise`, castling, recapture, free piece). Routine
    good moves get a chime; "That's the plan!" only for plan moves.
  - **Show, then rewind:** a blunder plays the opponent's punishing reply, then rewinds; the
    danger stays marked until the kid's next move.
  - **Boss games:** 12 kid moves (`bossMoves`), or earlier once the plan is built after 8.
    Star 2 counts if the plan was built at any point. Touch-move (Club level) and take-back
    tokens (Starter 3, Club 1); no clock (their tournaments use touch-move, no clocks).
  - **`scholastic` bot** (early queen, Scholar's Mate tries, hangs pieces); every persona
    but `tournament-challenger` sometimes leaves a piece hanging.
  - **Levels per kid:** Starter / Club, set by a parent, adapted from boss results
    (`src/game/levels.ts`).
  - **Daily session:** warm-up (Pawn Game, Hungry Horse, Free-Piece Hunt, Mate in One) →
    Shield Check review → lesson, about 10 minutes. Printable picture recipe cards and a
    "set it up on your real board" step.
  - Scope of this round: London 1.2–1.5 and the whole Caro-Kann world, profiles and the parent area.
- 2026-12-13 (round 2, warm-ups and review):
  - **Pawn Race:** pawns only, no en passant; first pawn across wins, capturing every enemy pawn
    wins, and if the side to move is stuck the side with more pawns wins (equal = tie). Starter: 4 pawns
    each and a looser bot; Club: 8.
  - **Hungry Horse:** 8 levels; the shortest path is computed exactly; the kid levels up by finishing
    within two jumps of the best, and gets a hint arrow at two jumps over.
  - **Puzzles (`npm run puzzles`):** from simulated low-rated games. A Free-Piece Hunt needs a knight
    or bigger that the last move left hanging, with one capture ≥ 200 cp better than the next move. A
    Mate in One needs exactly one mating move. Both are engine-checked at depth 12.
  - **Shield Check:** whole-day FSRS, at most 5 cards per kid per day. Cards come from completed
    nodes' `reviewDrills` and from Missed Positions. Only a great or gift verdict (within 45 cp of best)
    counts as Good, so a missed free piece or mate must be found again. An aborted grade counts as Good.
  - **Daily session:** warm-up → Shield Check (if anything is due) → the kid picks a world → that
    world's next lesson → "Great practice today!". The Tournament Warm-up (3 minutes) doesn't touch
    the review schedule.
- 2026-12-13 (round 2, London 1.2–1.5, all engine-checked at depth 14):
  - 1.2 adds …c5 + …Qb6 (queen guards the b-pawn: Qc2 with the knight on f3, Qb3 with it on d2;
    both are accepted), take-backs, trading bishops when …Bd6 comes, and the c-pawn taking back on d3.
  - 1.3 starts after 1.d4 d5 2.Bf4 Nf6 3.e3 (the kids know the start from 1.1–1.2). Without h3,
    answer …Nh5 with Be5 or Bg5 (Bg3 is about a third of a pawn worse).
  - 1.4 changed from "London on autopilot" to "develop, chase the queen, take free pawns". After
    1…e5 2.dxe5 an automatic e3 is often bad, and against …Qb4+ only Bd2 holds.
  - 1.5 is a boss-only arena (`kind: "boss"`: blueprint recap, then straight to the boss) with all
    five personas and 14 boss moves.
  - Blueprint opponent moves play faster (0.55 s) so blueprints that end castled stay short.
  - `npm run validate`: the engine's best move always counts as 0 cp lost (the hash table carries over).
- 2026-12-13 (round 2, Caro-Kann 2.1–2.6, all engine-checked at depth 14):
  - Exchange (2.3): the bishop goes to g4, because …Bf5 hangs against White's bishop on d3. Against
    Qb3 the guard is …Qd7, since …Qc7?? loses the queen to Bxc7 when White's bishop is on f4.
  - 1.d4 (2.5) uses the Slav explorer data; the bishop habit is off when White has a pawn on c4 (Qb3 hits b7).
  - …e6 before the bishop is an undo where the engine says it costs (Advance e5 pawn, a knight on
    e4, a knight on c3 with the e-pawn home, the Exchange with White's bishop on d3), and a nudge elsewhere.
  - Advance blueprint and recipe: …Nd7, …Be7, …Nh6 (the e5 pawn takes away f6), castle.
  - Bots: a node's branch moves stay reachable in the engine phase (scored with searchmoves).
  - `npm run validate` scores the played move from the same MultiPV search when it can.
- 2026-12-13 (parent review of round 2): London 1.4's two advanced ideas move to a
  later lesson (1.6, below); …e6-first stays an undo where the engine says it costs; blueprints
  keep ending castled; recipe cards were too busy, so each card is now small boards of at most five
  moves, with castling on its own board.
- 2026-12-13 (art): the parent chose the Knight-Bot coach mascot. A character sheet (scripts/assets/refs,
  not shipped) is the reference for five poses (happy, cheer, think, point, oops), picked from the
  lesson state. World badges and 8 kid crests replace the icon tiles, which stay as the fallback.
  The pipeline gained reference images (from ../chess-club).
- 2026-12-13: 1.4 no longer teaches the …Qb4+ defence or Bxc7 against early queen raids; they moved to the new advanced lesson 1.6 (parent's decision: too hard for the youngest, teach later).
- 2026-12-13 (round 3, clues when stuck): a two-step clue ladder wherever the kid has to find a move
  (lessons, Shield Check, Tournament Warm-up, puzzles): the piece glows, then the move is drawn. It climbs
  after `clueIdleMs` with no move (the timer waits while the coach talks), `clueStepMs` more, after
  `clueAfterWrong` undos at one position (practice only), or one step per tap of the lightbulb. Boss games
  at Club level don't auto-clue: the lightbulb pulses. Targets: the piece in danger (Threat Check), a hunt's
  answer, else the best sound plan move, else the engine's best (`src/game/clues.ts`). One clue count per
  position; a boss game with none and ≥ 2 stars shows a "Solo!" badge. A clued Shield Check solve isn't Good.
- 2026-12-13 (round 3, belts and comebacks; parent asked for real, non-cheesy progress):
  - Belts white → black (`src/game/belts.ts`), each 3–4 goals counted from real play only (dangers
    spotted, free pieces, checkmates, clean and no-clue boss games, real-board setups, old mistakes
    beaten, crowns, play days). Play days only count up; nothing is ever lost. Yellow comes in the
    first session or two. From blue on, goals ask for no-clue boss wins (the coach issues the challenge).
  - The belt ceremony is the one big celebration; Knight-Bot wears the belt (8 images from its sheet).
  - "You used to miss this": the oldest unbeaten miss from 7+ days ago leads Shield Check. Solved
    first try with no clue, the old move shows faded behind the new one and it counts as a comeback.
  - Profiles v3 (stats, belt, history); backups keep them; older profiles migrate.
- 2026-12-14 (round 4, more openings; parent picked three of five proposals):
  - New White world **Italian Arrow** (`src/plugins/openings/italian-game/`, 1.e4), for both kids,
    alongside the London: 3.1 Aim the Arrow (e4, Nf3, Bc4 aiming at f7, castle, d3, c3, h3, Nbd2),
    3.2 Guard the Center (…Nf6 hits e4: d3, or Nc3 against 2…Nf6), 3.3 Kick the Queen (1…d5 2.exd5
    Qxd5 3.Nc3, check blocks with a new piece, the pawn kick d4; 2…Qf6 3.Nc3), 3.4 Big Center (2.d4
    against every other reply; …c5: Nf3 then d4; 1…Nf6: e5; swap on d5 after …e6/…c6),
    3.5 Weak-Spot Tricks (Ng5 when f7 is guarded only by a king that can't castle, the Nxf7 fork,
    swap the …Nd4 bait knight, the pinned-knight surprise jump; its star goal is winning material
    or mate), 3.6 Arrow Boss Arena. Calm answers only: the Fried Liver attack is not taught.
  - "Early queen attacks as Black" was already Caro-Kann 2.4 (Kick the Queen); the round adds the
    White-side answers in 3.3 instead.
  - Explorer data copied from ../chess-openings: italian-game and scandinavian.
- 2026-12-14: Caro-Kann 2.7 "Shield vs Anything" (after the boss, like London 1.6): White opens with
  anything but e4/d4 (sub-1000 data: e3, Nf3, c4, g3, Nc3, d3, b3, f4). No lead-in: the bot's first
  move comes from the Réti explorer tree, with e4/d4 biased out. Star 2 is the three goals only (vs
  1.c4 the bishop stays home: …c6 first cost 34 cp there, so the door closes first, then …d5).
  Its own hint function (`anythingHints`) holds the engine findings; other nodes keep `shieldHints`.
- 2026-12-21 (round 5, not only for kids; the parent uses it too, and more openings and later
  middlegames are planned):
  - **"Player", not "kid", in code and on screen.** `KidBotAdapter` is now `BotAdapter`, `KidPanel`
    is `PlayerPanel`, `kidColor` is `playerColor`; where this spec says "kid", read "player". Saved
    data moves to v4 (`playerColor`; warm-up progress keyed under `players`). v1–v3 data and older
    backups upgrade on load with nothing dropped (unit-tested, and two e2e tests seed the old shape).
    The parent area is labelled "Settings"; the gate is unchanged. The repo name and the app's
    address are unchanged (renaming the repo would move the installed app).
  - **A third level, Advanced** (`src/game/levels.ts`), for players who read. Same lessons and the
    same spoken lines, plus: the coach's words as text (`CoachCaption`), board coordinates and the
    move list, book names (`bookName` on plugins and nodes), a tougher bot (depth +2, temperature
    ×0.75, hanging ×0.25: a first setting, to tune by playing), clues only on a tap (`autoClue:
    "never"`; the lightbulb pulses after the wait or after wrong tries), a rare Threat Check, and
    the two puzzle hunts as warm-ups (no Pawn Game or Hungry Horse). It is set by hand only:
    `adaptLevel` moves players between Starter and Club and never into or out of Advanced.
    **Starter and Club are unchanged.**
  - §1's "No reading required" now means Starter and Club. Every spoken line still has a clip;
    text shown only at Advanced (book names, the move list) is never spoken.
  - The real-board finish at Advanced says "Nice one!" instead of "Show a grown-up." A new line
    for it was tried twice and failed the voice check (the TTS returned 20–36 s clips), so none
    was added; look at the voice pipeline before the next batch of lines.
- 2026-12-21 (round 5, later the same day; asked for by the user on seeing the home screen):
  - **Openings go by their real names.** Plugin `title` is now "London System", "Caro-Kann
    Defense", "Italian Game" (was London Fortress, Caro-Kann Shield, Italian Arrow) at every
    level, so the plugin-level `bookName` is gone (lessons keep theirs). Lesson nicknames are
    unchanged. The three spoken "Welcome to the …" lines were re-recorded with the real names
    (the badge art prompts keep the old nicknames, so the art is not regenerated).
  - **Home is one row per opening** (was a tall winding path per opening, about three iPad
    screens for three openings): badge, name, side and lessons-done bar, then the lessons as a
    left-to-right path of 72 px tiles with crowns and stars; the lesson to play next has a
    glowing white ring. Three openings fit one iPad screen in either orientation. XP sits in
    the belt chip; "Play today" ends the header.
  - **Desktop.** The app is for iPad and desktop: content is centred with a maximum width,
    lesson and warm-up screens keep the side panel beside the board on wide windows, buttons
    show a pointer and a keyboard focus ring. The daily opening picker is an auto-fit grid.
  - **Voice pipeline fixed.** The TTS model now speaks its input word for word, so the
    "Director's notes" header was being read aloud (that is why takes came back 20–36 s long).
    The coach's direction moved to `COACH_STYLE`, sent as the part's `speech_metadata.style`;
    the text sent is only the line. Lines already shipped are not re-queued. A failed take now
    prints what was heard as well as its length.
  - **Two clips had shipped empty** since 2026-12-13 (`core.boss.intro`, `core.principle.rim-knight`:
    44-byte files left by an ffmpeg assertion in the trim-plus-loudness pass; the app fell back to
    the device's own voice for them). `assets:build` now treats a clip under 1 KB as missing, checks
    every output, and falls back to trimming and levelling in two passes; `validate` fails on an
    empty clip. Both were rebuilt from their original takes.
- **2026-12-21, round 5: "what now?" lessons for the London (1.7–1.9).** The parent asked what
  comes next; the answer agreed was depth before breadth: plans for after the setup, then a
  Slav-style opening for Black against 1.d4. Three lessons follow Queen Raid Masters, each
  starting from a position the earlier lessons reach, opponent to move:
  - **1.7 Step Back, Bishop** (…Bd6 met by Bg3; on …Bxg3 the rook's pawn takes back). A second
    good answer beside the trade that 1.2 and 1.3 teach: both are within a fifth of a pawn.
    The other pawn taking back loses about a pawn, so the engine grades it a mistake.
  - **1.8 Knight in the Middle** (Ne5; on …Nxe5 the pawn takes back and chases the knight; then
    Qg4, and once they answer her with the king or the g-pawn, the second knight). If they don't
    trade there is no fixed step: a queen step loses a piece against …Qc7, so any sound move
    counts there. No queen step either when their knight jumps to e4 (it needs an only-move
    two moves later), and no step for Bh6 when they ignore the queen (the clue shows it).
  - **1.9 Open the Door** (after the bishops are traded: Re1, then e3–e4; the knight takes back;
    if they take the other pawn, e4–e5 forks queen and knight). Named for the door that lesson
    1.1 closes.
  - **How a plan lesson grades.** Each has a short list of steps, each tied to the kind of
    position it was engine-checked in. Where steps fit, any of them is "our plan" (the order of
    two building moves is the player's choice; a different sound move gets the usual "good
    move, but today we practice our plan"); where none fits, every sound move counts. A free
    piece still comes first, and so does getting out of danger, except that a step which is the
    right way to take back must be that capture. While the player is behind in material the
    steps stand down (take back first), except the pawn fork that wins it back.
  - **The bot.** The real-games data ends before these positions, so the bot plays from the
    engine. Its shallow search spreads over many moves (it followed a main line about half the
    time with ordinary bonuses), so these lessons use large branch bonuses, 300 to 1000:
    measured, it now stays on engine-checked replies about nine games in ten. Negative bonuses
    keep it off replies the lessons don't cover (…f5 against the queen, where only taking in
    passing is good; …e5 before the pawn break, which makes the break a mistake; …Ne4 and …Ne8
    in 1.8). In 1.9 it walks into the pawn fork about one game in five at Starter, rarely above.
  - **Voice.** 25 new lines recorded (390 clips; ledger $9.39 of $30).
  - **Home row.** Nine lessons is the most one row holds on an iPad in landscape; tiles narrow
    from 84 to 66 px to fit (72 px buttons from 1280 px wide, 66 px below).
- **2026-12-21, round 6: the Slav Defense (a fourth opening; Black against 1.d4 2.c4).** The
  second half of the round-5 plan. Six lessons, all from the start position with White's
  1.d4 played for the player:
  - **4.1 Hold the Middle** (2…c6, the helper pawn; …Nf6; …Bf5 before …e6 when no knight hits
    the center pawn; the bishops trade on d3).
  - **4.2 Guard the Side Pawn** (Qb3 met by …Qc8, the one square that is sound whether or not
    the pawns have been swapped; Nh4 met by …Bg6 and …hxg6; the "little house" …h6).
  - **4.3 The Bishop Waits** (their knight on c3: …e6 first; a pin is broken with …Be7; the
    bishop comes out later by …b6 and …Bb7, or straight out once the door pawn has taken back).
  - **4.4 Swap in the Middle** (3.cxd5 cxd5; door first on the open lane; the Nb5 fork threat,
    played in 16% of real games after Bf4, is met by …Bb4+).
  - **4.5 They Push Past** (3.c5 e5! and …Bxc5; a later push is poked with …b6).
  - **4.6 Slav Boss Arena.**
  - **One plan, not six.** The whole opening is one ordered list of steps in `predicates.ts`,
    each tied to the kind of position it was engine-checked in (the London's 1.7–1.9 model).
    Hints, "our plan" and praise all read that list, so a lesson is a blueprint, bot steering,
    drills and a goal. Where no step fits there is no arrow and every sound move counts: that
    is deliberate after the strike in 4.5, where the open game has no short rule (candidate
    rules lost 45–180 cp in the tree walk).
  - **How it was checked.** A script walked the real-games tree from 2.c4, playing the hint
    against every reply seen in at least one game in 500, and engine-checked each hint (89
    hints, none over 45 cp, three at 31–44). A second script played each lesson 40 times
    against the lesson's own bot with Black following the arrow; what it found in the first
    six moves was fixed (which pawn takes back once the door is closed, where a loose bishop
    retreats, taking a piece left hanging mid-trade, …exd4 when they decline the strike,
    not taking a poked pawn that a piece guards).
  - **Not taught: the early bishop.** Against Bf4 or Bg5 before White's e3 (one real game in
    five) only …dxc4 holds, followed by only-moves with …b5. That breaks the standing "calm
    lines only" rule, so every lesson steers the bot off it with −900 bonuses. An honest gap:
    a real opponent will play it. It needs its own lesson later.
  - **Bot steering.** In the real-games phase a move's weight is its share of games times
    e^(bonus / temperature), so ±900 decides a branch. The bot reads one bias entry per
    position, so each lesson's entries are merged with the shared ones (`steer`).
  - **Home.** Four openings fit one iPad screen in both orientations after tightening the
    card spacing by a few pixels. A fifth will not: that is the point to add a per-player
    opening picker.
  - **Voice and art.** 62 lines recorded and the badge drawn (452 clips; ledger $10.33 of $30).
- 2026-12-22 (round 7; asked for by the user: the early bishop, a per-player opening picker,
  "what now?" lessons for the other three openings, voice housekeeping, and no device voice):
  - **The device's built-in voice is never used.** `VoiceCoach` had fallen back to
    `speechSynthesis` whenever a clip would not play (a slow first load, or audio not yet
    unlocked by a tap). That path is gone. A clip is fetched whole and played from memory; if
    it will not play it is retried once from its file; after that the line passes in silence
    for its reading time (the caption still shows at Advanced) and audio is unlocked again on
    the next tap. A test scans `src/` for `speechSynthesis`.
  - **Voice housekeeping.** `npm run assets:build` removes clips no line uses any more (four
    were left from reworded lines). The one-time auditions (`sample/`, `mascot-sample/`) are
    made only when `--only` names them, so a bare `npm run assets` queues nothing stale.
  - **Each player chooses which openings they see.** Settings (behind the parent gate) has an
    "Openings" section per player with one switch per installed opening; at least one always
    stays on. Saved as `hiddenOpenings` (a list of hidden ids, so a new opening shows by
    default; profiles v5, migrated from v4 as empty, and carried in backups). An opening that
    is off leaves that player's home screen, "Play today" choice, tournament warm-up drills
    and daily review; its review cards and comebacks wait with their schedule untouched.
    Lessons, stars, crowns, cards and belt credit are kept, still show in the parent's
    Progress list, and return when it is turned on again. This lifts the four-opening limit
    noted in round 6.
  - **Slav 4.7 The Bishop Comes Early** (Bf4 or Bg5 before White's e3, one real game in five;
    until now the bot was steered off it). The answer is the same wall, door pawn first
    (…e6), then …Be7 against the pin or …Bd6 to trade the bishop on f4; if they take the
    knight first the queen takes back. Measured and rejected: …dxc4 with …b5 (only-moves) and
    an early …Ne4 (lost up to 784 against ordinary replies). Lessons 4.1–4.6 still steer the
    bot away from the early bishop; 4.7 steers it in.
  - **A declared exception to the 45 cp rule: `isCalmChoice`.** In 4.7 the engine's first
    choice is the pawn grab the opening does not teach, so the calm move costs 59–77 cp
    against it and leaves Black 0.3–0.5 behind, an ordinary opening deficit. A node may mark
    such a move calm. `validate` then holds it to less than a slip (95) and to leaving the
    player no worse than −60 (`THRESHOLDS.calmFloor`); the coach grades it as a good move
    under the same floor unless the loss is blunder-sized (150), because against a slow reply
    the grab stays available for a move or two and its price rises. The Slav's predicate is
    true only while their bishop is out early, their door pawn has not moved and the side
    pawn can still be taken. No other node uses it.
  - **Slav 4.8 Knight to the Middle** (bishop outside and castled: …Ne4; if they take, the
    pawn takes back and chases their knight when our bishop is on d6, the bishop takes when
    it is on e7; otherwise …Nxc3 and …Be4) and **4.9 The Helper Strikes** (bishop inside:
    …b6, …Bb7, then …c5; the door pawn takes back on d5, …cxd4 if they wait, the knight takes
    back on c5). Both start from setups the earlier lessons' own hints build.
  - **Slav hints, all lessons** (found by the same walks and 40-game simulations): the queen
    takes back on f6 when the bishop is not out yet; the door pawn takes back any piece on
    d5; a free piece on the edge or in the middle is taken by a piece, not by the pawn that
    would leave its post; no building arrow while their knight sits between the bishops; no
    poke with their bishop on f4, and …Qb6 instead of …Qc8 there. The original walk from
    2.c4 is unchanged (89 hints, three at 31–44, none over 45).
  - **Caro-Kann 2.8 Poke the Chain** (Advance: …c5, swap pawns, both knights at the pawn on
    d4, then bishop, castle, rook to the open road) and **2.9 The Open Road** (Exchange: walk
    the bishop round to trade the bishop aiming at the king, take back toward the middle,
    then double rooks). The book queenside pawn march was rejected (lost 49–380 against
    ordinary replies). The steered tree and the engine-checked lines are generated from one
    list, so they cannot drift apart.
  - **Italian 3.7 Knight Tour** (Re1, Nbd2–f1–g3), **3.8 Break the Pin** (…Bg4 met by h3,
    Nbd2, Re1 and the tour; the queen takes back on f3, never the g-pawn) and **3.9 Center
    Break** (d3–d4 once the tour is done: before it the push loses a pawn; the a-pawn takes
    back on b3). The real-games tree ends at castling, so the bot plays these from the engine
    under large branch bonuses; at Starter its deliberate blunders still take it off the line
    in about one move in six.
  - **All new lessons sit after each opening's boss**, are "what now?" lessons on the London
    1.7–1.9 model (steps tied to the kind of position they were checked in; where no step
    fits there is no arrow and every sound move counts), and change nothing in the lessons
    before them. Every opening now has nine lessons, the most one home row holds.
  - **"Play today" cards** have real padding: `.btn` sets its min-height outside Tailwind's
    layers, so the cards' `min-h` had never applied and the name sat on the bottom edge.
  - **Voice.** 75 new lines recorded (527 clips; ledger $11.30 of $30).
  - **The belt screen explains itself** (the user opened it and could not tell what the three
    unlabelled rings with "1/1, 2/2, 0/3" meant). It now shows the whole path, white to
    black, with where the player stands (earned, wearing now, next, later). Any belt can be
    picked: the coach wearing it, what it shows, and each goal as a row with its picture, the
    goal in words with its number ("Finish 3 lessons"), one line on where in the app it
    happens and what counts, a bar and "1 of 3". Earned belts show the day they were earned;
    later belts show what already counts toward them. The home chip now names the belt (and,
    on wide screens, "1 of 4 to Green"). This puts words on a screen Starter and Club players
    see, at the user's request: the pictures, bars and tap-to-hear stay, so it still works
    without reading, and no spoken line changed. The belt rules themselves are unchanged.
- 2026-12-22 (round 8; asked for by the user: show which version the app is, with an updater):
  - **Version.** The version is the number of commits on main (37 for this change), baked in at
    build time with the commit's short id and date (`vite.config.ts`, `src/pwa/version.ts`). The
    deploy workflow fetches the whole history so the count is right. It shows as a small line
    under the openings on the home screen and, with the date and commit, in Settings → App version.
  - **Updater.** The service worker changed from "take over at once" to "download, then wait"
    (`registerType: "prompt"`), because taking over at once could swap the app's files under a
    lesson in progress. A new version is found by the browser when the app opens, by the app
    when it comes back to the front (at most once an hour), or by "Check for updates" in
    Settings. It downloads whole in the background, then waits. The home screen then shows a
    card ("Version 38 is ready", Update, or close it for later); Settings shows the same with
    every step named (checking, downloading, ready, updating, up to date and when it last
    checked, no connection, failed). It is switched to on a tap, or by itself when the app is
    opened with an update already waiting (once per visit, in the first four seconds, before a
    lesson can have started). Never during a lesson: the card is only on the home screen. After
    an update the home screen says "Updated to version 38" once.
  - **`version.json`** sits beside the app, is never cached, and is how a running app learns the
    number of the version on its way.
  - **Network.** The updater talks only to the app's own hosting (the service worker check and
    `version.json`) and sends nothing about the player. This is the one exception to "no runtime
    network calls".
  - **How it was checked.** Unit tests cover the state machine. The update itself was rehearsed
    against the built app in a real browser: version 100 installed and saved for offline use; a
    check found nothing; version 101 was published, found, downloaded, shown as ready and
    applied from the home card; version 102 was found by the browser alone and switched to on
    the next open; with the network off the check said so and the app still loaded.
  - **Devices that already have the app** run the old "take over at once" worker and the old
    screens, which cannot show the card: they pick this version up the first time the app is
    fully closed and opened again. From then on updates go as above.
- 2026-12-23 (round 9; from the user playing the Caro-Kann: "it's telling you places to go, I go
  there, and then it goes, there was a better move"; also "I don't know what all these different
  icons mean", and wanting more information and a way to take a move back):
  - **The coach never contradicts its own advice.** The arrow, the clue, "try this one" after an
    undo and the grade each used to decide for themselves. In simulated lessons about one
    suggestion in eight was then corrected, called weaker, or met with silence. They now all
    read one answer, `src/game/advice.ts`. The lesson's hint is the advice when it is on the
    lesson's engine-checked lines, or when the app's engine finds it no mistake and less than a
    slip. Otherwise (the opponent left the book and the usual move no longer works) the arrow
    shows the best sound plan move, else the best sound move. A move the app points at is always
    graded as a good move, in every stage; a plan move in Build or Remember is measured against
    the advice, not against an engine move the lesson never showed. Review drills use the same
    advice. `npm run audit:advice` plays Build and Remember of every lesson against the bot and
    fails if any advised move is corrected; it is part of the checks before a release.
  - **Arrow timing.** On the lesson's own lines the arrow is drawn at once. Elsewhere it waits
    for the engine (about a second), so an arrow is never drawn and then changed.
  - **Back.** One tap takes back the player's last move and the reply. Free in Build, Remember
    and free play; in a boss game it uses one of the game's take-backs (Starter 3, Club and
    Advanced 1), the same ones the "take it back?" offer uses.
  - **Why?** Plays the lesson's own recorded reason for the move on show. It lights up only when
    a move is already shown (an arrow or a full clue) and a lesson has a line that fits this
    position, so it never gives a move away.
  - **Words on icons.** Every button and stage on the board screens has its name under the
    picture, at every level, and the boss stars are named (Safe, Plan, Ready). A Key button in
    lessons and "What everything means" on the home screen list every picture with one sentence.
    On-screen text only; the lessons still need no reading.
  - **Move note (Advanced).** The last move in words ("Bg4: a little weak. Stronger: dxe4.").
    A move that was taken back does not name the answer.
- 2026-12-23 (round 10; the user agreed to it as the next step): **the look-back after a boss game.**
  - A boss game ended with stars and no word on which moves cost them. The result screen (and the
    game-over screen of a boss game) now has a purple "Look back" button, and the coach invites
    the player to tap it.
  - **Which moves.** The controller logs each boss move that stood, with the grade it got at the
    time. `src/game/lookBack.ts` picks up to three that cost the most, in the order played. Cost
    is the drop in the chance of winning (the advantage meter's curve), so a pawn counts in an
    even game and hardly at all in a won one; a missed checkmate always counts. Moves graded
    good or playable are never shown, so the look-back can't contradict the game. Moves taken
    back are not shown. With no costly move it shows the player's best one; with neither, there
    is no button.
  - **Each moment** replays the move with what it allowed (the red arrow and the coach's line),
    then the board goes back and the player looks for a better move, with the usual clues. Found
    without help: 5 points. Stars, crowns and belts do not change. If the Plan star was missed
    the coach says so at the end, since no single move explains it.
  - Advanced also shows the move in notation. Ten new clips ($0.12), including two belt lines that still
    said "both world bosses" from when there were two openings.
- 2026-12-23 (round 11; the user: "start filling in the 'why?' gaps next"): **"Why?" answers most moves.**
  - The button only knew what a lesson had said about a move, so ordinary good moves (taking a
    free piece, bringing a knight out, guarding a pawn) had no answer. `src/game/reasons.ts` now
    reads the reason off the board, in any opening, after the lesson's own words and its
    sibling lessons' have been tried.
  - **Only true reasons.** Each rule checks what its line says: exchanges are counted to the end
    before a capture is called free or a good deal, and "attacks" means a legal capture. It
    explains the move the advice chose and never judges one. Quiet regrouping moves that fit no
    rule still get no answer.
  - 26 lines, the same at every level. `npm run audit:advice` reports how many moves are explained and by
    what; `-- --weak` lists the ones that are not.
- 2026-12-23 (round 12; the user picked four next steps, "start with checkmate"): **Finish the Game.**
  - The app taught the first ten or fifteen moves and then said "Go for checkmate!" without ever
    teaching how. A bar under the openings (home still fits one screen) opens six lessons:
    Checkmate or Stalemate?, The Rook Ladder, Queen and Rook Ladder, The Queen's Box, Checkmate
    Boss, and The Rook's Box, the hardest, after the boss. They open in order.
  - **Each ending:** Watch (the coach plays it, saying why the first time each reason comes up),
    Build (the same start, with arrows), On your own (a fresh random start, clues if asked for).
    The boss is three random endings in a row. The first lesson shows the same three pieces as
    checkmate, stalemate and just check with the squares around the king marked, has eight to
    sort, then three wins with a stalemate to dodge.
  - **One method, tested on everything.** `src/mates/method.ts` makes the box smaller, stops at
    two squares, brings the king, and mates; with two pieces it climbs the ladder. The obvious
    rule ("always shrink the box") went round in circles, so the queen and rook moves are worked
    out ahead of time such that each is nearer to mate. The tests play it from every queen and
    every rook position against every defence.
  - Stalemate, or a piece left where the king can take it, is shown and taken back. Stars:
    checkmate, nothing taken back, no clues. After 20 moves (32 with one rook) the arrows come on
    by themselves where clues do; at fifty the ending starts over, as a draw would.
  - Saved with the lessons (no new field, so no migration). Counts toward "finish lessons" and
    "find checkmates" for belts; no crowns, and no effect on the level. 33 clips ($0.39).
- 2026-12-23 (round 13; the second of the four next steps): **Tactics.**
  - The warm-ups had free pieces and mate in one, both a single move. Four lessons now teach
    tricks that take two: Forks, Pins, Skewers, and a boss that does not say which it is. Home has
    two slim bars under the openings, Tactics and Finish the Game, and still fits one screen.
  - **Each puzzle:** play the trick, see it drawn on the board, the opponent answers, then take
    what was won. A wrong move is shown and taken back; clues work as in the other puzzles. Each
    lesson starts with one the coach plays, then six to solve. Stars: five of six first time and
    with no clue is three, three is two.
  - **From the player's openings:** `scripts/gen-tactics.ts` plays on from the lesson lines, tries
    every mistake the opponent could make, and keeps those that allow one clear trick. Openings a
    player has turned off only fill in where their own have too few (skewers are rare). Each go at
    a lesson brings the next six.
  - **Checked:** the trick is clearly the best move and wins at least two pawns' worth, at two
    search depths; `npm run validate` checks every puzzle again. Nothing else can simply be taken.
  - Saved with the lessons (no migration); no crowns, no effect on the level.
- 2026-12-23 (round 14; the third of the four next steps): **Smaller mistakes come back too.**
  - Blunders and missed chances were already saved for the daily review. The smaller mistakes the
    look-back shows (at most three a game) now join them when a boss game ends, whether or not the
    player opens the look-back. Kind `slip`, "Better move there" in the settings area.
  - Big mistakes come first, and at most two of the day's five are small. A small one never makes a
    comeback (no fanfare), is not saved where the position is saved already, and is the first to go
    when the list is full (100).
  - A saved mistake now keeps what had just happened in the game (`context`), so the review grades
    a move there the way the game did. Optional fields: old saves and backups load as they are.
- 2026-12-23 (round 15; the last of the four next steps): **Printed sheets for readers.**
  - The picture recipe cards were already one page an opening, for players who don't read. The
    same screen (Settings, Printables) now has a second style, Reader's sheets: the setup and its
    moves in notation, why each first move is played, what to play against each answer under its
    book name, and a fork, a pin and a skewer to find, with the answers upside down.
  - Everything comes from the opening's lessons and tactics (`components/print/sheet.ts`), so a new
    opening gets a sheet with no extra writing. The picture cards have not changed.
- 2026-12-23 (round 16, found while checking the live app): **The engine restarts if it does not start.**
  On a first visit the app saves about 10 MB for offline use, and the engine's own file could stall
  halfway down beside it, with no error. The coach then thought for ever after the first move.
  `UciEngine` now gives a start 10 s, then starts the engine afresh with twice as long, up to a minute.
- 2026-12-23 (round 17, corrects round 16): **A frozen connection is got around, not only retried.**
  On the live app the stall turned out to be the browser's whole connection to the host: every file on
  it stops, so a restarted engine stalled too. A request without credentials uses a separate connection
  and gets through. `net/download.ts` fetches that way once a file has gone 4 s without a new byte; the
  voice clips, the bot's opening data and the engine's second try all use it.
  A real freeze was got around this way on the live app. The separate connection can fail as well, so
  the engine's second start keeps asking for its files until its time runs out.
- 2026-12-23 (round 18): **"Play today" offers Tactics and Finish the Game too.**
  - After the warm-up and the Shield Check, the two are cards beside the openings on the choice screen,
    in their home-screen colours. A tap opens that path's next unfinished lesson, or its boss once all are
    done. It is still one lesson a session, the player still picks it, and any of them earns the third star.
  - The checkmate tables are fetched through `net/download.ts` too: on the live app a freeze left that
    lesson's loading screen up for good. That screen now has an exit.
