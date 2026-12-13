# Development rules

- Specs: overall (rooms, connection, screen flow) in `docs/spec.md` (an index; the content is split by section into `docs/spec/` — read only the section files you need). Per game in `docs/games/<id>.md` (most 2–4 player games are grouped by category in `docs/games/<category>.md`; cards are `cards-party.md`). When a change affects the spec, update the matching spec file too
- Docs are written in English only, including on-screen text (write it in English, e.g. "Play again")
- Make a branch and a PR for every change (never push directly to main)
- When all PR checks pass, Claude may merge it right away (GitHub Actions `test`, `lint`, `e2e` and Cloudflare `Workers Builds: family-game-box` — all of them)
- If even one check fails or is unfinished, do not merge. Same when the cause is not the code (settings etc.): tell the user and wait
- Merge method: "Merge" (merge commit)
- For a PR that changes looks or behavior, open the preview URL in a browser before merging and check it (at phone width 375px)
- Talk with the user in Japanese, in plain words from the user's point of view
- On-screen text: don't write everything in hiragana; words normally written in kanji (選ぶ・残り・全部・一番・同じ・最後・隣・縦・横・枚・個 etc.) use kanji. Exceptions that stay hiragana: the hiragana words of the word games (`src/platform/kit/words.ts`), いぬ／ねこ, むぎお, and sound words like ころころ
- On-screen text uses the same generic words in every game (board games like shogi or reversi, and races too): 「対局」→「ゲーム」, 「投了」→「降参」, 「盤面を見る」→「画面を見る」, 「指し手」→「操作」, 「局面」→「状態」・「並び」. Stamps, "Play again", the result screen etc. are shared platform features (`src/platform/online/OnlinePlay.tsx`), never built per game

# Project essentials

- "Family Game Box": a collection of online multiplayer mini-games played only within the family. Play is only online, each person on their own phone (no single-device mode)
- Production: https://family-game-box.hiro2tdn.workers.dev/ (a push to main auto-deploys via Workers Builds)
- PR preview: `https://<branch name with / replaced by ->-family-game-box.hiro2tdn.workers.dev/` (e.g. `feat/game-guide` → `feat-game-guide-family-game-box…`). Each preview has its own Durable Objects, separate from production (3 per preview; the free plan allows 100 per account. Closing a PR makes `.github/workflows/cleanup-preview.yml` delete that preview, using the secret `CLOUDFLARE_API_TOKEN`)
- First game Inuneko Shogi (`inuneko`): rules in `docs/games/inuneko.md`
- The king piece of `inuneko` (both teams use the same pieces, dogs and cats mixed) is "Mugio", the user's own dog (an apricot Maltipoo). Never change its look; its name is only the background setting and never appears on screen

# Code map

- `src/App.tsx`: top screen (name and passphrase; also where "Leave room" goes) and storage. The room is decided by the passphrase: everyone with the same passphrase is in the same room; opening the site enters it right away once the phone knows a passphrase (`docs/spec/online.md` 2.9; `src/shared/family.ts` `groupOf`, browser side `src/platform/family.ts`: every `/api/*` call goes through `apiFetch`, which adds the passphrase). The room screen `OnlinePlay` loads later (`src/platform/lazy.ts`). Name and color are chosen in game select after entering a room (`OnlinePlay.tsx`; stored by `src/platform/name.ts`); only the first time on a phone, the name is entered with the passphrase on the top screen. No room code on screen or in the address (only the e2e build accepts `/?room=1234`, so each screen test has its own room)
- `src/platform/`: game-independent platform
  - `types.ts`: the game module contract `GameModule` (every new game satisfies it)
  - `registry.ts`: game list `GAMES` (add one line per new game)
  - `ui/`: shared parts for game screens (resign button `ResignButton`, choice button row `ChoiceGroup`, die picture `Die`, stamp pictures `stamps/` (one picture per stamp), player area usable with 3+ players `PlayerPanel` (`PlayerChips`: others in one row above the board; `PlayerInfo`/`MyBar`: your area below it; names from `seatNames.ts`)). Seat colors are `--seat0`–`--seat5` in `styles.css`. During a game the platform replaces them with the color each seat's person chose (`--color0`–`7`), so games just use the seat-number colors
  - `random.ts`: seeded random `seededRandom`, `mixSeed`, shuffle `shuffled`, die roll `dieRoll` (all deterministic)
  - `sensor.ts`: the phone's tilt sensor for tilt games (`useTilt`; finger drag stands in on a PC) and the iPhone permission `askSensor` (set as the game's `prepare`)
  - `ranking.ts`: result and ranking for most (or fewest) points wins, `rankResult`
  - `back.ts`: makes the phone/browser "back" act like the "‹" back button in the bottom menu (never leaves the site while in a room)
  - `session.ts`: a game = start options + seed + history. `replay` rebuilds the state from the history
  - `online/OnlinePlay.tsx`: screens after entering a room (game select ⇄ in game). There are 3 screens "Top", "Game select", "In game", moving only one step at a time; game select is split into "Game list" and "Game page" (description, settings, start) — `docs/spec/screens.md` 2.7. The result (shown in the game info frame under the board via `ui/resultSlot.ts`), stamps and "Play again" (starts when everyone presses it) also live here, shared by all games
  - `online/GameSelect.tsx` (game select parts: name and color, members, game list, settings, ready list), `online/ResultPanel.tsx` (the result), `online/parts.tsx` (bottom menu, stamps, invite button), `online/hooks.ts` (toast, result timing, reconnect wait): screen parts of `OnlinePlay.tsx`, which keeps the room logic and connection
  - `online/link.ts`: WebSocket to the room and WebRTC (DataChannel). Star topology: everyone connects to the relay (hub; chosen by the room server and handed over when it leaves). Rooms hold up to 4. The hub is only a behind-the-scenes relay; everyone in the room sees and can do the same things
  - `online/sync.ts`: message types and sync rules (pure functions, tested)
