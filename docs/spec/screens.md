# Family Game Box spec: shared screens and play counts

Spec index: [../spec.md](../spec.md). Section numbers match the index.

## 2.7 Shared screens

There are 3 screens: "Top", "Game select", "In game". Moves go only to the adjacent screen, one at a time; never directly from in-game to top (to leave the room, first return to game select).

```
Top  ⇄  Game select  ⇄  In game
   "Create room", "Enter room" →   "Start" →
   ← "‹ Leave room"             ← "‹ Back to game select"
```

Back/forward controls have the same form on every screen:

- Back: exactly one button with "‹" at the left of the bottom menu, returning to the previous screen (game list "‹ Leave room", game screen "‹ Back to game list", in game / result "‹ Back to game select"). The bottom menu shows no room code (whose turn it is is shown by the game screen, not repeated here)
- Forward: the big button at the right of the bottom menu (game list "Next", game screen "Start"), on the same row as the back button. In game, "Restart"; on the result, "Play again"
- The phone/browser "back" (Android back button, iPhone left-edge swipe) acts like the "‹" button. While in a room "back" never leaves the site. If a confirmation ("Leave room?" etc.) is open, it closes that first. When entering a room failed or while connecting, it returns to the top (`src/platform/back.ts`)
- Confirmations use the form "Do X? Yes / No" (leave room?, quit the game?, resign?)

"Room" means the people gathered by a 4-digit room code (not used as a screen name). The only on-screen texts using "room" are create room, enter room, leave room (and room code). You are still in the room during a game

