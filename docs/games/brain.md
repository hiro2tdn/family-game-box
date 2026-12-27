# Brain/memory games spec

Spec for 2–4 player brain and memory games (in game select: "Deduction & Words"; see [README.md](README.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests.


<a id="hitblow"></a>
## Hit and Blow (`hitblow`)

- The number-guessing classic (category "Deduction & Words"), played the way the Switch "Clubhouse Games" version plays it: one hidden 3-digit number with different digits 0–9 (seeded), the same answer for everyone. Turn-based (`turnRules`), 2–4 players
- On your turn pick 3 digits and press "This!" (これ！). Everyone sees every guess and its hits (right digit, right place) and blows (right digit only), so others' results are hints too
- The first to guess it wins. To keep the turn order fair, when someone guesses it the lap still goes on to its last player; everyone who guessed it in that lap wins together. Nobody in 10 laps: a draw (the answer is shown)
- The guess log has a fixed height (scrolls inside, newest at the bottom); the digit input keeps its space on others' turns
- Auto-player (tests only): picks a number that fits every result so far (weaker ones sometimes pick at random)


<a id="pi"></a>
## How Far in Pi (`pi`)

- On screen 「円周率どこまで」 (category "Deduction & Words"): a game for memorizing pi by playing it again and again. Everyone tackles the same questions at once (`challengeRules`), 2–4 players, one run per game (`rounds: 1`)
- Each question shows two numbers of 5 digits (or 10, by the start option); pick the one that continues pi. Right: the next question appears at once, with no pause (the digits just passed flash green in the rows above). Everyone goes on at their own pace until their first mistake: no time limit, no waiting for the others between questions. A mistake ends your run and the right digits are shown for 3 seconds. Score: the decimals passed (5 or 10 per right answer); the most wins
- Every game starts again right after "3.", so the same digits are recalled again and again with "Play again". The wrong numbers and left/right positions change each game (from the seed); the right digits don't
- Start option "digits per question" (一度に選ぶ桁の数): 5 (default) or 10. With 10, the two choices are stacked, each split 5 + 5, so the same places line up
- Start option "digits that differ from the right answer" (正解と違う桁の数), 1–5, default 1: the wrong number differs from the right one in exactly that many places (fewer is harder). The question line shows the setting (「1桁違い」)
- The digits passed so far are shown in rows of 10 (the last 3 rows, fixed height). After the game everyone's card shows the right digits where they missed and what they picked
- 1,000 decimals (200 questions of 5 digits, or 100 of 10); passing them all ends the run. The digits are calculated in `src/games/pi/digits.ts`, not typed in
- Auto-player (tests only): goes on with a 75% chance at each question
