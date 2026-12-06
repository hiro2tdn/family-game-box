# Dice/luck games spec

Spec for the 2–4 player "dice/luck" category (Dog & Cat Sugoroku and Dice Combos have their own specs). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All are turn-based. Playable by 1–4 people in the room with 2–4 seats (missing seats and those chosen in game select are CPU). Turn order is randomized at the start.
Die values are decided by the seed and the roll index (the same on every screen).

<a id="pig"></a>
## Keep Rolling (`pig`)

- On your turn press "Roll". The value adds to this turn's points. Rolling a 1 loses this turn's points and passes the turn
- "Stop" banks the turn's points and passes (you must roll at least once)
- Win immediately when your score plus this turn's points reach 50
- To offset the first player's advantage, later players start with points: the second 2, the third 4, the fourth 6
- CPU: stops at 15 (up to 22 when more than 20 behind the leader)

<a id="shutbox"></a>
## Shut the Box (`shutbox`)

- Start your turn with lids 1–9 open. Roll 2 dice (1 die if the open lids total 6 or less)
- Shut one or more open lids summing to the roll, then roll again
- The turn ends when no combination can be shut. The sum of remaining lids is your score (0 if all shut)
- Everyone takes 2 turns; lowest total wins
- Screen: tap lids to select (only lids that belong to a valid combination light up), "Shut" to confirm
- CPU: shuts high lids using as few as possible

<a id="dicewar"></a>
## Dice War (`dicewar`)

- 5×6 board. Cells are dealt to players in turn, along with dice (1–4 per cell) (seeded). To offset the first player's advantage of attacking first, later players get extra starting dice (2 players: +8 for the second; 3: +2, +5; 4: +2, +3, +4)
- On your turn you may attack from your cell with 2+ dice into an adjacent (vertical/horizontal) opponent cell, any number of times. Both sides roll all their dice; if the attacker's total is higher, it wins: one die stays and the rest move in. If it loses, the attacking cell drops to 1 die
- Ending your turn with "End" adds dice to your cells equal to the size of your largest connected territory (random placement; max 8 per cell)
- Whoever takes all other cells wins. If not finished after 25 turns each, most cells wins
- CPU: attacks only where it has more dice than the defender, largest difference first; otherwise ends

<a id="horses"></a>
## Horse Race Bets (`horses`)

- Everyone picks at once: which of 4 horses (red, blue, yellow, green) will finish first
- The race advances by dice (seeded). Each step a horse moves half the roll (rounded up); every other step red +1, green −1. Ranked by order reaching 12 (ties: the one further ahead, then the lower number)
- Picking the winner scores that horse's points (red 2, blue 3, yellow 3, green 5); picking second scores 1. 5 races; most points wins
- CPU: more likely to pick stronger horses

<a id="stock"></a>
## Stock Market (`stock`)

- Everyone picks at once. Stocks of the dog, cat and bird shops (all start at 5). Everyone has 20 money
- Each round choose "buy one share of a stock", "sell all shares" or "do nothing" (at current prices). Then prices move by dice (seeded): dog −1 to +2, cat −2 to +2, bird −4 to +5, plus 1 for each player who bought that shop. Never below 1
- Score is the increase in "money + share value". 8 rounds; most points wins
- CPU: buys cheap shares, sells at 9 or more (and in the last round)

<a id="rollwrite"></a>
## Roll and Write (`rollwrite`)

- Everyone picks at once. Each round 2 dice are rolled (seeded; same for everyone) and you write the sum in an empty one of your 8 boxes
- 2 points for each adjacent pair where the right is larger than the left; +6 if all 8 increase left to right. Points gained are counted in that round. 8 rounds; most points wins
- CPU: the empty box nearest the position matching the value's size (2 → left, 12 → right)
