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
- After each round everyone's stopped time is shown side by side, on a scale from early to late around 10 seconds
- Auto-player (tests only): off by about 0–0.7 seconds

<a id="mole"></a>
## Whack-a-Mole (`mole`)

- Moles and cats pop out of 3×3 holes. Whacking a mole +1, a cat −1. 20 seconds. Highest total over 2 rounds wins
- Positions, order and timing are seeded, the same for everyone (one every 0.4–0.7s; visible about 1s; about 20% cats)
- Each mole can be whacked only once
- Auto-player (tests only): 14–24 points per round

<a id="rensa"></a>
## Chain Drop (`rensa`)

- A falling-drop matching game (original drops: rounded squares; 7 columns × 10 rows). Single drops (4 colors, each with its own white mark) fall one at a time from the middle column. "◀" / "▶" move, "▼" drops at once (no rotating). Arrow keys work on a computer. A faint mark shows where the drop will land
- Drops fall one row every 0.6s, gradually faster (down to 0.25s). After landing, floating drops fall
- 3 or more of the same color connected vertically/horizontally pop: popped count × 10 × chain number. When drops fall after a pop and form another group, it's a chain: 1 chain ×1, 2 chains ×2, 3 ×3 (×n). "N chains!" is shown for 2+
- 120 seconds. If the spawn cell (top of the middle column) is filled when the next drop should appear, the round ends there. When time runs out mid-chain, the rest of the chain is counted. Color order is seeded, the same for everyone (the first 4 drops use only 3 colors)
- Screen: time bar, the board with score, the next 3 drops and best chain on the right (all inside the board picture), 3 buttons below. Highest total over 2 rounds wins
- Auto-player (tests only): 300–1600 points per round

<a id="daruma"></a>
## Red Light, Green Light (`daruma`)

- Tilt the phone forward (lower its far edge) to move forward (goal at 100): from 5° you start walking, at 20° you go fastest (14 per second). The tilt is measured from how the phone was held when the round started (any holding angle is fine)
- While the "it" player is looking, freeze: 0.3 s after it turns, still leaning forward (walking) sends you back to the start, and after that moving more than 4° from that pose (front-back or sideways; lightly smoothed) does too. A meter shows the walking speed, and while "it" looks, how far you moved (full = out)
- When "it" turns around is seeded, the same for everyone. "…fell down!" appears just before it turns
- Tilt input: `useTilt` (`src/platform/sensor.ts`), iPhone permission on "Ready"/"Start" (`prepare: askSensor`). Without a sensor, dragging a finger up on the picture counts as leaning forward (releasing = upright)
- Distance after 20 seconds is the score. Reaching the goal scores 100 + time left × 5. Highest total over 2 rounds wins
- Ghosts: the other players are shown faintly in their colors left and right of yours, at their progress (being caught and sent back to the start is visible)
- Auto-player (tests only): 55–125 points per round

<a id="runner"></a>
## Jump and Dodge (`runner`)

- Obstacles (low and high) come at a running dog (the Mugio picture). Tap the screen or "Jump" to jump over them. Hitting one ends the run
- Time survived (seconds, max 30) is the score. Obstacle timing is seeded, the same for everyone. Gradually faster
- Ghosts: the other players' dogs (Mugio with a body in their color) run faintly at the same place (using each one's jump times). A dog that crashed stays where it crashed and scrolls away behind
- Auto-player (tests only): 6–28 seconds per round

<a id="breakout"></a>
## Breakout (`breakout`)

- Slide a finger to move the paddle and bounce the ball to break 7×5 blocks. Hitting with the paddle's edge sends the ball at an angle
- Losing the ball brings a new one after 2.5 seconds. Blocks broken in 40 seconds are the score. Breaking all adds the remaining seconds as a bonus and ends the round
- Auto-player (tests only): 9–24 per round

<a id="karuta"></a>
## Picture Karuta (`karuta`)

