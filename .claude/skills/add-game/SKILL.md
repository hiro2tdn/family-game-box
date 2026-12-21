---
name: add-game
description: Add a new game to Family Game Box, or replace an existing one (no fixed game count; similar existing games are proposed for removal). Use when asked to make, add or swap in a game.
---

# Add a game

Follow every step; background in `docs/spec/module.md` 2.1.1–2.1.2 and `docs/dev/code-map.md`.

## 0. Before writing code

- Read `docs/games/README.md` (game list, "Code conventions by category") and the spec file of similar games the game will join (`docs/games/<file>.md`). Pick its category from the one-level list there (by what you do in the game; never a "classic" or "world" style category).
- Look for existing games similar to it (same thing you do, same input such as tilt, same goal). There is no fixed game count: if any are similar, propose removing them to the user, saying which and why, and remove a game only once the user agrees. If none is similar, say so and just add it.
- Decide the seat count (2-player duo game with CPU, or 2–4 / 3–4 party game without CPU) and the play style:
  - take turns (`turnRules`) → `defineGame({ ...rules, Board })`, `Board` built with `GameFrame` / `turnFrame`
  - everyone picks at once (`roundsRules`) → `roundsGame(rules, { label })` (picks are kept secret by the server already). A game of its own where everyone picks at once in secret adds `secretChoices` and counts the board's `held` seats as picked (`docs/spec/module.md`)
  - everyone takes a challenge at once (`challengeRules`) → `challengeGame(rules, Play)`
- Pick one of the shared start styles (`docs/spec/module.md` 2.1.2). Never build a game's own start, result screen, stamps or "Play again".

## 1. Rules — `src/games/<id>/rules.ts`

- `export const rules = { ...partyRules() /* or ...duoRules() */, category, ... }`. No React or CSS imports.
- Deterministic: all randomness from the seed (`src/platform/random.ts`). Actions never mutate the old state.
- The state is sent to phones as JSON: plain objects, arrays, strings, finite numbers, booleans and `null` only (no `undefined`; use `null` for "not yet").
- Anything a player must not know (others' hands, the deck order, the seed, a hidden answer): add `view(state, seat)` that hides it, in the same shape (`HIDDEN` and `hideSeed` in `src/platform/kit/hide.ts`). The server sends each phone only its view during play (`docs/spec/module.md`). The board must draw from the view: a state with `seed` must hide it (the tests check), so put what the screen needs now (this round's question, the next dice…) in the state instead of working it out from the seed in the board.
- `cpuAction(state, player, seed, level)`: duo games use `levelSearch` (3 strengths); party games need one too (used by tests and the e2e build).
- Use the kit (`src/platform/kit/`) instead of writing your own turn order, grid, cards or ranking (`rankResult`).
- Only 2-player games get a CPU opponent in play (strength 0 weak / 1 normal / 2 strong, chosen in game select). Other games' `cpuAction` is used only by tests and the `vite build --mode e2e` build (one browser fills seats with CPUs).
- `inuneko` and `reversi` implement `GameModule` directly (not via the kit): their `Board` orients itself to `myPlayer` and puts the turn display and `ResignButton` on the player's own side. Start options can use `ChoiceGroup`.
- If the turn order can't be made fair, don't ship it: replace the game with a different one.

## 2. Screen — `src/games/<id>/index.ts(x)`, `Board.tsx` / `Play.tsx`, `style.css`

- Use the shared UI (`src/platform/ui/`: `GameFrame`, `GridBoard`, `PlayerChips`/`MyBar`, `kit.css`, `PlayingCard`, `Die`, `PICTURES`).
- Seat colors only through `--seat0`–`--seat5`.
- Pictures: original SVG only (no emoji) in `src/games/<id>/art/`, gathered in `art.ts`. Navy `#26324f` outlines; any dog/cat is a family character from `src/characters/`; on screen only いぬ／ねこ.
- Fits a 375px portrait phone. Parts never change size during play (reserve space, hide instead of remove, fixed widths).
- On-screen text: Japanese with normal kanji (see CLAUDE.md), and the shared words: ゲーム, 降参, 画面を見る, 操作, 状態／並び.

## 3. Register

- Add one line to `ALL` in `src/platform/registry.ts` with its name's reading (hiragana, write ー as the vowel) in `READINGS` (game select lists games in that order), and one to `RULES` in `src/platform/rules.ts` (the room server checks actions with it; `tests/rules-registry.test.ts` fails if they differ). If the user agreed to remove a game, remove its lines, folder, tests and docs.

## 4. Docs

- Add a `## <Name> {#<id>}`-style section to that spec file like the others there.
- Make the game's picture for game select: `npx vite build --mode e2e`, run `npx wrangler dev --port 8787 --ip 127.0.0.1 --var E2E:1` in the background, then `node scripts/previews.mjs <id>` (writes `public/previews/<id>.webp`; look at it). Delete a removed game's picture.
- Add the row to the table and the id to the category list in `docs/games/README.md`.

## 5. Check

- `npm test` (`tests/games.test.ts` plays it to the end automatically; add a dedicated test in `tests/` for subtle mechanics).
- `npm run lint`, `npm run typecheck`.
- `npm run e2e`. e2e tests are split by list position; to try only the new game first: `npx vite build --mode e2e && E2E_GAMES=<game name> npx playwright test e2e/games.spec.ts e2e/sizes.spec.ts`. Run the full `npm run e2e` before the PR.

Then finish with the `ship` skill.
