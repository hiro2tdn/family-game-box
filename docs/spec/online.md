# Family Game Box spec: sync, tech stack, disconnection

Spec index: [../spec.md](../spec.md). Section numbers match the index.

## 2.2 Game synchronization

- A game is represented as "start options + seed + number of players + history". The history is the sequence of actions and resignations. Who sits where is kept as seats per room member number (`seats`)
- Everyone in the room sees the same screen and can do the same things. No distinction between the room creator and those who joined later
- Room member numbers: 0–3. On entering, a member takes the smallest free number (the creator is 0)
- The room server is the referee (`src/worker/hub.ts`, inside the room's Durable Object), like commercial online games. It keeps the room's state: everyone's name and color, the game select (`Lobby`), who pressed Ready, the game being played (`Match`: start options + seed + seats + history) and who pressed "Play again". Its copy is authoritative and is saved in the Durable Object's storage, so it survives server restarts and reconnections. Phones send what they did; the server checks it and tells everyone in the room
- The server checks every action against the game's rules (`src/platform/rules.ts`: the rule part of every game, without screens; `tests/rules-registry.test.ts` checks it lists the same games as `registry.ts`). It accepts an action only for the sender's own seat, or for a CPU seat from anyone in the room (a CPU seat can't resign). An action that isn't allowed, is for another game or doesn't fit the history is not passed on; the server sends the sender the whole game back (`sync`)
- Only the server starts games: alone with "Start", when everyone is Ready, when every player pressed "Play again", or "Restart" from a player of the game. It chooses the seed with a secure random number, so no phone can pick a favorable deal, and decides seats, colors and names as before (`assignSeats`, `seatColorsFor`, `seatNames`)
- The server does not run timers and does not think for the CPU (both would keep it running and cost money). CPU moves are worked out by the phone of the connected member with the smallest number (`cpuTurn.ts`) and sent like a human move; the server only checks they follow the rules. CPU moves come from the game seed and move count, so if two phones send the same CPU move while the job moves between them, it is the same move and the second is a duplicate
- Live state (ghosts) and stamps are passed on without checks (they don't affect results). Live state only from players of the current game
- Only one history entry (action or resignation) is sent at a time; the full state is never sent
- Every device rebuilds the same state from "initial state + action history" (game modules must be deterministic; games using randomness include the seed in the initial state). The server keeps the latest state in memory so it doesn't replay the whole history for every action
- Phones show their own action at once and send it (`entry` with the history position and seed). When an action from the server doesn't fit the local history (another game, a different action at that position, a gap), the phone asks for the whole game (`need-sync`)
- On entering (and re-entering) the room, the server sends the whole room state (`state`), and the phone takes it as is: the game in progress (or game select if there is none), the game select, Ready, "Play again", names and colors. A game kept in the browser is only shown until this arrives
- Actions (including resignations) after the game is decided are not added to the history — e.g. another player's score arriving in a challenge game after it was decided. Adding them would only grow the history and re-show the result screen
- In games where everyone acts at once (challenge and pick-at-once games), two actions sent almost simultaneously can land on the same history position. If the server has a different action at the same position (`classifyEntry` conflict), it appends that action to the end of the history and sends it to everyone, and sends the whole game back to the sender to align order. Neither action is lost
- Secret picks (games where everyone picks at once and must not see the others' picks first: the pick-at-once kit `roundsRules`, `cave`, `yubisuma`, `tataite`, and the votes of `wordwolf` and `fakeartist`): the game's rules give `secretChoices(state)`, true while some have picked and some have not (`partlyChosen` in `src/platform/kit/party.ts`). While it is true the server keeps arriving actions (`held` in the saved state, with who sent them) instead of adding them to the history, and tells everyone only which seats have picked (`held` message; the screen shows "Picked" through the board's `held` prop). When the action that makes it false arrives (everyone has picked), the server adds all kept actions and that one to the history in arrival order and sends them to everyone at once (`entries`); each phone replaces its own kept picks at the end of its history with them. So another player's pick never reaches a phone before everyone has picked, not even in the messages
  - What the server sends a member (`state`, `sync`) is that member's own view: the shared history plus the member's own kept actions at the end, and `held` (the seats that have picked). Duplicates and gaps are checked against that view
  - A resignation while picks are kept decides the game: the kept picks are dropped unseen and everyone gets the game again (`sync`)
- Messages (`ClientMessage` phone → server, `ServerMessage` server → phone) are in `src/platform/online/sync.ts`
- Implementation: `src/worker/hub.ts` (the referee), `src/platform/online/` (connection link.ts, messages and sync rules sync.ts, incoming messages peer.ts, screens OnlinePlay.tsx)

## 2.3 Tech stack

- Source control: GitHub
- Hosting: Cloudflare Workers static assets (auto-deployed on push to main via Workers Builds' GitHub integration). Used instead of Pages because it can live in the same Worker as the Durable Objects
- Automated tests: GitHub Actions runs 3 checks on PRs and pushes to main
  - `test`: rule and sync tests (Vitest, `tests/`), type check and production build (`npm run build`)
  - `lint`: code style (ESLint; React hook usage etc.)
  - `e2e`: screen tests (Playwright, `e2e/`). Runs the room server locally (`wrangler dev`), starts every game at phone width (375px) and checks for overflow and errors. It is built with `vite build --mode e2e`, where every game can be started alone with CPUs filling the seats (only for these tests; real games have CPU only in 2-player games). `e2e/sizes.spec.ts` plays every game against CPUs by pressing its buttons in a fixed order and checks that no visible part (cells, cards, buttons, panels…) changes size. Also checks two people in separate browsers can join the same room and play
- Room management and the referee: Cloudflare Workers + Durable Objects (one per room, `src/worker/`). Up to 4 people per room. APIs (all carry the passphrase, 2.9): `GET /api/rooms/:code/ws` (join via WebSocket; a room that doesn't exist yet is made), `POST /api/rooms/:code/leave` (remove the person with the re-entry token from the room)
  - App version: every build gets an id (`vite.config.ts`), compiled into the page and written to `dist/version.txt`. The phone sends it when joining (`?v=`); if it differs from the deployed one, the Worker refuses with `error` `version` (without waking the room) and the phone reloads the page (at most once a minute, `reloadForUpdate`; otherwise it shows "The app was updated. Please reload the page"). So an old page never plays against new rules on the server
  - Limits against mischief: joining and leaving are limited to 60 a minute per IP address (Workers Rate Limiting, `ratelimits` `CONNECT_LIMIT` in `wrangler.jsonc`; makes guessing other families' passphrases slow. Not applied in the e2e build). Each connection's messages over 40 a second are dropped, and a message over `MESSAGE_MAX` characters is ignored
- Game communication: every message goes over the room's WebSocket to the room server (2.2). Phones never connect to each other directly, so no one's IP address reaches the others and play works on any network (no STUN/TURN)
  - Live state during a game (`live` message: the game's seed and a small JSON `data`, at most `LIVE_MAX` characters, checked by `cleanLive`) is not stored in the history; the server passes it to the others with the sender. The screen hands it to the game by seat through `LiveContext` (`src/platform/live.ts`; used for ghosts)
- Language: TypeScript
- Frontend: Vite + React + TypeScript, chosen for abundant information and strong Claude Code support
- Workers / Durable Objects: TypeScript (managed with wrangler)
- Devices: phone first (portrait, tap input). Responsive so it's playable on PC too
- Sound: only simple effects generated with the Web Audio API (no audio files). No BGM

## 2.5 Disconnection and reconnection

- If someone disconnects during a game, others' screens show "Waiting for X to reconnect" (wait while even one participant is not connected)
- The disconnected side automatically tries to reconnect using room info kept in the browser (room code and a passphrase for re-entering with the same role). Reloading also returns to the same room and role
- On reconnection, the room server sends the whole current state to restore it (2.2)
- If not restored within 60s the game ends (remaining seconds are shown). Even after the end is shown, if the person comes back before anyone presses "Back to game select", play continues from where it was
- If everyone went back to game select while disconnected, the returning member gets game select from the server (the server's state is authoritative, so an old game never pulls everyone back)
- The disconnected person's own screen shows "Connection lost. Reconnecting…" The same text is shown in game select
- Phones can look "still connected" after the screen turns off or the app is switched, so liveness is checked (implemented in `src/platform/online/link.ts`)
  - Room WebSocket: the browser sends a ping every 6s; reconnect immediately if no reply within 5s (the room server replies automatically, without waking up)
  - The room server treats a connection with no ping for 20s as gone and tells the others (`roster`), so a phone frozen in the background drops out quickly
  - On returning to the screen, regaining network, or waking from sleep, check immediately without waiting
- A room nobody has been connected to for 60s is cleared, game included (2.2's saved state is deleted). Coming back later starts from game select
- A departed member's number may be reused by someone who joins later. When a member with that number comes back to the room, they are not treated as "departed"

## 2.9 Rooms by passphrase

- A room is decided by the passphrase: everyone who enters the same passphrase is in the same room; a different passphrase is a different room. Nobody creates or chooses a room, and room codes are never shown on screen (the room code is always `0000`, `FAMILY_ROOM` in `src/shared/family.ts`)
- The browser sends the passphrase in the header `x-family-key` (`encodeURIComponent`, so Japanese works), and for the WebSocket in the address (`?key=`). The Worker picks the room's Durable Object by room code plus `groupOf(passphrase)`: the first 128 bits of SHA-256 of the normalized passphrase (NFKC, trimmed, lower case: full-width/half-width and case differences give the same room). The server never stores the passphrase itself
- There is no server-side passphrase and nothing to set in Cloudflare. Anyone who guesses a passphrase enters that room, so the passphrase must be at least 4 characters (`KEY_MIN`, counted after normalizing) and the top screen asks for one that is hard to guess
- The passphrase is entered once per phone on the top screen ("Getting started": "Name" (optional, prefilled with the remembered name) and "Passphrase" (prefilled with the remembered one) inputs, a hint "4 or more characters. Something hard for others to guess", and "Enter room", disabled until the passphrase is long enough). Entering stores the name like the one in game select, remembers the passphrase in the browser (localStorage `kazoku-game-box:key`) and goes straight to game select
- A phone that remembers a passphrase enters its room right away when the site is opened. To switch rooms, "Leave room" and enter another passphrase (the saved game and re-entry info of the old room are dropped, and the phone leaves the old room)
- "Send" (to the right of "In room" in game select) shares the site's address and the passphrase as text ("ファミリーゲームボックスで遊ぼう！" and 「合言葉は「…」」) as one text (message, passphrase and address together; the address is not passed separately, since some apps then drop the text) through the share menu, or LINE's send screen when there is none. The passphrase is never put in the address
- Screen tests only (`vite build --mode e2e`): the address `/?room=1234` enters that room instead, so each test uses its own room (`enterRoom` in `e2e/helpers.ts`). In the real build that address is ignored (old links with a room code lead to the passphrase's room)