- `src/worker/`: Cloudflare Worker (rooms are split by the passphrase sent with each call. `/api/rooms/:code/ws`, `/api/ice`) and the room Durable Object (`room.ts`). The room server knows nothing about games
- Likes and play counts were removed (`docs/spec/screens.md` 2.8); game select lists each category in `GAMES` order
- `src/shared/room-protocol.ts`: types shared by Worker and browser
- `src/characters/`: original pictures of the family characters (Mugio, Shiba, Munchkin). Any game uses them via `CHARACTER_ICONS`
- All pictures are original SVG (no emoji). Pictures used by one game only go in `src/games/<id>/art/`, gathered in `src/games/<id>/art.ts`. One drawing style for all games: navy `#26324f` outlines, theme palette colors, and any dog/cat is a family character, but neither character names (むぎお) nor breed names (マルプー, 豆柴…) ever appear on screen — just いぬ／ねこ (`docs/spec/module.md` 2.1.1)
- `src/styles.css`: shared styles. Per-game styles in `src/games/<id>/style.css` (imported by `Board.tsx`)
- `src/games/<id>/`: per-game code. The game list (name, id, spec) and per-category code conventions (seat counts, CPU, parts used) are in `docs/games/README.md`
- Shared tools for 2–4 player games (`docs/spec/module.md` 2.1.1):
  - `src/platform/kit/`: `party.ts` (`SEAT_NAMES`, `partyRules()`, `partyBase`, `nextSeat`), `turns.ts` (`turnRules`: turn check and `getTurn` for turn-based games), `cpu.ts` (`pick`, `pickBest`), `grid.ts`, `cards.ts`, word list `words.ts`, play styles `rounds.ts` (everyone picks at once) and `challenge.ts` (everyone takes a challenge at once)
  - `src/platform/ui/`: screen frame `GameFrame` (turn-based games use `turnFrame` to line up turn and resign), grid board `GridBoard`, pick-a-piece-then-a-cell moves `usePieceMove`, picking cards `useCardPicks`, shared styles `kit.css` (`.kit-grid`, `.kit-btn`, `.kit-panel` etc.), `PlayingCard`, `RoundsBoard` (`roundsGame`), `ChallengeBoard` (`challengeGame`, `TimeBar`, `useTimeLimit`), timed quiz challenge `QuizPlay` (`quizPlay`), shared small pictures `Pictures` (`PICTURES`, `PictureArt`)
  - Game select is split by game category (`category`)
