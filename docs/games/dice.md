# Dice/luck games spec

Spec for 2–4 player dice and luck games (Yacht has its own spec; each game's category in game select is in [README.md](README.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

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

<a id="bou"></a>
## Sand Stick (`bou`)

- Turn-based, 2–4 players. A hill of 30 sand with a stick in it. On your turn take 1, 2 or 3 scoops; each scoop is a point for this hill
- Each hill has a hidden fall point (seeded, 4–14). When the sand left drops below it, the stick falls: whoever made it fall loses the scoops they took on this hill; the others keep theirs and the next hill starts
- The stick leans more as the sand nears the fall point (4 steps, shown as a picture and words; the fall point itself is hidden by `view`)
- As many hills as players; the first to take turns changes every hill. Most points wins
- Auto-player (tests only): takes 3 when the stick is straight, 2 when it leans a little, otherwise 1