- Everyone fights over the same field of cards (not a challenge: one shared game state; `rules.ts` with `defineRules`, screen `Board.tsx`). 12 picture cards are laid out (3 columns × 4 rows, seeded). 10 of them are read in a seeded order; 2 are never read
- Each read shows a name at the top ("dog" etc.). Tap that picture's card. The fastest correct tap takes the card. A wrong card is "お手つき": no card this read. Most cards after 10 reads wins
- Fairness: each phone measures its own time from showing the name to the tap (ms) and sends it with the tap (`{ type: "tap", card, ms }`). The read is decided when everyone has sent a tap or a pass, by the smallest time among correct taps (a tie is broken by the seed). Network delay only delays the decision, not the winner
- A phone sends a pass when 8 seconds pass, or as soon as someone else's correct tap has a smaller time than its own elapsed time (it can no longer win), so a read ends right after it is taken
- Nobody correct: the card leaves the field ("流れ"). Taken cards disappear (the space stays). After each read everyone sees for 1.6 s who took it, the time and who made お手つき; the taken card shows in the taker's color. The game starts with the shared 3, 2, 1
- Pictures are the shared small pictures (`src/platform/ui/Pictures.tsx`)
- Auto-player (tests only): mostly correct taps of 0.6–3 seconds, sometimes a wrong card or a pass

<a id="tower"></a>
## Stacking Tower (`tower`)

- Tap (or "Drop") to drop a block swinging left and right onto the block below. The overhanging part is trimmed, so blocks get smaller
- Missing ends the round. Levels stacked are the score (max 30). Faster with each level. Highest total over 2 rounds wins
- After each round everyone's whole tower is shown side by side (scaled to fit)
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
- After each round everyone's pins are shown side by side for each frame (dark: knocked down by the 1st throw, light: by the 2nd, white: left standing; "ストライク"/"スペア" marks)
- Auto-player (tests only): 14–32 pins per round

<a id="juice"></a>
## Juice Pour (`juice`)

- Hold the phone level; lowering its right side pours juice from a pitcher into a cup. The deeper the tilt, the faster it pours (nothing below 6°, full at 30°). Pours into 3 cups per round. The flow lags 0.3 s behind the tilt, so it keeps pouring briefly after straightening
- Each round has 3 cups poured one after another (seeded; the same juice, each cup small / normal / big: fills at 60 / 46 / 36 % of its volume per second at full pour, with a line at 40–85 % of its height, at least 10 % away from the previous cup's line). Press "Done!" (できた！) at the line: the tilt then counts as straightened, so the juice already flowing keeps pouring in until the flow stops (a weakening flow stops once under 0.03) — ease off before the line. Then the cup slides out to the right and the next comes in from the left (0.7 s; the clock stops meanwhile)
- Each cup scores its distance from the line (% of the cup height, at most 30). Overflowing (over 100 %) gives that cup 30 points at once and moves on. 15 seconds for the 3 cups; at time out the cup being poured scores what is in it and cups not reached score as empty (30). The round score is the sum of the 3 cups. No live percentage is shown: judge by eye. Small cups at the top right show each cup's level, line and points
- The cup changes by round: 1st straight cups; 2nd glasses wider at the top (bottom width 0.5 of the top, so the level rises fast low down and slowly near the top); 3rd soda (straight cups): pouring raises foam (+32 %/s at full pour, fading with a 0.9 s time constant), so a fast pour builds a tall head. Juice plus foam over the rim counts as overflowing; the score uses the juice under the foam
- Looks: a kitchen wall and table, a glass pitcher (fruit mark of the juice; its juice stays level and goes down as it pours) tilting around its spout, a stream with splashes, a wavy surface, rising bubbles in soda, spills down the glass and a puddle when it overflows. After each cup a stamp on it shows the result (under 1 "Perfect!" ぴったり！, under 3 "So close!" おしい！, under 8 "Not bad" まあまあ, else "Off…" ずれた…; "Overflow!" あふれた！) and the line under the picture shows line → level and the points (after the 3rd cup: the total)
- Lowest total over 3 rounds wins. Tilt input (shared, `src/platform/sensor.ts`): `useTilt` reads the phone's tilt sensor (`deviceorientation` beta/gamma, in degrees; flat on a table is 0/0). iPhone asks permission when "Ready"/"Start" is pressed in game select (the module's `prepare` = `askSensor`). Without a sensor (PC etc.) dragging a finger on the play area counts as tilting in that direction (drag right = pour)
- After each round everyone's 3 cups are shown side by side (juice height, target line, offset or "あふれ" for each cup)
- Auto-player (tests only): 0–6 points per cup, sometimes 30 (more often in later rounds), summed over 3 cups

