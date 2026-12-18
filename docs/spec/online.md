# Family Game Box spec: sync, tech stack, disconnection

Spec index: [../spec.md](../spec.md). Section numbers match the index.

## 2.2 Game synchronization

- A game is represented as "start options + seed + number of players + history". The history is the sequence of actions and resignations. Who sits where is kept as seats per room member number (`seats`)
- Everyone in the room sees the same screen and can do the same things. No distinction between the room creator and those who joined later
- Room member numbers: 0–3. On entering, a member takes the smallest free number (the creator is 0)
- Topology is a star with the relay (hub) at the center. The hub is purely a behind-the-scenes relay for communication: not shown on screen, and it grants no extra abilities. Others exchange messages only with the hub, and the hub's copy is authoritative. Actions sent by others are validated by the hub and relayed to the rest (on mismatch the hub sends back the whole game). Game selection, game start and returning to game select are likewise synced to everyone through the hub
- The room server chooses the hub. The first to enter becomes the hub; when that person leaves via "Leave room" or is disconnected for 15s without returning, it is handed to the connected member with the smallest number (the server tells everyone via `hub` and they start over with the new hub). A former hub who comes back joins as an ordinary member
- The hub tells the others the list of currently connected members (including the hub)
- Only one history entry (action or resignation) is sent at a time; the full state is never sent
- Every device rebuilds the same state from "initial state + action history" (game modules must be deterministic; games using randomness include the seed in the initial state)
- Only on reconnection does the side still connected send the full current state to restore it. Concretely, right after the hub and another member connect they exchange "history length and seed"; if it's the same game the side with the longer history, and if it's a different game the hub, resends the whole session (start options + seed + history)
- If a received action conflicts with the local history, request a full resend. Actions carry which game they belong to (seed); actions of a different game are not added (the hub sends back the current game; others request a resend)
- Actions (including resignations) after the game is decided are not added to the history — e.g. another player's score arriving in a challenge game after it was decided. Adding them would only grow the history and re-show the result screen
- In games where everyone acts at once (challenge and pick-at-once games), two actions sent almost simultaneously can land on the same history position. If the hub has a different action at the same position (`classifyEntry` conflict), it appends that action to the end of the history and sends it to everyone, and sends the whole game back to the sender to align order. Others request a full resend when an action from the hub differs from their local one at the same position. Neither action is lost
- Implementation: `src/platform/online/` (connection link.ts, sync rules sync.ts, screens OnlinePlay.tsx)

## 2.3 Tech stack

