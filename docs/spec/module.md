# ファミリーゲームボックス spec: game module contract and shared tools

Spec index: [../spec.md](../spec.md). Section numbers match the index.

## 2.1 Game module contract

Each game is an independent module; the platform knows nothing about a game's contents.
Adding a new game must take nothing more than "add one module and register it in the list".

What a module provides to the platform (type: `GameModule` in `src/platform/types.ts`):
- Game definition: id, name, description (don't write the head count in it: the head count shown in game select is built by the platform from the seat count (people including CPU; for seatless games, the supported head count) via `playersRange`/`playersNote`, e.g. 「2〜4人（人が足りない分は CPU）」「2人用（人が足りない分は CPU）」, and 「1〜4人」 for the seatless ころころレース — so it never disagrees with the description), how to play (optional; bullet list shown in game select), supported head count (min/max; only games whose range includes the people in the room can be played. Rooms and games are up to 4. Most games can be played from 1 person: いぬねこ将棋, リバーシ and 「2人で対戦」 games are 1–2, party games like 箱取り 1–4, ころころレース 1–4. にせものアーティスト, humans only, is 3–4), seat count (optional; fixed (2 for いぬねこ将棋, リバーシ, 「2人で対戦」 games) or a range (2–4 for party games like 箱取り; 3–4 for games that are dull with 2)), CPU move (optional; used together with seats), per-seat names (optional), heading of the seat picker in game select (optional; default 「あなたのチーム」, リバーシ uses 「あなたの色」)
- Default start options and their selection UI (optional; games without one start right away with no selection screen)
- Initial state creation: receives start options, seed and number of players
- Applying an action: current state + action + acting seat → new state. The module rejects illegal actions and returns the reason
- Turn: the seat to move next (-1 in games where everyone moves at once; the module decides whether it accepts actions from any seat)
- Quiet actions (optional): actions sent many times (like ball position updates in ころころレース) don't play a sound when added to the history (`quietAction`)
- Board animation (optional): the game screen can tell the platform whether it is mid-animation via `onBusyChange`. The platform shows the result after the animation ends
- End detection: win/lose/draw and the reason. When there isn't a single winner (3+ player games, games with CPU), also return the winning seats (`winners`); if present the end screen shows 「あなたの勝ち」 or 「あなたの負け」. Detailed records (`details`; one per line; optional) can be returned and are shown small under the reason (e.g. everyone's times in ころころレース)
- In-game React component: displays the state and passes operations to the platform as actions. The turn display and resign button also go on this screen; resigning is reported via the `onResign` given by the platform

