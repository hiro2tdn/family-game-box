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

# Long chats: suggest a handoff

- When the chat gets long, suggest moving to a new chat — but only at a natural break, never in the middle of a task
- Signs it is time: the conversation was already summarized (context was compacted) once, or it is long and a PR just merged or the user is about to start a new, unrelated task
- Good moments: right after a merge, or before starting new work. Bad moments: while checks are running, while editing, before a PR is merged
- Ask once in plain Japanese (e.g. 「会話が長くなってきたので、ここで新しいチャットに切り替えるのがおすすめです」); if the user says no, don't ask again for the same task
- With the suggestion, give a short handoff note to paste into the new chat: what was done (PR numbers), what is left, open branches or PRs, and anything decided with the user that isn't in the docs

# Project essentials

- "Family Game Box": a collection of online multiplayer mini-games played only within the family. Play is only online, each person on their own phone (no single-device mode)
- Production: https://family-game-box.hiro2tdn.workers.dev/ (a push to main auto-deploys via Workers Builds)
- PR preview: `https://<branch name with / replaced by ->-family-game-box.hiro2tdn.workers.dev/` (e.g. `feat/game-guide` → `feat-game-guide-family-game-box…`). Each preview has its own Durable Objects, separate from production (3 per preview; the free plan allows 100 per account. Closing a PR makes `.github/workflows/cleanup-preview.yml` delete that preview, using the secret `CLOUDFLARE_API_TOKEN`)
- First game Inuneko Shogi (`inuneko`): rules in `docs/games/inuneko.md`
- The king piece of `inuneko` (both teams use the same pieces, dogs and cats mixed) is "Mugio", the user's own dog (an apricot Maltipoo). Never change its look; its name is only the background setting and never appears on screen

# Code map (short; full map in `docs/dev/code-map.md`)

- `src/App.tsx`: top screen (name and look, make a room, join by room code). Rooms have 6-character codes and invite links `/?room=<code>` (`docs/spec/online.md` 2.9); every `/api/*` call goes through `apiFetch` (`src/platform/family.ts`)
- `src/platform/`: game-independent platform: game contract `types.ts`, game list `registry.ts` (`GAMES`) and the same games' rules only `rules.ts` (`RULES`, for the server), shared screen parts `ui/`, shared game tools `kit/`, seeded random `random.ts`, ranking `ranking.ts`, replay `session.ts`
- `src/platform/online/`: everything after entering a room (`OnlinePlay.tsx`: room state and moving between screens; screens `LobbyScreen.tsx` / `MatchScreen.tsx`; incoming messages `peer.ts`; result, stamps, "Play again"), connection `link.ts` (room WebSocket), messages and sync rules `sync.ts`
- `src/worker/`: Cloudflare Worker and the room Durable Object (`room.ts`), with the game referee `hub.ts` (checks every action with the games' rules `src/platform/rules.ts`, starts games, picks seeds, plays the CPU seats, sends each person only their own view of the game — never the seed or history). Shared types `src/shared/`
- `src/games/<id>/`: one folder per game (`rules.ts`, `index.ts(x)`, `Board.tsx`, `style.css`, `art/`). Game list and per-category conventions: `docs/games/README.md`
- `src/characters/`: the family characters (`CHARACTER_ICONS`). All pictures are original SVG (no emoji), navy `#26324f` outlines; any dog/cat is a family character, shown only as いぬ／ねこ (never character or breed names)
- Seat colors: use only `--seat0`–`--seat5` (`src/styles.css`); the platform swaps in each person's color, given in order of entering the room
- Game pictures in game select: `public/previews/<id>.webp`, made by `scripts/previews.mjs` (redo after adding a game or changing its look)
- Installable web app (home screen) and privacy policy: `public/manifest.webmanifest`, `public/icons/` (`scripts/icons.mjs`), `public/privacy.html` (`docs/dev/install.md`)
- `tests/` (Vitest; `tests/games.test.ts` plays every game CPU vs CPU automatically), `e2e/` (Playwright at 375px; every game included automatically; split into 4 CI jobs by `e2e/shard.ts`)

# Game rules (details: `/add-game` skill, `docs/spec/module.md` 2.1.1–2.1.2)

- Rules are deterministic (randomness only from the seed). No React or CSS in `rules.ts`. States are plain JSON (no `undefined`); hide what a seat must not know with `view(state, seat)`
- CPU joins only 2-player games (3 strengths). Other games are played only by people in the room (2–4, or 3–4); for debugging, someone alone can start any game, with the test `cpuAction` filling the seats. `pi` and `pivoice` can be played alone (1–4) and never have a CPU
- No fixed number of games (the 50-game limit was dropped in 2026-12). When adding a game, look for existing games similar to it and propose removing them to the user (the user decides; remove only with their OK). A game whose turn-order balance can't be fixed is replaced
- Screens fit a 375px portrait phone (wide games can set `landscape: true` to be played sideways: `docs/spec/module.md` 2.1). Parts never change size during play (reserve space, hide instead of remove, fixed widths)
- Never build a game's own start, result, stamps or "Play again": use the shared ones

# Claude Code setup

- Skills in `.claude/skills/`: `/add-game` (add or replace a game, all steps) and `/ship` (checks → PR → wait for every check → preview → merge, with the `gh api` commands)
- `.claude/settings.json` allows the test, lint, type check, e2e and read-only git commands without asking

# Checking (more tips: `docs/dev/checking.md`)

- Before a PR: `npm test`, `npm run lint`, `npm run typecheck`, and `npm run e2e` when looks or behavior change
- Install with `npm ci` (versions pinned by `package-lock.json`; `npm install` only to add/upgrade a package, committing the lock file). Don't run `npx playwright install` or upgrade `@playwright/test`
- `npm run dev` doesn't serve `/api/*`: check online play on the PR preview URL
- On previews and production make a test room of your own, never join the family's room (don't write its code anywhere)

# Things this environment can't do (ask the user)

- Deleting GitHub branches, changing repository settings (Rulesets etc.)
- Anything in the Cloudflare dashboard (needs login). Build logs are only visible there
