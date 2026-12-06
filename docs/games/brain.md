# Brain/memory games spec

Spec for the 2–4 player "brain/memory" category. Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All games here use the "everyone takes a challenge at once" style (`challengeRules`): everyone tackles the same task (seeded) on their own screen,
ranked by the total over a fixed number of rounds. Playable by 1–4 people in the room with 2–4 seats (missing seats and those chosen in game select are CPU). CPU scores are seeded.

<a id="order"></a>
## Tap in Order (`order`)

- Tap 1–16, scattered on a 4×4 grid, in order from 1. Time taken (seconds) is the score; lowest total over 2 rounds wins
- Tapping a wrong number does nothing (it just gets a red frame). Tapped numbers disappear
- CPU: 10–19 seconds

<a id="calc"></a>
## Math Battle (`calc`)

- For 30 seconds, pick the answer to arithmetic (addition, subtraction, multiplication; the first 8 are addition or subtraction) from 3 choices. Correct +1, wrong −1. Highest total over 2 rounds wins
- All answers are 0 or more. Wrong choices are slightly off from the answer
- CPU: 9–17 points per round

<a id="stroop"></a>
## Color Words (`stroop`)

- The words "red", "blue", "yellow", "green" appear in a different text color (about 20% the same color). Press the button for the text color, not the word
- 30 seconds. Correct +1, wrong −1. Highest total over 2 rounds wins
- CPU: 11–22 points per round

<a id="simon"></a>
## Remember the Order (`simon`)

- 4 colored buttons light up in sequence. Afterwards, press them in the same order. Success adds one more (starts at 1)
- On a mistake, the length completed so far is the score. Highest total over 2 rounds wins (max 30)
- CPU: 4–9 per round

<a id="odd"></a>
## Odd One Out (`odd`)

- Among identical pictures, exactly one differs. Tap it. Grids grow from 3×3 to 4×4 and 5×5 (each picture keeps the same size; the grid gets more pictures)
- Correct +1, wrong −1. 30 seconds. Same questions for everyone
- CPU: 9–18 points per round

<a id="count"></a>
## Let's Count (`count`)

- Count how many of the picture shown at the top are among the scattered pictures, and pick from 3 numbers
- Correct +1, wrong −1. 40 seconds. Same questions for everyone
- CPU: 5–11 points per round

<a id="shell"></a>
## Which Cup? (`shell`)

- A ball is under one of 3 cups. After the cups are shuffled, tap the cup with the ball
- 5 tries; correct guesses are the score. Shuffle count (4, 6, 8…) and speed increase each try. Shuffles are seeded, the same for everyone
- CPU: 2–4 per round

<a id="maze"></a>
## Maze Race (`maze`)

- Move from the top left to the goal at the bottom right with arrow buttons or by tapping an adjacent cell. Walls block
- Reaching the goal brings the next maze (gradually larger; 6 total). Mazes finished in 60 seconds are the score; an unfinished maze gives 0–0.9 by closeness to the goal
- Mazes are generated from the seed, the same for everyone (every cell reachable, with dead ends)
- CPU: 1.0–3.5 per round

<a id="lights"></a>
## Lights Out (`lights`)

- 4×4 lights. Pressing a cell toggles it and its orthogonal neighbors. Turning all off scores 1 and moves to the next puzzle
- Puzzles are made by pressing cells from the all-off state, so they're always solvable (gradually harder). "Start over" resets the puzzle
- Puzzles solved in 60 seconds are the score. Same puzzles for everyone
- CPU: 2–5 per round

<a id="code"></a>
## Color Code (`code`)

- 4 of 6 colors are hidden in a fixed order (no repeats; seeded, the same for everyone)
- Choose 4 colors and press "This!" to see ● (right color and place) and ○ (right color only) counts
- Guesses until solved are the score (lower is better). Not solved in 10 counts as 12. Lowest total over 2 rounds wins
- CPU: 4–8 per round

<a id="slide"></a>
## Slide Puzzle (`slide`)

- 3×3 with tiles 1–8 and one gap. Tapping a tile next to the gap slides it. Done when ordered 1–8
- Puzzles are made by moving the gap 40 times from the solved state (always solvable; seeded, the same for everyone)
- Time taken (seconds) is the score; lowest total over 2 rounds wins. Not done in 90 seconds counts as 120
- CPU: 25–80 seconds per round

<a id="tone"></a>
## Tone Quiz (`tone`)

- Hear 2 tones (0.6s apart) and pick the higher one (1st or 2nd). "Listen again" replays (sound via Web Audio)
- The gap starts at 7 semitones and narrows by 1 every 3 questions (minimum 1). Correct +1, wrong −1. 40 seconds. Same tones for everyone
- CPU: 5–11 points per round

<a id="balance"></a>
## Balance Puzzle (`balance`)

- Circle, triangle and square each weigh 1, 2 or 3 (seeded per question). Two balanced scales at the top are hints (two light = middle, light + middle = heavy)
- Guess whether the bottom scale (1–3 items per side) is "left heavier", "balanced" or "right heavier". Correct +1, wrong −1. 45 seconds
- CPU: 4–10 points per round

<a id="robot"></a>
## Program the Robot (`robot`)

- A 5×5 grid with a robot (bottom row, facing up), 3 stars and walls. Line up to 12 commands "forward", "right", "left" and press "Run"
- The robot executes commands one at a time and stops if it hits a wall or the edge. It collects stars it passes. One run per puzzle
- 3 puzzles; stars collected are the score. Puzzles are seeded, the same for everyone (stars are placed on a model path, so all can always be collected)
- CPU: 3–8 per round