Two ways CPU fills missing people:
- Games with a fixed seat count (いぬねこ将棋, リバーシ): if fewer people are in the room than seats, the platform makes the empty seats CPU. Games with a selectable seat count (2–4 player games like 箱取り): the 「CPU」 field in game select (none, 1, 2…) picks how many CPU join, and people + CPU = seat count (if people alone are below the minimum seats, the shortfall is always CPU; the field is hidden when only one choice exists). In both cases, on a CPU's turn the hub's (2.2) device calls the module's CPU move and adds it to the history and sends it like a human move. The CPU moves 0.7s after its turn starts (including thinking time; if thinking takes longer than 0.7s, right after it finishes). CPU moves are determined by a seed (made from the game seed and move count). On screen, CPU seat names get 「（CPU）」
- Games without a fixed seat count (ころころレース) handle CPU inside the game if at all (ころころレース has no CPU; alone it's a time attack)

Recording a resignation (adding it to history and deciding the result) is handled by the platform, independent of the game. With 2 players the opponent wins; with 3+, everyone except the resigner wins.

Steps to add:
1. Create a module in `src/games/<id>/` satisfying `GameModule` (defined in `src/platform/types.ts`)
2. Add one line to `GAMES` in `src/platform/registry.ts`
   - Shared screen parts: resign button (`src/platform/ui/ResignButton.tsx`), choice button row (`src/platform/ui/ChoiceGroup.tsx`; for start options), player area usable with 3+ players (`src/platform/ui/PlayerPanel.tsx`; other players' chips on top, own area at the bottom (turn guide, score, resign button)), seat colors (`--seat0`–`--seat5` and `seat-c0`–`seat-c5` in `styles.css`; during a game the platform replaces them with the color each seat's person chose (2.4), so games just use seat-number colors), die picture (`src/platform/ui/Die.tsx`), family character pictures (`src/characters/`)
   - Shared logic for rules: seeded random (`seededRandom`, `mixSeed` in `src/platform/random.ts`), shuffle (`shuffled`, e.g. for cards), die roll (`dieRoll`; determined by the seed and roll index, so every device gets the same roll), result and ranking for most (or fewest) points wins (`rankResult` in `src/platform/ranking.ts`)
   - Game styles go in `src/games/<id>/style.css`, imported from `Board.tsx` (shared styles in `src/styles.css`)
3. Write the game's spec and add it to the game list (2–4 player games add a section to the category spec `docs/games/<category>.md`; others `docs/games/<id>.md`)

## 2.1.1 Shared tools that make games easy to build

Since there are many games, 2–4 player games (party games) are built with the following form and tools.

- Separate rules and screen: write the rules (`GameRules`: the module without the screen; no React or CSS) as `rules` in `src/games/<id>/rules.ts`, and combine with the screen in `index.ts` (`defineGame({ ...rules, Board })`)
- Every `rules.ts` is found by the automated test (`tests/games.test.ts`) and played to the end by 2–4 CPUs (with several seeds). It checks CPU moves are always legal, games end within a bounded number of moves, the same seed gives the same result, and bad actions are rejected. New games are tested without adding anything there
- Game category (`category`): 2人で対戦・盤・陣取り・カード・サイコロ・運・かけひき・言葉・お絵かき・速さ・アクション・頭・記憶 (`CATEGORIES` in `src/platform/types.ts`). Game select groups games by category (2.7)
- Shared conventions (`src/platform/kit/party.ts`): seat names `SEAT_NAMES` (オレンジ・青・ピンク・緑・紫・水色 — the seat color names), players/CPU/naming settings `partyRules()` (playable by 1–4 people in the room, 2–4 seats; missing seats and those chosen in game select are CPU; entered names are used as seat names), last line of how-to-play `PARTY_HOWTO`, seat count and names `partyBase`, next seat `nextSeat`. Games dull with 2 (mind games, cards for many players etc.) use `partyRules(3)`/`partyBase(…, 3)` (pick-at-once games use `minSeats: 3`) for 3–4 seats (with 2 people, one CPU joins)
- 2-player games (`src/platform/kit/duo.ts`): players/CPU/naming settings `duoRules()` (1–2 people in the room, 2 seats, category 「2人で対戦」; names are used as seat names so which seat you get is random), last line of how-to-play `DUO_HOWTO`, CPU search `searchBest` (minimax; just write the search depth and a state evaluation)
- CPU tools (`src/platform/kit/cpu.ts`): pick one at random `pick`, highest-scoring move (random among ties) `pickBest`, `randInt`
- Grid tools (`src/platform/kit/grid.ts`) and card tools (`src/platform/kit/cards.ts`; deck of 4 suits × numbers, deal, sort). Roll several dice `diceRoll` (`random.ts`)
- Grid board `GridBoard` (`src/platform/ui/GridBoard.tsx`), screen frame `GameFrame` (`src/platform/ui/GameFrame.tsx`): other players' chips on top, game content in the middle, own area at the bottom (turn guide, score, resign button). Whose turn it is must be obvious at a glance: the current player's chip is filled with their seat color with a small 「今の番」 tag (「考え中」 in pick-at-once games) and other chips are dimmed. On your own turn your area is filled with your seat color with a slowly glowing border, and 「あなたの番」 pops up large. On someone else's turn your area shows 「〇〇の番です」 with a dot in their color. Chips and your area can also show small per-seat notes (`notes`, e.g. 「手札 5枚」). Common content looks (grid board, buttons, panels, tables, cards) can be built with shared classes (`src/platform/ui/kit.css`). A single card picture is `PlayingCard`
- Three play styles. A game picks one and writes only its content:
  - Take turns (ordinary games): `getTurn` returns the seat to move. Build the board with `GameFrame`; `turnFrame(props, currentTurn)` gives "is it my turn" and what the frame needs (names, resign etc.)
  - Everyone picks at once (`roundsRules` in `src/platform/kit/rounds.ts` and screen `roundsGame` in `src/platform/ui/RoundsBoard.tsx`): each round everyone picks one, and once all have picked, points are decided. Others' picks are hidden until everyone has picked (the screen shows only 「選んだ」). The game writes the choices (`choices`), scoring (`resolve`), CPU picking (`cpuPick`) and how choices are shown
  - Everyone takes a challenge at once (`challengeRules` in `src/platform/kit/challenge.ts` and screen `challengeGame` in `src/platform/ui/ChallengeBoard.tsx`): each round everyone tackles the same task (decided by the seed) on their own screen and sends a score (or time). The screen repeats 「スタート」 → 3・2・1 → task → waiting for everyone (with a table of past round scores). The current round's scores are hidden until everyone finishes. The game writes the task screen (`Play`; returns a score exactly once when done) and how the CPU's score is decided. Remaining-time bar `TimeBar`, time limit `useTimeLimit` and elapsed time `useClock` are available. "Answer as many questions as you can in time" games can build `Play` with `quizPlay` in `src/platform/ui/QuizPlay.tsx` (write only question generation and display)
- Games where several act at once return `getActors` (seats that can act now). The platform has CPU seats among them move, and uses it for 「あなたの番」 in the bottom menu
- Small pictures may be drawn as SVG inside the game screen (no emoji). Shared pictures usable by many games (いぬ, ねこ, りんご etc., with hiragana names) are `PICTURES`/`PictureArt` in `src/platform/ui/Pictures.tsx`. The hiragana word list for word games is `WORDS` in `src/platform/kit/words.ts`
