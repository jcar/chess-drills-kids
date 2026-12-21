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
  any line has no clip. The browser voice plays only if a clip fails to load at runtime.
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
