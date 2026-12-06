# ファミリーゲームボックス spec: shared screens and play counts

Spec index: [../spec.md](../spec.md). Section numbers match the index.

## 2.7 Shared screens

There are 3 screens: 「トップ」, 「ゲーム選択」, 「ゲーム中」. Moves go only to the adjacent screen, one at a time; never directly from in-game to top (to leave the room, first return to game select).

```
トップ  ⇄  ゲーム選択  ⇄  ゲーム中
   「部屋を作る」「部屋に入る」→   「始める」→
   ←「‹ 部屋を出る」             ←「‹ ゲーム選択に戻る」
```

Back/forward controls have the same form on every screen:

- Back: exactly one button with 「‹」 at the left of the bottom menu, returning to the previous screen (game list 「‹ 部屋を出る」, game screen 「‹ ゲーム一覧に戻る」, in game / result 「‹ ゲーム選択に戻る」). In game, the room code and own seat are shown at the right of the bottom menu
- Forward: the big button at the right of the bottom menu (game list 「次へ」, game screen 「始める」), on the same row as the back button. On the result, 「もう一度」
- The phone/browser "back" (Android back button, iPhone left-edge swipe) acts like the 「‹」 button. While in a room "back" never leaves the site. If a confirmation (「部屋を出る？」 etc.) is open, it closes that first. When entering a room failed or while connecting, it returns to the top (`src/platform/back.ts`)
- Confirmations use the form 「〇〇する？ はい／いいえ」 (部屋を出る？, ゲームをやめる？, 降参する？)

「部屋」 means the people gathered by a 4-digit room code (not used as a screen name). The only on-screen texts using 「部屋」 are 部屋を作る, 部屋に入る, 部屋を出る (and 部屋コード). You are still in the room during a game

- Top: 「遊んでいる部屋」 (list of rooms being played now, by room code and head count; choose one to enter) / 「部屋を作る」 (also when playing alone). The game list and popular games are not on the top; they're in game select
- Game select: the first screen after entering. Same for the creator and later joiners. Bottom menu has 「‹ 部屋を出る」 (confirms with 「部屋を出る？ はい／いいえ」, then goes to the top)
  - Game select is split into 「ゲームの一覧」 and 「ゲームの画面」 (per person; on entering, the game list first). Both show a top panel: first 「あなたの名前と色」 with your name input and a color row below it (no button needed to open it; colors used by others can't be chosen). Below that 「部屋 1234 にいる人（○人）」 (the room code is in the heading, not prominent) with everyone's name (including yourself) as chips with color marks (your own chip has a thicker border and 「あなた」). Invite buttons to the right of that heading (only on the game list)
  - Game list: invite buttons (「送る」 (share menu, or LINE's send screen when none) and 「コピー」 (copies the invite link), small to the right of the 「部屋 1234 にいる人」 heading in the top panel), category tabs (in a row, scrolling sideways when many), and that category's game buttons (2 columns, with head count including CPU). Only the game buttons area scrolls. As games increase, you find them by switching category tabs
    - The first tab is 「人気」, listing the 10 most-played games with rank and count (hidden if nobody has played yet; 2.8)
    - When someone selects a game of another category, switch to that category's tab (while viewing 「人気」, stay on it if that game is in it)
    - Pressing a game button selects it (shared with everyone in the room; stays on the list). The bottom area shows the selected game's (including one chosen by someone else) name, head count (one line) and description. The bottom menu's right has 「次へ」 (to that game's screen; the same big button as 「始める」)
  - Game screen: game name, head count (including CPU, with 「人が足りない分は CPU」), description, tap-to-open how-to-play, and below 「このゲームの設定」 (own seat (with 2 people or alone in a 2-seat game; 「あなたのチーム」「あなたの色」 etc.), CPU (games with selectable seat count), start options; hidden in games with none). 「始める」 is always at the right of the bottom menu; reasons it can't start (head count mismatch etc.) are shown above it. The back button is 「‹ ゲーム一覧に戻る」 (to the game list; no 「部屋を出る」 on this screen)
  - Someone who joined mid-game: shows 「ゲーム中です」 and waits until it ends (not part of the game)
- In game: the game module's screen (oriented with your side nearest), and in the bottom menu 「‹ ゲーム選択に戻る」, room code, own seat (「あなたは黒」 etc.) and turn. No 「部屋を出る」 on this screen
  - Next to the back button, a round 「？」 (how to play) button. It overlays the board with the same name, description and how-to-play (expanded) as in game select (own screen only; the game continues). Closed by 「閉じる」 or the phone's "back". Closed when a new game (incl. 「もう一度」) starts
  - 「ゲーム選択に戻る」 returns everyone to game select. Before the game is decided it confirms with 「ゲームをやめる？ はい／いいえ」
  - The turn display and resign button are on the game screen side (the platform passes `onResign`). The resign button is only in your own area. Hidden after the game is decided (including when the opponent resigned) and while disconnected and unable to act. Not placed in games without resigning (ころころレース)
  - Result: outcome (「あなたの勝ち」 etc.), its reason and detailed records (if any), 「画面を見る」 and 「もう一度」 (starts the next game together with the same game and settings; waits until everyone presses). Returning to game select is via 「‹ ゲーム選択に戻る」 in the bottom menu (not inside the result)
    - Stamps and 「もう一度」 are relayed by the hub (`stamp`/`again` messages; the hub determines the sender from the connection). Stamps accept only fixed numbers (`cleanStamp`). 「もう一度」 is sent with which game it follows (seed) (`againReady`)
    - So the last move is visible, the result appears about 0.7s after the game is decided. If the game screen is mid-animation (reported via `onBusyChange`; e.g. while showing others' or CPU moves in sequence), it waits until that ends
    - 「画面を見る」 turns it into a thin strip under the board instead of overlaying it (outcome, 「結果 ›」, 「もう一度」; with 2+ people, below that each participant's color dot and name, 「もう一度！」 or 「まだ」, and a row of small stamp buttons). Stamps can be sent while waiting for others after pressing 「もう一度」. Returning to game select is from the bottom menu. Tapping the strip's outcome restores the overlay
  - When the game ended because someone left or a connection didn't return: 「ゲーム終了」 with the reason, and 「ゲーム選択に戻る」
- Room code, reconnection passphrase and the game (start options, seed, head count, names, history, seats, seat colors) are saved in the browser (localStorage) so a reload continues play. Cleared on leaving the room (own name and color are kept). Used only when the address has the same room code (reload) or the same room is chosen on the top
- Loading: to show the top fast, the screens after entering a room (including all games) are a separate file loaded in idle time after the top is shown (`src/platform/lazy.ts`). If a new version was published and the old version's file is missing, the page reloads once. Hashed files (`/assets/*`) are cached long in the browser (`public/_headers`)

## 2.8 Play counts

To show popular games, count how many times games are played. Nothing identifying who played (like names) is sent.

- The id of one game is "roomcode-seed" (`playId`). The same id reported many times counts once
- Plays: the browser of whoever started the game with 「始める」 or 「もう一度」 (for 「もう一度」, the hub) reports via `POST /api/stats/play` (game, number of people, number of CPU)
- Finished plays: when the result appears, browsers in the room report via `POST /api/stats/finish`. The difference from plays is the number quit before a decision
- Game select's 「人気」 uses `GET /api/stats` (per game plays and finished plays, most played first), read every time you enter a room
- Failing to report doesn't hinder play, so failures show nothing on screen
- Preview (per PR) counts are separate from production
- No post-game rating (「たのしかった？」) (built once, then removed)
