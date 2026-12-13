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

- For 30 seconds, pick the answer to arithmetic (addition, subtraction, multiplication; the first 8 are addition or subtraction) from 3 choices. Correct +1, wrong −1. Highest total over 2 rounds wins
- All answers are 0 or more. Wrong choices are slightly off from the answer
- Auto-player (tests only): 9–17 points per round

<a id="stroop"></a>
## Color Words (`stroop`)

- The words "red", "blue", "yellow", "green" appear in a different text color (about 20% the same color). Press the button for the text color, not the word
- 30 seconds. Correct +1, wrong −1. Highest total over 2 rounds wins
- Auto-player (tests only): 11–22 points per round

<a id="simon"></a>
## Remember the Order (`simon`)

- 4 colored buttons light up in sequence. Afterwards, press them in the same order. Success adds one more (starts at 1)
- On a mistake, the length completed so far is the score. Highest total over 2 rounds wins (max 30)
- Auto-player (tests only): 4–9 per round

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

<a id="code"></a>
## Color Code (`code`)

- 4 of 6 colors are hidden in a fixed order (no repeats; seeded, the same for everyone)
- Choose 4 colors and press "This!" to see ● (right color and place) and ○ (right color only) counts
- Guesses until solved are the score (lower is better). Not solved in 10 counts as 12. Lowest total over 2 rounds wins
- Auto-player (tests only): 4–8 per round

<a id="slide"></a>
## 15 Puzzle (`slide`)

- The 15 puzzle: 4×4 with tiles 1–15 and one gap (category "Classic"). Tapping a tile in the same row or column as the gap slides it toward the gap, together with the tiles between. Done when ordered 1–15 with the gap at the bottom right
- Puzzles are made by moving the gap 30 times from the solved state (always solvable; seeded, the same for everyone)
- Time taken (seconds) is the score; lowest total over 2 rounds wins. Not done in 120 seconds counts as 150
- Auto-player (tests only): 40–120 seconds per round

<a id="balance"></a>
## Balance Puzzle (`balance`)

- Circle, triangle and square each weigh 1, 2 or 3 (seeded per question). Two balanced scales at the top are hints (two light = middle, light + middle = heavy)
- Guess whether the bottom scale (1–3 items per side) is "left heavier", "balanced" or "right heavier". Correct +1, wrong −1. 45 seconds
- Auto-player (tests only): 4–10 points per round

<a id="robot"></a>
## Program the Robot (`robot`)

- A 5×5 grid with a robot (bottom row, facing up), 3 stars and walls. Line up to 12 commands "forward", "right", "left" and press "Run"
- The robot executes commands one at a time and stops if it hits a wall or the edge. It collects stars it passes. One run per puzzle
- 3 puzzles; stars collected are the score. Puzzles are seeded, the same for everyone (stars are placed on a model path, so all can always be collected)
- Auto-player (tests only): 3–8 per round

<a id="trio"></a>
## Trio Cards (`trio`)

- 27 cards: every combination of shape (circle, triangle, square), color (red, blue, green) and count (1–3), drawn as original pictures
- 9 cards are shown. Pick 3 where shape, color and count are each "all the same" or "all different". A right trio +1 and the next 9 cards appear; a wrong one −1 (selection clears, same cards stay). 60 seconds. Highest total over 2 rounds wins
- Each set of 9 is seeded (the same for everyone) and has 1–2 trios
- Screen: time bar, score and a short result word ("そろった！" / "ざんねん"; space always kept), the 3×3 cards (selected ones yellow), and a one-line reminder of the rule
- Auto-player (tests only): 3–9 per round

<a id="safe"></a>
## Safe Cracker (`safe`)

- A safe dial (0–39). Three arithmetic clues (seeded; round 1: one + − or × step, round 2: two steps) give three numbers in order. Turn the dial so the answer is under the mark at the top and hold it there 0.8 s ("click") to move on; all three open the safe
- Turn the dial by twisting two fingers on it (the angle of the line between them), or with one finger circling around its center
- Seconds to open is the score (45 when timed out). Lowest total over 2 rounds wins
- Auto-player (tests only): 12–28 seconds per round
