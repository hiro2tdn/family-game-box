# Brain/memory games spec

Spec for the 2–4 player "brain/memory" category. Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All games here use the "everyone takes a challenge at once" style (`challengeRules`): everyone tackles the same task (seeded) on their own screen,
ranked by the total over a fixed number of rounds. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests.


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



<a id="hitblow"></a>
## Hit and Blow (`hitblow`)

- The number-guessing classic (category "Classic"), played the way the Switch "Clubhouse Games" version plays it: one hidden 3-digit number with different digits 0–9 (seeded), the same answer for everyone. Turn-based (`turnRules`), 2–4 players
- On your turn pick 3 digits and press "This!" (これ！). Everyone sees every guess and its hits (right digit, right place) and blows (right digit only), so others' results are hints too
- The first to guess it wins. To keep the turn order fair, when someone guesses it the lap still goes on to its last player; everyone who guessed it in that lap wins together. Nobody in 10 laps: a draw (the answer is shown)
- The guess log has a fixed height (scrolls inside, newest at the bottom); the digit input keeps its space on others' turns
- Auto-player (tests only): picks a number that fits every result so far (weaker ones sometimes pick at random)
