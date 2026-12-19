# Family Game Box spec: sync, tech stack, disconnection

Spec index: [../spec.md](../spec.md). Section numbers match the index.

## 2.2 Game synchronization

- A game is represented as "start options + seed + number of players + history". The history is the sequence of actions and resignations. Who sits where is kept as seats per room member number (`seats`). Only the room server holds this (`Match`, with an `id`: a separate random number that names the game; the phones only ever see the `id`, never the seed)
- Everyone in the room sees the same screen and can do the same things. No distinction between the room creator and those who joined later
- Room member numbers: 0–3. On entering, a member takes the smallest free number (the creator is 0)
- The room server is the referee (`src/worker/hub.ts`, inside the room's Durable Object), like commercial online games. It keeps the room's state: everyone's name and color, the game select (`Lobby`), who pressed Ready, the game being played (`Match`: id + start options + seed + seats + history) and who pressed "Play again". Its copy is authoritative and is saved in the Durable Object's storage, so it survives server restarts and reconnections. Phones send what they did; the server checks it and tells everyone in the room
- What a phone gets is that person's own view of the game (`MatchView`): the game's id, start options, seats, colors, names, the number of actions in the view (`step`), the result, and the state passed through the game's `view(state, seat)` (only what that seat may see: the game hides other players' hands, the order of the deck, the seed and so on; a game without `view` is sent whole). Once the game is decided the whole state is sent. A member who is not playing (joined during the game) gets no state. The seed and the history never leave the server, so a phone can't work out hidden cards or the coming dice from them. The view is kept in the browser only to show something until the server's arrives
- Game states are sent as JSON, so a state must survive JSON as it is: no `undefined` (use `null`), no `NaN`/`Infinity`, only plain objects and arrays (`tests/games.test.ts` checks every state and view while playing)
- The server checks every action against the game's rules (`src/platform/rules.ts`: the rule part of every game, without screens; `tests/rules-registry.test.ts` checks it lists the same games as `registry.ts`). A phone sends an action for its own seat (`act` with the game's id and the `step` of the view it was looking at) or a resignation (`resign`). If the rules accept it, the server adds it and sends everyone their new view (`step`). If not, and it came from the latest view, the server sends the reason back (`reject`, shown as an error message); an action from an older view that no longer fits is dropped silently (the newer view is already on its way). The same action sent twice from the same view (a double tap) counts once. An action for another game, or from a view the phone can't have yet, gets the whole game back (`sync`)
- Phones don't change their own screen before the server answers: their action shows when their new view arrives (a round trip to the server)
- Only the server starts games: alone with "Start", when everyone is Ready, when every player pressed "Play again", or "Restart" from a player of the game. It chooses the seed and the id with secure random numbers, so no phone can pick a favorable deal, and decides seats, colors and names as before (`assignSeats`, `seatColorsFor`, `seatNames`)
- The server thinks for the CPU: after a human action (and at the start), while it's a CPU seat's turn it calls the game's `cpuAction` and adds the move like any other, up to 400 moves at a time. The CPU sees only the shared history and its own kept picks (2 lines below), never a human's kept pick. CPU moves get their variation from the game seed and move count. The phones show a CPU move 0.7s after the previous move was shown (half that in games where everyone acts at once; `peer.ts`), so the server needs no timers. Moves arriving meanwhile wait their turn in order. Measured cost: most CPU moves take under 10ms; the strongest chess CPU up to about 1s
- Times are measured on the phones and taken as sent (decided 2026-12): in the timed games (the race kit `mole`/`calc`/`stroop`/`anagram`, `karuta`, `drawquiz`, `isutori`, `takenoko`, `tataite`) each phone sends its own time from showing the event to the tap (`ms`), and `stopwatch` sends its own score. The server checks only the range (0 to the time limit), never against its own clock: anything measured on the server includes network delay and jitter, and results must never depend on the network. A modified phone could send a false time; that is accepted (no detection either), as it is for any game a modified phone could play with outside help
- Live state (ghosts) and stamps are passed on without checks (they don't affect results). Live state only from players of the current game
- The server keeps the latest full state in memory so it doesn't replay the whole history for every action
- On entering (and re-entering) the room, the server sends the whole room state (`state`), and the phone takes it as is: the game in progress (or game select if there is none), the game select, Ready, "Play again", names and colors. A game kept in the browser is only shown until this arrives
- Actions (including resignations) after the game is decided are not added to the history — e.g. another player's score arriving in a challenge game after it was decided. Adding them would only grow the history and re-show the result screen
- Secret picks (games where everyone picks at once and must not see the others' picks first: the pick-at-once kit `roundsRules`, `cave`, `yubisuma`, `tataite`, and the votes of `wordwolf` and `fakeartist`): the game's rules give `secretChoices(state)`, true while some have picked and some have not (`partlyChosen` in `src/platform/kit/party.ts`). While it is true the server keeps arriving actions (`held` in the saved state, with who sent them; -1 for a CPU) instead of adding them to the history. The one who picked gets their new view with their own pick in it; everyone else is told only which seats have picked (`held` message; the screen shows "Picked" through the board's `held` prop). When the action that makes it false arrives (everyone has picked), the server adds all kept actions and that one to the history in arrival order and sends everyone their new view. So another player's pick never reaches a phone before everyone has picked, not even in the messages
  - A member's view (`state`, `sync`, `step`) is the shared history plus the member's own kept actions, and `held` (the seats that have picked); `step` counts both
  - A resignation while picks are kept decides the game: the kept picks are dropped unseen
- Messages (`ClientMessage` phone → server, `ServerMessage` server → phone) are in `src/platform/online/sync.ts`
- Implementation: `src/worker/hub.ts` (the referee), `src/platform/online/` (connection link.ts, messages and sync rules sync.ts, incoming messages peer.ts, screens OnlinePlay.tsx)

## 2.3 Tech stack

- Source control: GitHub
- Hosting: Cloudflare Workers static assets (auto-deployed on push to main via Workers Builds' GitHub integration). Used instead of Pages because it can live in the same Worker as the Durable Objects
- Automated tests: GitHub Actions runs 3 checks on PRs and pushes to main
  - `test`: rule and sync tests (Vitest, `tests/`), type check and production build (`npm run build`)
  - `lint`: code style (ESLint; React hook usage etc.)
  - `e2e`: screen tests (Playwright, `e2e/`). Runs the room server locally (`wrangler dev`), starts every game at phone width (375px) and checks for overflow and errors. It is built with `vite build --mode e2e`, where every game can be started alone with CPUs filling the seats (only for these tests; real games have CPU only in 2-player games). `e2e/sizes.spec.ts` plays every game against CPUs by pressing its buttons in a fixed order and checks that no visible part (cells, cards, buttons, panels…) changes size. Also checks two people in separate browsers can join the same room and play
- Room management and the referee: Cloudflare Workers + Durable Objects (one per room, `src/worker/`). Up to 4 people per room. APIs (2.9): `POST /api/rooms` (make a room, returns its code), `GET /api/rooms/:code/ws` (join via WebSocket; a code that was never made is refused), `POST /api/rooms/:code/leave` (remove the person with the re-entry token from the room)
  - App version: every build gets an id (`vite.config.ts`), compiled into the page and written to `dist/version.txt`. The phone sends it when joining (`?v=`); if it differs from the deployed one, the Worker refuses with `error` `version` (without waking the room) and the phone reloads the page (at most once a minute, `reloadForUpdate`; otherwise it shows "The app was updated. Please reload the page"). So an old page never plays against new rules on the server
  - Limits against mischief: making a room, joining and leaving are limited to 60 a minute per IP address (Workers Rate Limiting, `ratelimits` `CONNECT_LIMIT` in `wrangler.jsonc`; makes guessing other people's room codes impractical. Not applied in the e2e build). Each connection's messages over 40 a second are dropped, and a message over `MESSAGE_MAX` characters is ignored
- Game communication: every message goes over the room's WebSocket to the room server (2.2). Phones never connect to each other directly, so no one's IP address reaches the others and play works on any network (no STUN/TURN)
  - Live state during a game (`live` message: the game's id and a small JSON `data`, at most `LIVE_MAX` characters, checked by `cleanLive`) is not stored in the history; the server passes it to the others with the sender. The screen hands it to the game by seat through `LiveContext` (`src/platform/live.ts`; used for ghosts)
- Language: TypeScript
- Frontend: Vite + React + TypeScript, chosen for abundant information and strong Claude Code support
- Workers / Durable Objects: TypeScript (managed with wrangler)
- Devices: phone first (portrait, tap input). Responsive so it's playable on PC too
- Installing: the site is an installable web app (`public/manifest.webmanifest`, icons in `public/icons/`), so it can be added to the home screen and opens full screen. For the Play Store, `android/` is a thin Android app (Trusted Web Activity) that opens the same site; browsers keep working and everyone plays in the same rooms (`docs/dev/android.md`)
- Sound: only simple effects generated with the Web Audio API (no audio files). No BGM

## 2.5 Disconnection and reconnection

- If someone disconnects during a game, others' screens show "Waiting for X to reconnect" (wait while even one participant is not connected)
- The disconnected side automatically tries to reconnect using room info kept in the browser (room code and a re-entry token for re-entering with the same role). Reloading also returns to the same room and role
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

## 2.9 Rooms by room code and invite link

Decided 2026-12 (replacing the passphrase rooms): the app makes the room and gives it a room code; people join by an invite link or by typing the code. No QR code.

- Room code: 6 characters from `CODE_CHARS` (A–Z and 2–9 without the look-alikes 0, O, 1, I; 32 characters, about 1 billion codes; `src/shared/family.ts`). Typed codes are folded (`normalizeCode`: full-width → half-width, lower → upper case, spaces and hyphens dropped)
- Making a room: "部屋を作る" (Make a room) on the top screen calls `POST /api/rooms`. The Worker picks a random code (`randomCode`), asks that code's room Durable Object to mark itself created (`created` in its storage; if the code is already taken it picks again, up to 5 times) and returns the code. The phone then enters that room
- A room code works forever: releasing an empty room (2.5) clears the room and its game but keeps the `created` mark. The room's Durable Object is chosen by the code alone (`room:<code>`)
- Joining a code that was never made is refused (`error` `noroom`: "部屋が見つかりません。部屋コードを確かめてください", with "トップに戻る"), so a typo never makes an empty room. Making, making a room, joining and leaving are limited to 60 a minute per IP address (`CONNECT_LIMIT`, 2.4), which makes guessing codes impractical
- Invite link: `https://<site>/?room=<code>`. Opening it enters that room straight away (no top screen; the name can be set in game select). While in a room the address is the invite link, so a reload stays in the room
- The phone remembers the room it entered (localStorage `kazoku-game-box:room`) and enters it right away when the site is opened. "Leave room" forgets it and goes to the top screen with the code prefilled in the join field. The old passphrase (`kazoku-game-box:key`) is deleted on load; families who used a passphrase make a new room once
- Top screen ("はじめに"): "Name" (optional), "部屋を作る", then below a dashed line "部屋コード（招待された人）" with "部屋に入る" (enabled only when the code has the right form)
- Game select shows the room code to the right of "In room (N)", then "Send" (送る), which shares 「ファミリーゲームボックスで遊ぼう！」, 「部屋コード：K7M2QX」 and the invite link as one text through the share menu (LINE's send screen when there is none)
- Screen tests make their own room with `POST /api/rooms` and open its invite link (`enterRoom` in `e2e/helpers.ts`)