<a id="carry"></a>
## Steady Carry (`carry`)

- A tower of blocks stands on a tray (side view). Lowering the phone's right side makes the tower lean right, the left side left (full at 18°); once leaning, it leans further by itself, so keep correcting. Gusts of wind (arrows; seeded, getting stronger) push it. A block is added every 6 seconds (3 → 7), making it fall more easily. A meter under the tray shows the lean
- The tower falls when the lean reaches the end of the meter. Seconds before falling (max 30) is the score. Highest total over 2 rounds wins
- Tilt input (shared, `src/platform/sensor.ts`): `useTilt` reads the phone's tilt sensor (`deviceorientation` beta/gamma, in degrees; flat on a table is 0/0). iPhone asks permission when "Ready"/"Start" is pressed in game select (the module's `prepare` = `askSensor`). Without a sensor (PC etc.) dragging a finger on the play area counts as tilting in that direction
- Ghosts: the other players' tilt is shown as marks in their colors on the balance meter (faded once their tower fell)
- Auto-player (tests only): 8–30 seconds per round

<a id="angle"></a>
## Exact Angle (`angle`)

- Raise the top edge of the phone to match the target angle: flat on a table is 0°, upright is 90° (only beta; raising the top edge does not rotate the screen). A protractor shows the target band (±3°, green) and the current angle (needle), with "Target" and "Now" numbers above
- Staying inside the band for 1 second clears it. Seconds taken is the score (15 when timed out). Targets are 15–75° in steps of 5 (seeded); in the 3rd round the target swings ±12° around 30–60° (5 s period), so you follow it
- Lowest total over 3 rounds wins. Tilt input (shared, `src/platform/sensor.ts`): `useTilt` reads the phone's tilt sensor (`deviceorientation` beta/gamma, in degrees; flat on a table is 0/0). iPhone asks permission when "Ready"/"Start" is pressed in game select (the module's `prepare` = `askSensor`). Without a sensor (PC etc.) dragging a finger on the play area counts as tilting in that direction (drag up = raise)
- Auto-player (tests only): 1.5–5.5 seconds per round

<a id="iraira"></a>
## Careful Maze (`iraira`)

- Tilt the phone to move a dot along a winding path (seeded, 7 corners) from the start at the bottom to the goal at the top. The dot moves in the tilt direction at a speed set by the tilt (no momentum; still under 2°, full at 15°)
- Leaving the path ("Zap!") sends the dot back to the last corner passed and freezes it for 0.6 s. The path narrows each round. Seconds to the goal is the score (40 when timed out). Lowest total over 3 rounds wins
- Tilt input (shared, `src/platform/sensor.ts`): `useTilt` reads the phone's tilt sensor (`deviceorientation` beta/gamma, in degrees; flat on a table is 0/0). iPhone asks permission when "Ready"/"Start" is pressed in game select (the module's `prepare` = `askSensor`). Without a sensor (PC etc.) dragging a finger on the play area counts as tilting in that direction
- Ghosts: the other players' balls are shown faintly in their colors on the same path
- Auto-player (tests only): 9–25 seconds per round

<a id="twister"></a>
## Finger Tangle (`twister`)

- With the phone flat on a table, circles (numbered) appear one at a time at seeded places (never overlapping). Press each new one within 3 seconds (a ring shows the time) and keep every pressed circle held. The next appears 0.4 s after a press
- Lifting a finger, sliding it far off its circle, or not pressing in time ends the round. Circles held (max 10) is the score. Highest total over 2 rounds wins
- Multi-touch with pointer events (`touch-action: none`, long-press menu suppressed so iPhone gestures do not interfere)
- Auto-player (tests only): 4–9 per round