- Source control: GitHub
- Hosting: Cloudflare Workers static assets (auto-deployed on push to main via Workers Builds' GitHub integration). Used instead of Pages because it can live in the same Worker as the Durable Objects
- Automated tests: GitHub Actions runs 3 checks on PRs and pushes to main
  - `test`: rule and sync tests (Vitest, `tests/`), type check and production build (`npm run build`)
  - `lint`: code style (ESLint; React hook usage etc.)
  - `e2e`: screen tests (Playwright, `e2e/`). Runs the room server locally (`wrangler dev`), starts every game at phone width (375px) and checks for overflow and errors. It is built with `vite build --mode e2e`, where every game can be started alone with CPUs filling the seats (only for these tests; real games have CPU only in 2-player games). `e2e/sizes.spec.ts` plays every game against CPUs by pressing its buttons in a fixed order and checks that no visible part (cells, cards, buttons, panels…) changes size. Also checks two people in separate browsers can join the same room and play
- Room management and message relay: Cloudflare Workers + Durable Objects (one per room code, `src/worker/`). Up to 4 people per room. The room server forwards each game message only to the members it is addressed to, without reading it, and chooses the hub. Connected members are reported to the room list (Durable Object `RoomIndex`, one global instance). APIs (all need the family passphrase, 2.9): `GET /api/auth` (is the passphrase right), `GET /api/rooms` (rooms being played now; the top shows who is in the family room), `GET /api/rooms/:code/ws` (join via WebSocket; a room that doesn't exist yet is made), `POST /api/rooms/:code/leave` (remove the person with the passphrase from the room).
- Game communication: every message goes over the room's WebSocket and the room server relays it (`relay`: the sender lists the members it is for; the server passes `from` and the data on unchanged, at most `RELAY_MAX` characters). Phones never connect to each other directly, so no one's IP address reaches the others and play works on any network (no STUN/TURN). Messages still follow the star: the hub sends to everyone, the others send only to the hub
  - Live state during a game (`live` message: the game's seed and a small JSON `data`, at most `LIVE_MAX` characters, checked by `cleanLive`) is not stored in the history; the hub relays it to the others with the sender. The screen hands it to the game by seat through `LiveContext` (`src/platform/live.ts`; used for ghosts)
- Language: TypeScript
- Frontend: Vite + React + TypeScript, chosen for abundant information and strong Claude Code support
- Workers / Durable Objects: TypeScript (managed with wrangler)
- Devices: phone first (portrait, tap input). Responsive so it's playable on PC too
- Sound: only simple effects generated with the Web Audio API (no audio files). No BGM

## 2.5 Disconnection and reconnection

- If someone disconnects during a game, others' screens show "Waiting for X to reconnect" (wait while even one participant is not connected)
- The disconnected side automatically tries to reconnect using room info kept in the browser (room code and a passphrase for re-entering with the same role). Reloading also returns to the same room and role
- On reconnection, the side still connected resends the whole current state to restore it
- If not restored within 60s the game ends (remaining seconds are shown). Even after the end is shown, if the person comes back before anyone presses "Back to game select", play continues from where it was
- If everyone went back to game select while disconnected ("Back to game select" doesn't reach disconnected members), the returning member also moves to game select. The old game is not resent to pull everyone back. The hub remembers seeds of games it left (returned to game select / started the next game) and sends "Back to game select" to anyone coming back with such a game (`hostHelloReply`). For a game unknown to the hub (e.g. right after a hub change), it has the game sent and continues as before
- The disconnected person's own screen shows "Connection lost. Reconnecting…" (or "Reconnecting to the room members…" when connected to the room but the hub isn't). The same text is shown in game select
- Phones can look "still connected" after the screen turns off or the app is switched, so liveness is checked (implemented in `src/platform/online/link.ts`)
  - Room WebSocket: the browser sends a ping every 6s; reconnect immediately if no reply within 5s (the room server replies automatically, without waking up)
  - The room server treats a connection with no ping for 20s as gone and tells the others (`peer-left`), so a phone frozen in the background drops out quickly
  - On returning to the screen, regaining network, or waking from sleep, check immediately without waiting
  - When a member (re)joins the room, the hub and that member start over with "hello" (the exchange above)
- A departed member's number may be reused by someone who joins later. When a member with that number comes back to the room, they are not treated as "departed"

## 2.9 Rooms by passphrase

- A room is decided by the passphrase: everyone who enters the same passphrase is in the same room; a different passphrase is a different room. Nobody creates or chooses a room, and room codes are never shown on screen (the room code is always `0000`, `FAMILY_ROOM` in `src/shared/family.ts`)
- The browser sends the passphrase in the header `x-family-key` (`encodeURIComponent`, so Japanese works), and for the WebSocket in the address (`?key=`). The Worker picks the room's Durable Object by room code plus `groupOf(passphrase)`: the first 128 bits of SHA-256 of the normalized passphrase (NFKC, trimmed, lower case: full-width/half-width and case differences give the same room). The server never stores the passphrase itself
- There is no server-side passphrase and nothing to set in Cloudflare. Anyone who guesses a passphrase enters that room, so the passphrase must be at least 4 characters (`KEY_MIN`, counted after normalizing) and the top screen asks for one that is hard to guess
- The passphrase is entered once per phone on the top screen ("Getting started": "Name" (optional, prefilled with the remembered name) and "Passphrase" (prefilled with the remembered one) inputs, a hint "4 or more characters. Something hard for others to guess", and "Enter room", disabled until the passphrase is long enough). Entering stores the name like the one in game select, remembers the passphrase in the browser (localStorage `kazoku-game-box:key`) and goes straight to game select
- A phone that remembers a passphrase enters its room right away when the site is opened. To switch rooms, "Leave room" and enter another passphrase (the saved game and re-entry info of the old room are dropped, and the phone leaves the old room)
- "Send" (to the right of "In room" in game select) shares the site's address and the passphrase as text ("ファミリーゲームボックスで遊ぼう！" and 「合言葉は「…」」) as one text (message, passphrase and address together; the address is not passed separately, since some apps then drop the text) through the share menu, or LINE's send screen when there is none. The passphrase is never put in the address
- Screen tests only (`vite build --mode e2e`): the address `/?room=1234` enters that room instead, so each test uses its own room (`enterRoom` in `e2e/helpers.ts`). In the real build that address is ignored (old links with a room code lead to the passphrase's room)
