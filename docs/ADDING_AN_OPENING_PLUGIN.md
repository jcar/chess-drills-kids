# Adding an opening plugin

An opening is one folder. Core code never names an opening: the app finds plugins with
`import.meta.glob` (`src/plugins/registry.ts`) and Node scripts read the same folders
(`scripts/lib/plugins.ts`). To add one, add a folder. The contract is
`src/plugins/types.ts`. `src/plugins/openings/london-system/` is the worked example.

```
src/plugins/openings/<id>/
  index.ts        default export: OpeningPlugin (all nodes)
  predicates.ts   pure chess.js helpers: theme move, habit traps, praise, hints, structure
  assets.ts       pure data: badge/emblem art prompts (art direction only)
  __tests__/      opening-specific tests (optional, recommended)
```

## Checklist

1. **Plan the lessons on a board first.** For each node, write the blueprint line, the
   branches the bot should reach, and 5–8 review positions. Positions are move lists
   (`after("d4 d5 Bf4")`), never hand-typed FENs.
2. **Engine-check every player move before you write it down.** Use `createNodeEngine()`
   from `scripts/lib/nodeEngine.ts` in a scratch script (depth ≥ 14). Each player move you
   teach must lose ≤ 45 cp against the best move. Aim for ≤ 30: depth-14 scores move by
   10–20 cp with the hash state, so a 40 cp move can fail `validate` later. Also look at
   the top 5 replies. A sound-looking plan move can be a trap in one branch (the London
   found several, noted in its `index.ts`).
   One declared exception: `isCalmChoice` on a node. Where the engine's first choice is a
   line the opening deliberately does not teach (a pawn grab that needs a run of only-moves),
   the plan's usual move may be marked calm. `validate` then holds it to less than a slip
   (95 cp) and to leaving the player no worse than −60; the coach grades it as a good move
   within the same floor. Keep the predicate as narrow as the position that needs it, say
   in `index.ts` what was measured, and test that it is false everywhere else (the Slav's
   early-bishop lesson is the model).
3. **Write `index.ts`.**
   - `id` (kebab-case), `order`, `playerColor`, `repertoireSlot`, `accentTheme`,
     `fallbackIcon`, `introVoice`, `explorer` (a baked file in `public/data/explorer/`),
     `recipe` (the dream setup, both sides, for the printable card).
   - `title` is the opening's real name ("London System", "Caro-Kann Defense"), never a
     nickname: it is what the home screen, the daily picker and the recipe cards show.
   - `bookName` on each node ("Advance Variation: 3.e5 Bf5"): what chess books call the
     lesson, at most 64 characters. It is on-screen text for the Advanced level only,
     shown beside the lesson's nickname. Notation is fine here; it is never spoken, so it
     needs no clip.
   - Keep `shortLabel` to about nine letters and an opening to nine lessons at most: the home
     screen shows an opening as one row of tiles (they narrow from 84 to 66 px to fit), and a
     tenth tile wraps to a second line on an iPad in landscape.
     Four openings fill one iPad screen (`e2e/home.spec.ts` checks it). With a fifth, players
     turn off the ones they are not studying (Settings → Openings, per player); a new opening
     shows for everyone by default. Core code must read `shownOpenings()` from
     `src/store/openings.ts`, not the whole registry, wherever a player chooses or reviews.
   - Nodes: ids are `<plugin-id>.<name>`. `startingFen` is usually `START_FEN`. Use
     `after(...)` for a later start, and `leadInOpponentMoveSan` for Black nodes.
   - `blueprintSteps`: legal from `startingFen`. Voice only on the moves that matter.
     The final blueprint position must meet `evaluateStructure` (a contract test).
   - `guidedPrompt`, `recallPrompt`, `blueprintOutro`, `stageMoves`.
   - `opponentBranchBiases`: `at` is a move list from `startingFen` (use `""` for the
     start itself). Bonuses are in cp, added before the bot's softmax. This steers the
     bot into the node's topic.
   - `isThemeMove`: "our plan" for a sound move. Count recaptures, check escapes and
     moves that save an attacked piece, or the coach will call a good defence off-plan.
   - `detectHabitTrap`: `'nudge'` only for moves the engine rates sound. Fire it only
     in quiet positions (not in check, nothing hanging, nothing free), because
     `validate` checks every nudge along your lines.
   - `praise`: a `VoiceLine` that names the idea, or `null` for routine moves.
   - `evaluateStructure`: the node's own goal plus the three goals (center, pieces out,
     castled). It runs after every boss move, so keep it cheap and pure.
   - `guidedHintShapes`: arrows for the Guided stage. Pure; never mutate the board. Off your
     checked lines the app draws the arrow only if its engine agrees the move holds up
     (`src/game/advice.ts`), and shows a sound move instead if not. Run `npm run audit:advice`.
   - `reviewDrills`: positions with the player to move, where a sound plan move is the
     answer. Add each drill plus its answer to `engineCheckedLines` so `validate`
     checks it.
   - `bossPersonas`, optional `bossMoves` (default 12), `engineCheckedLines` (every
     blueprint and branch you teach).
   - `extraLines`: every line a predicate can say (habits, praise). Lines that only a
     function returns are not found any other way, so the voice build would skip them.
4. **Spoken lines.** Each is `{ voiceId: "<plugin-id>.…", voiceText }`, at most 14
   words, plain spoken English for a five-year-old, no square names or notation (the
   board arrows show where). Upbeat, never scary or babyish. All wording original:
   never copy from a book (`references/` is gitignored and copyrighted). Never put a
   real child's name in code, tests or prompts.
5. **Art.** In `assets.ts`, a badge prompt and any emblems: art direction only.
6. **Tests.** The plugin contract tests (`src/plugins/__tests__/plugin-contract.test.ts`)
   run on every registered plugin automatically. Add opening tests for your predicates,
   for example: drills' hints show the plan move, and every line praise or a habit can
   say is in the node's lines.
7. **Check it.**
   ```
   npx tsc -b && npx oxlint && npx vitest run
   npx tsx scripts/validate.ts --no-voice     # structure + engine check of every line
   ```
8. **Record the voice** (needs `GEMINI_API_KEY` in `.env.local`; costs money, capped by
   the ledger): `npm run assets -- --only=line/` then `npm run assets:build`. Then run
   `npm run validate` without `--no-voice`, which fails if any line has no clip.
9. Log any change to the lesson plan in `SPEC.md` §12.