- Top: "Rooms in play" (list of rooms being played now, by room code and head count; choose one to enter) / "Create room" (also when playing alone). The game list and popular games are not on the top; they're in game select
- Game select: the first screen after entering. Same for the creator and later joiners. Bottom menu has "‹ Leave room" (confirms with "Leave room? Yes / No", then goes to the top)
  - Game select is split into "Game list" and "Game page" (per person; on entering, the game list first). Both show a top panel: first "Name and color" with your name input and a color row below it (no button needed to open it; colors used by others can't be chosen). Below that "In room 1234 (N)" (the room code is in the heading, not prominent) with everyone's name (including yourself) as chips with color marks (your own chip has a thicker border and "Me" (自分)). Invite buttons to the right of that heading (only on the game list)
  - Game list: invite buttons ("Send" (share menu, or LINE's send screen when none) and "Copy" (copies the invite link and briefly shows "Copied" in a small bubble under the button, without changing the button size or layout), small to the right of the "In room 1234" heading in the top panel), category tabs (in a row, scrolling sideways when many), and that category's game buttons (2 columns, with head count including CPU). Only the game buttons area scrolls. As games increase, you find them by switching category tabs
    - The first tab is "Popular", listing the 10 most-played games with rank and count (hidden if nobody has played yet; 2.8)
    - When someone selects a game of another category, switch to that category's tab (while viewing "Popular", stay on it if that game is in it)
    - Pressing a game button selects it (shared with everyone in the room; stays on the list). The bottom area shows the selected game's (including one chosen by someone else) name, head count (one line) and description. The bottom menu's right has "Next" (to that game's screen; the same big button as "Start")
  - Game screen: game name, head count (including CPU, with "CPU fills missing"), description, tap-to-open how-to-play, and below "Settings for this game" (own seat (with 2 people or alone in a 2-seat game; "<your name>'s team", "<your name>'s color" etc.), CPU (games with selectable seat count), start options; hidden in games with none). "Start" is always at the right of the bottom menu; reasons it can't start (head count mismatch etc.) are shown above it. The back button is "‹ Back to game list" (to the game list; no "Leave room" on this screen)
  - Someone who joined mid-game: shows "Game in progress" and waits until it ends (not part of the game)
- In game: the game module's screen (oriented with your side nearest), and in the bottom menu "‹ Back to game select" at the left, and "?" in the middle (kept away from "Restart" so it is not pressed by mistake), and "Restart" at the right (no room code and no turn display there: the game screen already shows it; your own name or seat is not shown). No "Leave room" on this screen. Game screens show the other players' info above the board (their side; one chip per player in a row) and yours below it (your area with turn guide, score and resign). Players are shown by name (CPU seats too, without "(CPU)"); elsewhere on the game screen (messages etc.) your seat is called "あなた" (the platform passes it so in `playerLabels`, and the real names via `SeatNamesContext`)
  - "Restart" (a quiet button at the right of the bottom menu, kept at the menu's height so the board's size doesn't change) restarts the same game with the same settings from the beginning, for everyone, mid-game. It confirms in the bottom menu with "Restart from the beginning? Yes / No". Seats and CPUs are decided as with "Play again" (people in the room at that moment). The others see a notice "<name> restarted the game" (in navy like the reconnecting notice; red notices are only for errors such as an operation that isn't allowed). Shown only to players of the game while it is in progress (on the result, "Play again" takes its place). The hub accepts this start even mid-game (the `start` message carries the seed of the game being restarted, `restartOf`)
  - Just left of the forward button ("Restart" / "Play again"), a round "?" (how to play) button. It overlays the board with the same name, description and how-to-play (expanded) as in game select (own screen only; the game continues). Closed by "Close" or the phone's "back". Closed when a new game (incl. "Play again") starts
  - "Back to game select" returns everyone to game select. Before the game is decided it confirms with "Quit the game? Yes / No"
  - The turn display and resign button are on the game screen side (the platform passes `onResign`). The resign button is only in your own area. Hidden after the game is decided (including when the opponent resigned) and while disconnected and unable to act. Not placed in games without resigning (`tilt`)
  - Result: the board's size never changes with the situation (during play, on the result, open or closed). The result appears from the position of your area under the board (`PlayerInfo`) and overlaps upward onto the board; the other players' chips above the board stay (with final scores) and your area keeps its height. Open (at first): the outcome ("<your name> wins" etc.; the screen never says "you" (あなた) and always uses names), its reason and detailed records (if any), the rating buttons (高評価 / 低評価, one for the whole room; 2.8), and, when there are 2+ players (people or CPUs), who wants to play again (one row each; a received stamp shows its picture and words; CPUs are listed as already wanting to play again and never send stamps, so a game against CPUs shows the same result) and the stamp buttons (small buttons with picture and words side by side, 3 per row), no buttons besides these. If it is long it scrolls inside. The "﹀" button closes it into one row of the bar's height (outcome only, "︿" to open again), so the whole board can be seen. While the result is shown, "Play again" (starts the next game together with the same game and settings; waits until everyone presses) is the forward button at the right of the bottom menu, side by side with "‹ Back to game select" at the left, so continuing or stopping is a choice between two buttons. It keeps the bottom menu's height (the board's size doesn't change); the "?" button stays just left of it. Game screens get the result through `ResultSlotContext` (`src/platform/ui/resultSlot.ts`); a screen without `PlayerInfo` gets it at the bottom edge of the board area from the platform
    - Stamps and "Play again" are relayed by the hub (`stamp`/`again` messages; the hub determines the sender from the connection). Stamps accept only fixed numbers (`cleanStamp`). "Play again" is sent with which game it follows (seed) (`againReady`)
    - So the last move is visible, the result appears about 0.7s after the game is decided. If the game screen is mid-animation (reported via `onBusyChange`; e.g. while showing others' or CPU moves in sequence), it waits until that ends
    - On the result, a stamp appears (picture and words) in the sender's row of the "Play again" list (it pops in), not as a bubble over the board. Stamps can be sent while waiting for others after pressing "Play again"
  - When the game ended because someone left or a connection didn't return: "Game over" with the reason, and "Back to game select"
- Room code, reconnection passphrase and the game (start options, seed, head count, names, history, seats, seat colors) are saved in the browser (localStorage) so a reload continues play. Cleared on leaving the room (own name and color are kept). Used only when the address has the same room code (reload) or the same room is chosen on the top
- Loading: to show the top fast, the screens after entering a room (including all games) are a separate file loaded in idle time after the top is shown (`src/platform/lazy.ts`). If a new version was published and the old version's file is missing, the page reloads once. Hashed files (`/assets/*`) are cached long in the browser (`public/_headers`)

## 2.8 Play counts

To show popular games, count how many times games are played. Nothing identifying who played (like names) is sent.

- The id of one game is "roomcode-seed" (`playId`). The same id reported many times counts once
- Plays: the browser of whoever started the game with "Start" or "Play again" (for "Play again", the hub) reports via `POST /api/stats/play` (game, number of people, number of CPU)
- Games played alone (only 1 person, with or without CPUs) are not counted: they are not reported, and the totals leave out any such plays stored earlier
- Finished plays: when the result appears, browsers in the room report via `POST /api/stats/finish`. The difference from plays is the number quit before a decision
- Game select's "Popular" uses `GET /api/stats` (per game plays and finished plays, most played first), read every time you enter a room
- Failing to report doesn't hinder play, so failures show nothing on screen
- Preview (per PR) counts are separate from production
- Ratings: on the result (under the outcome), "このゲームは？" with "高評価" (thumbs up) and "低評価" (thumbs down) buttons, like a video site. One rating per game played for the whole room (not one per person): anyone can press, everyone sees the same choice (relayed by the hub as a `rate` message with the game's seed), the last press wins, and pressing the chosen button again clears it. Also shown in games played alone. It is a guide for which games to replace
  - The hub's browser reports it via `POST /api/stats/rate` (id, game, rating 1 / -1 / 0 = clear); the server keeps one rating per id, replacing it on each report
  - `GET /api/stats` also returns per game the counts `good` and `bad` (games played alone included). Game select's bottom area (selected game's name and head count) shows them with thumb pictures, when the game has any rating
