# Dice/luck games spec

Spec for the 2–4 player "dice/luck" category (Yacht has its own spec; Yacht and Liar's Dice are in the "Classic" category). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All are turn-based. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. Turn order is randomized at the start.
Die values are decided by the seed and the roll index (the same on every screen).

<a id="pig"></a>
## Keep Rolling (`pig`)

- On your turn press "Roll". The value adds to this turn's points. Rolling a 1 loses this turn's points and passes the turn
- "Stop" banks the turn's points and passes (you must roll at least once)
- Win immediately when your score plus this turn's points reach 50
- To offset the first player's advantage, later players start with points: the second 2, the third 4, the fourth 6
- Auto-player (tests only): stops at 15 (up to 22 when more than 20 behind the leader)

<a id="dicewar"></a>
## Dice War (`dicewar`)

- 5×6 board. Cells are dealt to players in turn, along with dice (1–4 per cell) (seeded). To offset the first player's advantage of attacking first, later players get extra starting dice (2 players: +8 for the second; 3: +2, +5; 4: +2, +3, +4)
- On your turn you may attack from your cell with 2+ dice into an adjacent (vertical/horizontal) opponent cell, any number of times. Both sides roll all their dice; if the attacker's total is higher, it wins: one die stays and the rest move in. If it loses, the attacking cell drops to 1 die
- Ending your turn with "End" adds dice to your cells equal to the size of your largest connected territory (random placement; max 8 per cell)
- Whoever takes all other cells wins. If not finished after 25 turns each, most cells wins
- Auto-player (tests only): attacks only where it has more dice than the defender, largest difference first; otherwise ends

<a id="stock"></a>
## Stock Market (`stock`)

- Everyone picks at once. Stocks of the dog, cat and bird shops (all start at 5). Everyone has 20 money
- Each round choose "buy one share of a stock", "sell all shares" or "do nothing" (at current prices). Then prices move by dice (seeded): dog −1 to +2, cat −2 to +2, bird −4 to +5, plus 1 for each player who bought that shop. Never below 1
- Score is the increase in "money + share value". 8 rounds; most points wins
- Auto-player (tests only): buys cheap shares, sells at 9 or more (and in the last round)

<a id="kuzushi"></a>
## Dice Crush (`kuzushi`)

- Each player has their own board of 3 columns, up to 3 dice per column
- On your turn a die is rolled (seeded); place it in one of your columns with space
- Any dice of the same value in the same column of the next player (the one after you) are crushed and removed
- A column scores the sum of its dice, but k dice of the same value score value × k × k (2 the same: ×4, 3 the same: ×9)
- The game ends as soon as someone's board is full (or after 20 turns each). Most points wins
- Screen: the other players' boards small on top (the next player's marked "can crush"), the rolled die in the middle, your board large at the bottom (tap a column)
- Auto-player (tests only): the column with the best "own gain + 0.8 × points crushed from the next player"

<a id="usodice"></a>
## Liar's Dice (`usodice`)

- Everyone has 4 dice. Each round everyone's dice are rolled (seeded); only your own dice are shown on your screen
- In turn, bid "there are at least N of face F among all dice". Each bid must be higher: more dice, or the same count with a higher face
- Instead of bidding, call "Liar!" on the previous bid. All dice are shown and counted: if there are at least N, the caller loses a die; otherwise the bidder loses a die. The loser starts the next round
- A player with no dice is out. The last player with dice wins. Details list the order players went out
- The first round starts from the last seat (with 2 players, bidding first was an advantage)
- Screen: the last reveal (everyone's dice small, the bid face highlighted), the current bid, your dice, face buttons 1–6, count −/+, "Bid" and "Liar!"
- Auto-player (tests only): expects "own dice of that face + other dice ÷ 6". Calls "Liar!" when the bid is well above that; otherwise bids its most likely face at the lowest legal count (sometimes one more)

<a id="dicegrid"></a>
## Dice Territory (`dicegrid`)

- A 6×6 board. Rows and columns are numbered 1–6. On your turn 2 dice are rolled (seeded); you may take cell (row a, column b) or (row b, column a)
- Doubles: any cell in row a or column a
- An empty cell becomes yours. Another player's cell is stolen. Choosing your own cell locks it (it can never be taken again; locked cells can't be chosen)
- If no cell can be taken, press "Next" (pass)
- Making 4 of your own cells in a row (vertical, horizontal or diagonal) wins at once. If no one has after 15 rounds, most cells wins
- Auto-player (tests only): the cell that lengthens its own line most, breaking others' lines also counts; locks when nothing is better