- `tests/`: rule and sync tests. Run with `npm test` (Vitest; write `import { test } from "vitest"`). `tests/games.test.ts` finds every `src/games/*/rules.ts` and plays it to the end CPU vs CPU (also checks that a seat whose turn it isn't is refused, that actions never change the old state, and that replaying the action log rebuilds the same state). `tests/kit.test.ts` tests the shared tools (`kit/`, `ranking.ts`, `random.ts`) directly
- `e2e/`: screen tests. `npm run e2e` (Playwright; after `vite build --mode e2e` (every game can then be started alone with CPUs), runs the room server locally with `wrangler dev`). `e2e/games.spec.ts` finds every game from the game select buttons, starts each at phone width (375px) and checks for overflow and errors (new games are included automatically). `e2e/sizes.spec.ts` plays every game against CPUs by pressing its buttons and checks that no part (cells, cards, buttons, panels) changes size when pieces are placed or text changes (new games included automatically). `e2e/online.spec.ts` checks two people in separate browsers can join the same room and play. In CI the e2e runs as 4 parallel jobs (`E2E_SHARD`, split in `e2e/shard.ts`: the slow `sizes.spec.ts` spread over 3 jobs, everything else in the 4th); the `e2e` check passes when all of them pass
- Code style check: `npm run lint` (ESLint; config `eslint.config.js`; also checks React hook dependencies)

# Adding a game

2–4 player games (the most common) follow the form in `docs/spec/module.md` 2.1.1:

1. Pick one play style: take turns / everyone picks at once (`roundsRules`) / everyone takes a challenge at once (`challengeRules`). The game starts in one of the shared ways of `docs/spec/module.md` 2.1.2 (right away / 3, 2, 1 with `useCountdown` + `GameFrame`'s `countdown` / everyone together then 3, 2, 1); never build a game's own start
2. Write `export const rules = ...` in `src/games/<id>/rules.ts` (rules and an automatic player `cpuAction` for the tests; `...partyRules()` sets players and seat names; also set `category`). No React or CSS imports
3. Combine with the screen in `src/games/<id>/index.ts(x)`: turn-based `defineGame({ ...rules, Board })` (`Board` built with `GameFrame`), pick-at-once `roundsGame(rules, { label })`, challenge `challengeGame(rules, Play)`
4. Add one line to `GAMES` in `src/platform/registry.ts`. It appears under its category in game select automatically
5. `tests/games.test.ts` tests it automatically (add a dedicated test in `tests/` if the rules have subtle mechanics)
6. Add a section to `docs/games/<category>.md` and add the game to the list in `docs/games/README.md` (the table and the id list per category)

A new 2-player game uses the same form (`rules.ts` + `Board`) with `...duoRules()` instead of `...partyRules()` (CPU with 3 strengths; build it with `levelSearch`).

`inuneko` and `reversi` implement `GameModule` directly: `Board` orients itself to `myPlayer` (own seat) and places the turn display and resign button (`ResignButton` with `onResign`; omit in games without resigning) on the player's own side. Start option choices can be built with `ChoiceGroup`.

Common rules: rules must be deterministic (randomness from the seed). CPU joins only 2-player games (`cpuAction(state, player, seed, level)`, strength 0 weak / 1 normal / 2 strong, chosen in game select). Other games are played only by the people in the room (2–4; 3–4 if the game doesn't work with 2); their `cpuAction` is used only by tests (and by the `vite build --mode e2e` build of the screen tests, which lets one browser fill seats with CPUs). Don't make similar games. The game count is kept at 100 (to add one, replace a similar or boring one). A game whose turn-order balance can't be fixed is removed and replaced by a new game, keeping 100. Screens fit a portrait phone (375px). Parts never change size during play (placing a piece or a text/number change must not resize cells, cards, buttons or panels: reserve space, hide instead of remove, fixed widths)

# Claude Code setup

- Skills in `.claude/skills/`: `/add-game` (add or replace a game, all steps) and `/ship` (checks → PR → wait for every check → preview → merge, with the `gh api` commands)
- `.claude/settings.json` allows the test, lint, type check, e2e and read-only git commands without asking

# Checking tips

- `npm run dev` (Vite) doesn't serve `/api/*`, so check online play on the preview URL
- Before making a PR run `npm test`, `npm run lint`, `npm run typecheck`, `npm run e2e` (e2e too when looks or behavior change). Package versions are pinned by `package-lock.json` (install with `npm ci`; use `npm install` only when adding/upgrading a package, and commit `package-lock.json` with it). This environment has Playwright's browser installed (don't run `npx playwright install`; upgrading `@playwright/test` breaks the match with the installed browser)
- Screens can first be checked locally with `npm run e2e` (the room server runs too). Still check on the PR preview URL as before
- Multiplayer can be tried in several tabs of one browser. Tabs share localStorage, so in each joining tab first open `/api/ice`, run `localStorage.removeItem('kazoku-game-box:play')`, then open the site (`/`) (every time, per joining tab). Otherwise it re-enters as another participant. On previews and production, use a passphrase of your own for testing (never the family's; don't write theirs anywhere)
- When a connection with the same role comes from another tab, the old one stops with "Opened on another screen" (as specified)
- Right after a deploy, cached old HTML can make JS 404. If the room screen file is missing the page reloads once automatically; if that still fails, reopen with `?v=<commit>` on the URL
- Workers Builds occasionally fails transiently (e.g. a package version just published to npm can't be downloaded yet). If it doesn't look like a code problem, retry with an empty commit. Don't retry repeatedly while the cause persists; retry after it's resolved (e.g. once npm serves it)

# Things this environment can't do (ask the user)

- Deleting GitHub branches, changing repository settings (Rulesets etc.)
- Anything in the Cloudflare dashboard (needs login). Build logs are only visible there
- Setting TURN keys (Worker secrets `TURN_KEY_ID`, `TURN_KEY_API_TOKEN`; without them only STUN is used)
