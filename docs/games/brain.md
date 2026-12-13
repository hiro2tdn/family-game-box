# Brain/memory games spec

Spec for the 2–4 player "brain/memory" category. Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All games here use the "everyone takes a challenge at once" style (`challengeRules`): everyone tackles the same task (seeded) on their own screen,
ranked by the total over a fixed number of rounds. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests.

<a id="order"></a>
## Tap in Order (`order`)

- Tap 1–16, scattered on a 4×4 grid, in order from 1. Time taken (seconds) is the score; lowest total over 2 rounds wins
- Tapping a wrong number does nothing (it just gets a red frame). Tapped numbers disappear
- Auto-player (tests only): 10–19 seconds

<a id="calc"></a>
## Math Battle (`calc`)

- First-come race (race kit): 12 arithmetic questions (addition, subtraction; multiplication from the 4th), the same for everyone, each with 3 choices. The fastest correct answer gets 1 point; a wrong answer loses 1. 7 seconds per question
- All answers are 0 or more. Wrong choices are slightly off from the answer

<a id="stroop"></a>
## Color Words (`stroop`)

- Slap race (race kit): 16 cards flip one by one, the same for everyone. Each shows "red", "blue", "yellow" or "green" in some text color (about 40% the same). When the word and its color match, the first to slap gets 1 point; slapping when they don't match loses 1. 1.8 seconds per card

<a id="simon"></a>
## Remember the Order (`simon`)

- Turn-based (`turnRules`), 2–4 players. Everyone builds one shared sequence of 4 colored buttons
- On your turn press the whole sequence so far, then add one button of your choice. Others see each press light up live (`useGhosts`), and the added color is announced
- A wrong press or running out of time (6 s + 1.2 s per item) is a miss; the sequence stays and goes on to the next player. 2 misses and you are out. The last one left wins (if it reaches 30, everyone left wins)
- Auto-player (tests only): more likely to slip as the sequence grows (less for stronger)

<a id="shell"></a>
## Which Card? (`shell`)

- 3 face-up cards with different pictures (from the shared `PICTURES`) are shown for a moment, turned face down and shuffled
- After shuffling, "Where is <picture>?" asks for one of the 3 cards (which one is not known until the end, so you must follow all of them). Tap that card; then all cards turn face up (the asked card framed green, a wrong pick red)
- 5 tries per round; correct guesses are the score. Shuffle count (4, 6, 8…) and speed increase each try. Pictures, shuffles and the asked card are seeded, the same for everyone. Highest total over 2 rounds wins
- Auto-player (tests only): 1–4 per round

<a id="maze"></a>
## Maze Race (`maze`)

- Move from the top left to the goal at the bottom right with arrow buttons or by tapping an adjacent cell. Walls block
- Reaching the goal brings the next maze (gradually larger; 6 total). Mazes finished in 60 seconds are the score; an unfinished maze gives 0–0.9 by closeness to the goal
- Mazes are generated from the seed, the same for everyone (every cell reachable, with dead ends)
- Ghosts: the other players' balls are shown faintly in their colors when they are in the same maze
- Auto-player (tests only): 1.0–3.5 per round

<a id="lights"></a>
## Lights Out (`lights`)

- 4×4 lights. Pressing a cell toggles it and its orthogonal neighbors. Turning all off scores 1 and moves to the next puzzle
- Puzzles are made by pressing cells from the all-off state, so they're always solvable (gradually harder). "Start over" resets the puzzle
- Puzzles solved in 60 seconds are the score. Same puzzles for everyone
- Auto-player (tests only): 2–5 per round

<a id="slide"></a>
## 15 Puzzle (`slide`)

- The 15 puzzle: 4×4 with tiles 1–15 and one gap (category "Classic"). Tapping a tile in the same row or column as the gap slides it toward the gap, together with the tiles between. Done when ordered 1–15 with the gap at the bottom right
- Puzzles are made by moving the gap 30 times from the solved state (always solvable; seeded, the same for everyone)
- Time taken (seconds) is the score; lowest total over 2 rounds wins. Not done in 120 seconds counts as 150
- Auto-player (tests only): 40–120 seconds per round

<a id="balance"></a>
## Balance Scale (`balance`)

- Turn-based (`turnRules`), 2–4 players. One shared scale with pegs 1–5 on each side of the middle (at most 2 weights per peg)
- The weights come in a fixed seeded order (1–4). The current weight and the next player's weight are shown. On your turn put the current weight on a free peg
- Turning force is weight × peg distance; when the left–right difference goes over 10 the scale falls. The one who made it fall gets a "fall". If every peg fills up, the scale ends with no fall
- Then a new scale starts with the next player (scale k starts with seat k). 4 scales with 2 players, otherwise as many as players. Fewest falls wins (ties share the win)
- Strategy: leave no safe peg for the next player's weight. The beam tilts with the difference; after a fall the fallen scale stays shown until the next weight is placed
- Auto-player (tests only): a safe peg that leaves the next weight the fewest safe pegs (weaker ones pick more at random)

<a id="robot"></a>
## Program the Robot (`robot`)

- A 5×5 grid with a robot (bottom row, facing up), 3 stars and walls. Line up to 12 commands "forward", "right", "left" and press "Run"
- The robot executes commands one at a time and stops if it hits a wall or the edge. It collects stars it passes. One run per puzzle
- 3 puzzles; stars collected are the score. Puzzles are seeded, the same for everyone (stars are placed on a model path, so all can always be collected)
- Auto-player (tests only): 3–8 per round

<a id="safe"></a>
## Safe Cracker (`safe`)

- A safe dial (0–39). Three arithmetic clues (seeded; round 1: one + − or × step, round 2: two steps) give three numbers in order. Turn the dial so the answer is under the mark at the top and hold it there 0.8 s ("click") to move on; all three open the safe
- Turn the dial by twisting two fingers on it (the angle of the line between them), or with one finger circling around its center
- Seconds to open is the score (45 when timed out). Lowest total over 2 rounds wins
- Auto-player (tests only): 12–28 seconds per round

<a id="hanoi"></a>
## Tower of Hanoi (`hanoi`)

- Classic puzzle (category "Classic"). 4 disks start on the left peg; move them all to the right peg. Tap a peg to lift its top disk, tap another peg to put it there; a disk can't go on a smaller one
- Time taken (seconds) is the score; lowest total over 2 rounds wins. Not done in 90 seconds counts as 120. The move count and the minimum (15) are shown
- Auto-player (tests only): 25–80 seconds per round

<a id="hitblow"></a>
## Hit and Blow (`hitblow`)

- The number-guessing classic (category "Classic"), played the way the Switch "Clubhouse Games" version plays it: one hidden 3-digit number with different digits 0–9 (seeded), the same answer for everyone. Turn-based (`turnRules`), 2–4 players
- On your turn pick 3 digits and press "This!" (これ！). Everyone sees every guess and its hits (right digit, right place) and blows (right digit only), so others' results are hints too
- The first to guess it wins. To keep the turn order fair, when someone guesses it the lap still goes on to its last player; everyone who guessed it in that lap wins together. Nobody in 10 laps: a draw (the answer is shown)
- The guess log has a fixed height (scrolls inside, newest at the bottom); the digit input keeps its space on others' turns
- Auto-player (tests only): picks a number that fits every result so far (weaker ones sometimes pick at random)

