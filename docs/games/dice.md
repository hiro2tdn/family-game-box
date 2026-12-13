# Dice/luck games spec

Spec for the 2–4 player "dice/luck" category (Yacht has its own spec; Yacht and Chinchirorin are in the "Classic" category, Liar's Dice and Ludo in "World Games"). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All are turn-based. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. Turn order is randomized at the start.
Die values are decided by the seed and the roll index (the same on every screen).

<a id="pig"></a>
## Keep Rolling (`pig`)

- On your turn press "Roll". The value adds to this turn's points. Rolling a 1 loses this turn's points and passes the turn
- "Stop" banks the turn's points and passes (you must roll at least once)
- Win immediately when your score plus this turn's points reach 50
- To offset the first player's advantage, later players start with points: the second 2, the third 4, the fourth 6
- Auto-player (tests only): stops at 15 (up to 22 when more than 20 behind the leader)

<a id="stock"></a>
## Stock Market (`stock`)

- Everyone picks at once. Stocks of the dog, cat and bird shops (all start at 5). Everyone has 20 money
- Each round choose "buy one share of a stock", "sell all shares" or "do nothing" (at current prices). Then prices move by dice (seeded): dog −1 to +2, cat −2 to +2, bird −4 to +5, plus 1 for each player who bought that shop. Never below 1
- Score is the increase in "money + share value". 8 rounds; most points wins
- Auto-player (tests only): buys cheap shares, sells at 9 or more (and in the last round)

<a id="chinchiro"></a>
## Chinchirorin (`chinchiro`)

- チンチロリン with points. Each round one player is the dealer (rotating by seat); the game ends after everyone has been dealer twice. Everyone starts with 20 points
- Roll 3 dice, up to 3 times until a hand appears. Hands from strong to weak: ピンゾロ (1-1-1) > ゾロ目 (triples, 6 highest) > シゴロ (4-5-6) > 目 (a pair; the odd die is the value, 6 highest) > 目なし (no hand after 3 rolls) > ヒフミ (1-2-3)
- The dealer rolls first. シゴロ or better: the dealer wins against everyone at once. ヒフミ or 目なし: the dealer loses to everyone at once. Otherwise each other player rolls in turn and is compared with the dealer
- The winner gets points by their hand: 目 1, シゴロ 2, ゾロ目 3, ピンゾロ 5 (×2 when the loser has ヒフミ); the loser pays the same. Equal strength: no change
- Screen: three dice in a bowl, "Roll" button. Chips show dealer/player and this round's hands; after a round the point changes are shown
- Auto-player (tests only): just rolls

<a id="usodice"></a>
## Liar's Dice (`usodice`)

- Everyone has 5 dice. Each round everyone's dice are rolled (seeded); only your own dice are shown on your screen
- In turn, bid "there are at least N of face F among all dice". 1s are wild: they count as any face (a bid on 1s counts only 1s). Among faces 2–6 each bid must be higher: more dice, or the same count with a higher face. Bids on 1s count double: switching to 1s needs at least half the previous count (rounded up), switching back from 1s needs at least twice the count plus one. The first bid of a round can't be on 1s
- Instead of bidding, call "Liar!" on the previous bid. All dice are shown and counted: if there are at least N, the caller loses a die; otherwise the bidder loses a die. The loser starts the next round
- A player with no dice is out. The last player with dice wins. Details list the order players went out
- The first round starts from the last seat (with 2 players, bidding first was an advantage)
- Screen: the last reveal (everyone's dice small, the bid face and 1s highlighted), the current bid, your dice, face buttons 1–6, count −/+, "Bid" and "Liar!"
- Auto-player (tests only): expects "own dice of that face (and 1s) + other dice ÷ 3" (÷ 6 for 1s). Calls "Liar!" when the bid is well above that; otherwise bids its most likely face at the lowest legal count (sometimes one more)

<a id="dicegrid"></a>
## Dice Territory (`dicegrid`)

- A 6×6 board. Rows and columns are numbered 1–6. On your turn 2 dice are rolled (seeded); you may take cell (row a, column b) or (row b, column a)
- Doubles: any cell in row a or column a
- An empty cell becomes yours. Another player's cell is stolen. Choosing your own cell locks it (it can never be taken again; locked cells can't be chosen)
- If no cell can be taken, press "Next" (pass)
- Making 4 of your own cells in a row (vertical, horizontal or diagonal) wins at once. If no one has after 15 rounds, most cells wins
- Auto-player (tests only): the cell that lengthens its own line most, breaking others' lines also counts; locks when nothing is better

<a id="ludo"></a>
## Ludo (`ludo`)

- Ludo on the classic 15×15 cross board (52-cell track, a 5-cell home column per color, goal in the center). 4 pieces each (the usual number). With 2 players the colors sit opposite
- Roll; a 6 brings a piece out to your start cell and gives another roll. Move a piece out by the roll; after one lap it enters your home column and reaches the goal only with the exact roll. If no piece can move the turn passes automatically
- Landing on an opponent's piece sends it back home, except on start cells and ★ cells (safe)
- First to bring both pieces to the goal wins; the rest are ranked by progress
- Auto-player (tests only): capture > reach the goal > bring a piece out > move the rear piece
