# Speed/action games spec

Spec for the 2–4 player "speed/action" category. Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games (challenge style etc.): [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All games here use the "everyone takes a challenge at once" style (`challengeRules`): everyone tackles the same task (seeded) on their own screen,
ranked by the total over a fixed number of rounds. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests.

<a id="renda"></a>
## Balloon Pump (`renda`)

- Press "Pump" repeatedly to inflate a balloon, and press "Stop" before it pops. Its size is the score; a popped balloon scores 0
- 5 balloons per round, 20 seconds. Each balloon pops the instant it reaches its limit size. The limit depends on its color: red 10–24, yellow 16–34, blue 24–48 (color and exact limit are seeded, the same for everyone)
- After a pop or stop the next balloon appears after a short pause. When time runs out, the balloon being inflated scores its current size
- Highest total over 2 rounds wins. Taps count the instant a finger touches (any number of fingers)
- Screen: 5 result slots and the round total on top, the balloon in the middle (grows inside a fixed frame), "Stop" and the big "Pump" button at the bottom
- Auto-player (tests only): 45–95 per round

<a id="stopwatch"></a>
## Exactly 10 Seconds (`stopwatch`)

- After starting, the clock runs and after 3 seconds the digits become "??.??". Press "Stop" when you think exactly 10 seconds have passed
- The difference from 10 seconds (2 decimals) is the score; lowest total over 3 rounds wins. Not pressing by 20 seconds stops there
- Auto-player (tests only): off by about 0–0.7 seconds

<a id="mole"></a>
## Whack-a-Mole (`mole`)

- Moles and cats pop out of 3×3 holes. Whacking a mole +1, a cat −1. 20 seconds. Highest total over 2 rounds wins
- Positions, order and timing are seeded, the same for everyone (one every 0.4–0.7s; visible about 1s; about 20% cats)
- Each mole can be whacked only once
- Auto-player (tests only): 14–24 points per round

<a id="rensa"></a>
## Chain Drop (`rensa`)

- A falling-block matching game (original drops; 6 columns × 12 rows). Pairs of drops (4 colors, each with its own white mark) fall from the 3rd column. "◀" / "▶" move, "Rotate" turns clockwise (kicks off walls; in a 1-wide gap it swaps top and bottom), "▼" drops at once. Arrow keys work on a computer. A faint mark shows where the pair will land
- Pieces fall one row every 0.8s, gradually faster (down to 0.35s). After landing, floating drops fall
- 4 or more of the same color connected vertically/horizontally pop: popped count × 10 × chain multiplier. When drops fall after a pop and form another group, it's a chain: 1 chain ×1, 2 chains ×4, 3 ×8, 4 ×16 (×2^n). "N chains!" is shown for 2+
- 120 seconds. If the spawn cell is filled when the next pair should appear, the round ends there. When time runs out mid-chain, the rest of the chain is counted. Pair order is seeded, the same for everyone (the first 2 pairs use only 3 colors)
- Screen: time bar, the board with score, next pair, the pair after, and best chain on the right (all inside the board picture), 4 buttons below. Highest total over 2 rounds wins
- Auto-player (tests only): 300–1600 points per round

<a id="darts"></a>
## Darts (`darts`)

- Tap to stop a horizontally moving line, then a vertically moving line; the dart hits there. 10, 7, 5, 3, 1 points from the center out
- The total of 3 throws is the score. Highest total over 2 rounds wins
- Auto-player (tests only): 10–24 points per round

<a id="daruma"></a>
## Red Light, Green Light (`daruma`)

- You move forward only while holding "Hold to move" (goal at 100). Moving while the "it" player is looking sends you back to the start
- When "it" turns around is seeded, the same for everyone. "…fell down!" appears just before it turns
- Distance after 20 seconds is the score. Reaching the goal scores 100 + time left × 5. Highest total over 2 rounds wins
- Auto-player (tests only): 55–125 points per round

<a id="fruit"></a>
## Fruit Catch (`fruit`)

- Catch falling fruit with the basket at the bottom. Slide a finger across the screen to move the basket left and right
- Fruit +1, chestnut burr −2. 25 seconds. Positions and order are seeded, the same for everyone (gradually faster)
- Auto-player (tests only): 14–28 points per round

<a id="runner"></a>
## Jump and Dodge (`runner`)

- Obstacles (low and high) come at a running dog. Tap the screen or "Jump" to jump over them. Hitting one ends the run
- Time survived (seconds, max 30) is the score. Obstacle timing is seeded, the same for everyone. Gradually faster
- Auto-player (tests only): 6–28 seconds per round

<a id="breakout"></a>
## Breakout (`breakout`)

- Slide a finger to move the paddle and bounce the ball to break 7×5 blocks. Hitting with the paddle's edge sends the ball at an angle
- Losing the ball brings a new one after 2.5 seconds. Blocks broken in 40 seconds are the score. Breaking all adds the remaining seconds as a bonus and ends the round
- Auto-player (tests only): 9–24 per round

<a id="karuta"></a>
## Picture Karuta (`karuta`)

- Tap the picture matching the name shown at the top ("dog" etc.) among the pictures. 4 at first, 6 later
- Correct +1, wrong −1 (either way, next question). 30 seconds. Questions are seeded, the same for everyone
- Pictures are the shared small pictures (`src/platform/ui/Pictures.tsx`)
- Auto-player (tests only): 10–20 per round

<a id="tower"></a>
## Stacking Tower (`tower`)

- Tap (or "Drop") to drop a block swinging left and right onto the block below. The overhanging part is trimmed, so blocks get smaller
- Missing ends the round. Levels stacked are the score (max 30). Faster with each level. Highest total over 2 rounds wins
- Auto-player (tests only): 6–16 levels per round

<a id="rhythm"></a>
## Rhythm Tap (`rhythm`)

- Tap when a falling note (40 total) reaches the line at the bottom. Within 0.09s: 2 points; within 0.2s: 1; missed: 0
- Notes fall on beats (0.5s). The pattern is seeded, the same for everyone (denser in the second half). Highest total over 2 rounds wins
- Auto-player (tests only): 35–70 points per round

<a id="kingyo"></a>
## Goldfish Scooping (`kingyo`)

- Goldfish (7 red, 2 black) swim in a round pond; movement is seeded, the same for everyone. Tapping near a goldfish scoops it (red 1 point, black 3)
- Scooped goldfish reappear after 2 seconds. The paper scoop tears after 12 uses (misses count too), ending the round. 30 seconds
- Auto-player (tests only): 6–16 points per round

<a id="bowling"></a>
## Bowling (`bowling`)

- Tap to stop a swinging arrow to set the direction, then stop a moving gauge to set the power, and the ball is thrown
- Pins on the ball's path fall, and fallen pins knock over the pin diagonally behind on the outer side (from the ball's view). Each further step of the chain needs more power (0.3, 0.55, 0.8)
- 2 throws per frame, 3 frames; pins knocked down are the score. All pins on the first throw +5, all within two throws +2. Highest total over 2 rounds wins
- Auto-player (tests only): 14–32 pins per round
