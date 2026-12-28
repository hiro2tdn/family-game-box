# Brain/memory games spec

Spec for 2–4 player brain and memory games (in game select: "Deduction & Words"; see [README.md](README.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

Played only by the people in the room, 2–4 (no CPU); `pi` also by one person alone (1–4, still no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests.


<a id="hitblow"></a>
## Hit and Blow (`hitblow`)

- The number-guessing classic (category "Deduction & Words"), played the way the Switch "Clubhouse Games" version plays it: one hidden 3-digit number with different digits 0–9 (seeded), the same answer for everyone. Turn-based (`turnRules`), 2–4 players
- On your turn pick 3 digits and press "This!" (これ！). Everyone sees every guess and its hits (right digit, right place) and blows (right digit only), so others' results are hints too
- The first to guess it wins. To keep the turn order fair, when someone guesses it the lap still goes on to its last player; everyone who guessed it in that lap wins together. Nobody in 10 laps: a draw (the answer is shown)
- The guess log has a fixed height (scrolls inside, newest at the bottom); the digit input keeps its space on others' turns
- Auto-player (tests only): picks a number that fits every result so far (weaker ones sometimes pick at random)


<a id="pi"></a>
## Pi Challenge (`pi`)

- On screen 「円周率チャレンジ」 (category "Deduction & Words"): continue pi as far as you can. 1–4 players (alone there is no CPU: just your own record)
- The first start option, "how to answer" (答え方), picks one of two modes: 「2つから選ぶ」 (`pick`, default) or 「1桁ずつ答える」 (`voice`). They were two games (`pi` and `pivoice`) until the user chose to merge them. The other start options belong to `pick` and are hidden for `voice`
- In both modes everyone plays at once, at their own pace (the user asked for this in the voice mode too; it used to go in turns). What is sent differs (one score at the end / every utterance), so each keeps its own state, actions and screen: `pick.ts` + `Play.tsx`, and `voice.ts` + `VoiceBoard.tsx`. `rules.ts` and `Board.tsx` only hand over to the chosen one

### Choosing from two (`pick`)

- A mode for memorizing pi by playing it again and again. Everyone tackles the same questions at once (`challengeRules`), one run per game (`rounds: 1`)
- Each question shows two numbers of 5 digits (or 10, by the start option); pick the one that continues pi. Right: the next question appears at once, with no pause (the digits just passed flash green in the rows above). Everyone goes on at their own pace until their first mistake: no time limit, no waiting for the others between questions. A mistake ends your run and the right digits are shown for 3 seconds. Score: the decimals passed (5 or 10 per right answer); the most wins
- Every game starts again right after "3.", so the same digits are recalled again and again with "Play again". The wrong numbers and left/right positions change each game (from the seed); the right digits don't
- Start option "digits per question" (一度に選ぶ桁の数): 5 (default) or 10. The two choices are stacked so the same places line up; 10 digits are split 5 + 5
- Start option "digits that differ from the right answer" (正解と違う桁の数), 1–5, default 1: the wrong number differs from the right one in exactly that many places (fewer is harder). The question line shows the setting (「1桁違い」)
- Everyone's decimals so far are shown live on the player chips (`liveScore`; asked for by the user), also in the voice mode
- The digits passed so far are shown in rows of 10 (the last 3 rows, fixed height). After the game everyone's card shows the right digits where they missed and what they picked
- 1,000 decimals (200 questions of 5 digits, or 100 of 10); passing them all ends the run. The digits are calculated in `src/games/pi/digits.ts`, not typed in
- Auto-player (tests only): goes on with a 75% chance at each question


### One digit at a time (`voice`)

- Answer pi digit by digit, with the number buttons (shown first; two rows, 1–5 and 6–0; all the user's choice: a ring of 4, 2 and 4 was tried and dropped) or, after pressing 「マイクで話す」, by saying it into the microphone, and see who gets furthest. Everyone answers at the same time (`getActors`: the seats whose run is not over), starting at once without a countdown. One run each (decided with the user). Most decimals wins. Someone who is done waits, seeing their own record
- The number buttons are made to press fast: as tall as the screen allows, no dead gaps between them, and they count when the finger touches, not when it lifts, so two thumbs can overlap
- Near each other a phone can pick up another person's voice; "How to play" says to move apart a little when using the microphone
- With the microphone: press it and say the digits one by one. Right digits appear as they are heard (rows of 10 split 5 + 5 by a clear gap, the last 2 rows, fixed height). The browser stops listening at each pause; the game starts it again by itself, up to 2 silent times in a row, then the button has to be pressed again. No time limit and no give-up button (decided with the user): someone who can't remember just guesses until the third mistake
- A clearly wrong digit costs a heart; the third (`MISSES`) ends the run. After the first two the screen shows which digit was heard and from which decimal to go on, not the right digit (speech recognition can mishear)
- Judging (`src/games/pi/hear.ts`, on the phone of the person reciting): reads digits, kanji numbers, kana readings and common same-sound kanji, skips filler words; accepts going on from where you were, or repeating from a little before or from "3.14" (3 or more matching digits); uses the best of the recognition candidates; a part it can't read is never a mistake; progress is never taken back
- Without speech recognition (e.g. Firefox) the button to switch to the microphone is disabled; without permission it goes back to the number buttons. Runs that used the buttons at all are marked 「ボタン」 in the final table
- Personal best (`best.ts`): kept only on that phone (localStorage `kazoku-game-box:pivoice`, the name from when it was its own game, so old records stay; the server keeps nothing per person), one for voice only and one for runs that used the buttons. Saved after every utterance, so leaving in the middle keeps it; the part said before switching to the buttons counts for voice. Shown while reciting (between the count and the hearts, rising live when passed) and at the end under the table, with 「新記録！」 when this game beat it
- The others see only the number of decimals, on the player chips (live, through `useGhosts`), not the digits. The next 5 digits where your run ended are shown only to you; at the end the table shows them for everyone
- The phone sends `{ type: "say", to, wrong, misses, typed }` after each utterance (or every 5 button digits), so a reload keeps the run. `misses` counts the mistakes including this one: without it, the same wrong digit twice in a row would be the same action, which the server drops as a double press. The voice and its text are never sent to our server (`public/privacy.html`)
- Uses the 1,000 decimals of `src/games/pi/digits.ts`
- Auto-player (tests only): goes on 0–11 digits at a time, with a mistake half the time
