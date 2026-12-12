# Words/drawing games

Word games use the shared word list (`WORDS` in `src/platform/kit/words.ts`: hiragana words children understand, with their categories).
Playable by 1–4 people in the room with 2–4 seats (missing seats and those chosen in game select are CPU). Only Fake Artist and Word Wolf are humans only (3–4 players, no CPU).

<a id="anagram"></a>
## Anagram (`anagram`)

- Everyone takes the challenge at once. Tap the scrambled hiragana in the order that makes a word. The category is shown as a hint
- 1 point per word, then the next. A mistake restarts that word. 45 seconds. Highest total over 2 rounds wins
- The first 3 words have 3 characters; then 3-character and 4–5-character words alternate. Questions are seeded, the same for everyone
- CPU: 4–10 per round

<a id="wordsearch"></a>
## Word Search (`wordsearch`)

- Everyone takes the challenge at once. 5 words hide in a 6×6 grid of hiragana (horizontal left to right, vertical top to bottom; may overlap)
- Tapping a word's first and last characters finds it. Words found = points
- Finding all within 60 seconds ends the round with a bonus for time left (1 point per 10s). Same grid for everyone
- CPU: 2–6 points per round

<a id="hangman"></a>
## Guess the Word (`hangman`)

- Turn-based. There's a hidden word (4–5 characters; category shown as a hint). On your turn pick one of 12 characters below (the word's characters plus decoys)
- If it's in the word, score 1 per revealed spot; otherwise 0. Either way the turn passes
- When the word is fully revealed, whoever opened the last spot gets a 2-point bonus, then the next word. 3 words; most points wins
- CPU: picks a character in the word about half the time

<a id="fukuwarai"></a>
## Fukuwarai Face (`fukuwarai`)

- Everyone takes the challenge at once. A face is shown for 3 seconds to memorize. When it disappears, tap where each part shown at the top (right eyebrow, left eyebrow, right eye, left eye, nose, mouth) was, in order
- After placing all, answers are shown (correct positions as green dots). Score = 100 − 3 × average offset (face height = 120), minimum 0. Highest total over 2 rounds wins
- Part positions vary slightly by seed, the same for everyone
- CPU: 45–85 points per round

<a id="fakeartist"></a>
## Fake Artist (`fakeartist`)

A game like "A Fake Artist Goes to New York": everyone draws one picture together and looks for the "fake" who doesn't know the subject.

- Humans only (3–4 people in the room; seats equal head count, no CPU; no `seats`, `minPlayers: 3`). No resigning
- At the start the seed decides the theme and subject (`THEMES`: places, jobs, actions, events, sports, daily life, school, folk tales, play, feelings, sounds, mysterious things; 12 each. Subjects are hard to capture in one picture, so even the first player has to think about what to draw. Difficulty is even across themes (nothing easy to draw like weather), since with clear-shaped subjects the first stroke would give away the subject or theme) and the fake (one person). At the top of the screen, non-fakes see "subject (theme) + subject" and the fake sees "You're the fake! The theme is X" (nothing about others)
- Drawing order is seeded (the fake never goes first). In turn, everyone draws one line each on the same sheet. From finger down to finger up is one line. The drawn line appears dotted; "Redraw" or "This line is OK" sends it to everyone (as a list of points: integers 0–1000, up to 240 points, thinned if too many). Lines are in seat colors; the newest line is slightly thicker
- After 2 rounds (2 lines each), everyone picks "Who's the fake?" at once (not yourself). Others' picks are hidden until all have picked (chips show "Picked")
- If exactly one person gets the most votes and that's the fake, the fake is caught. A tie means not caught
- A caught fake may guess the subject: 8 words from the theme (the subject + 7 others; order by seed) are shown and they pick one. Guessing right is a comeback win for the fake
- Winning: if the fake isn't caught or guesses the subject, the fake alone wins. Otherwise everyone except the fake wins (`winners`). Result details show the subject and who voted for whom
- CPU for tests (`cpuAction`): lines between 2 random points, random votes and words (not used in real games)

<a id="shiritori"></a>
## Shiritori Battle (`shiritori`)

- Turn-based. Uses the shiritori word list (`SHIRITORI_WORDS` in `src/platform/kit/words.ts`: `WORDS` plus more everyday words; words ending in ん are not used)
- On your turn up to 4 candidate words (seeded) starting with the last character of the current word are shown. Picking one scores 1 point per character. Dakuten and handakuten are ignored (が = か, ば = ぱ = は). A word used once doesn't come again
- Each candidate shows how many words the next player would have. If you pick a word that leaves the next player none, you get +3 and the next player starts from a new word
- 8 turns each; most points wins
- CPU: prefers words that leave the next player nothing, then longer words

<a id="wordwolf"></a>
## Word Wolf (`wordwolf`)

- Humans only, 3–4 (no CPU; `cpuAction` is for tests). Players talk face to face or on a call
- Everyone gets a word from a pair of similar words (e.g. ramen / udon); one random player (the wolf) gets the other word. Nobody is told whether they are the wolf
- Talk about the word without saying it. A 3-minute talk guide is shown (only a guide, not a rule). Then everyone votes at once for the wolf (hidden until all have voted). If the single most-voted player is the wolf, the wolf is caught (a tie means not caught)
- A caught wolf can still win by picking everyone's word from 5 choices. Otherwise the others win; an uncaught wolf wins
- Screen: "<name>'s word" card, the talk timer line (space always kept), vote buttons for the other players, then the wolf's guess buttons
