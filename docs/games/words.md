# Words/drawing games

Word games use the shared word list (`WORDS` in `src/platform/kit/words.ts`: hiragana words children understand, with their categories).
Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. Drawing Werewolf and Word Werewolf are for 3–4 people.

<a id="anagram"></a>
## Anagram (`anagram`)

- First-come race (race kit): 10 times the same scrambled hiragana appear on every screen. Tap them in the order that makes the word; the category is shown as a hint. The first to finish the word gets 1 point. A mistake restarts that word (no penalty). 20 seconds per word
- The first 3 words have 3 characters; then 4–5-character words

<a id="wordsearch"></a>
## Word Search (`wordsearch`)

- Everyone searches the same grid at the same time. 7 words hide in a 7×7 grid of hiragana (horizontal left to right, vertical top to bottom; may overlap); the list is shown above
- Tapping a word's first and last characters finds it (`{ type: "find", from, to }`: the two cells; the server checks that the line between them spells a word not found yet, so a word that happens to appear in another place counts too). The first to find a word takes it (its cells and the word in the list turn that player's color); points = the word's length
- Where the words not found yet are is not sent to the phones during the game (only the grid and the list)
- Ends when every word is found or after 90 seconds (each screen sends "stop"). Most points wins

<a id="hangman"></a>
## Guess the Word (`hangman`)

- Turn-based. There's a hidden word (4–5 characters; category shown as a hint). On your turn pick one of 12 characters below (the word's characters plus decoys)
- If it's in the word, score 1 per revealed spot; otherwise 0. Either way the turn passes
- When the word is fully revealed, whoever opened the last spot gets a 2-point bonus, then the next word. 3 words; most points wins
- Auto-player (tests only): picks a character in the word about half the time
- Hidden from the phones while the game runs (`view`): the current word's unopened characters and the later words and their characters (`？`, the length and category stay)

<a id="fukuwarai"></a>
## Fukuwarai Face (`fukuwarai`)

- Category "Classic". Everyone acts at once (`getActors`: all), 2–4 players. One player is blindfolded (the blind role changes every round; everyone once). Each round has its own face (seeded part positions)
- The blind player sees a dark empty board and only the current part under their finger; they trace to choose a spot and press "Put it here" (ここに置く), 6 parts in order (eyebrows, eyes, nose, mouth)
- The others see the face, the spot for the current part (dashed circle), the parts placed so far, and the blind player's finger live (`useGhosts`). They guide with buttons ↑ Up / ↓ Down / ← Left / → Right / "There!" (そこ！); the latest guide shows big on every screen
- After the 6th part the face is scored for the blind player (100 minus 3 × the average distance, at least 0) and shown to everyone for 3.5 s with the correct spots. Highest score wins
- The blind player's phone doesn't get the right spots of the current face during the game (each phone gets them only when it may see them; the finished face comes with its spots)
- Auto-player (tests only): places near the right spot; guides press random buttons

<a id="fakeartist"></a>
## Drawing Werewolf (`fakeartist`)

Everyone draws one picture together and looks for the "werewolf" who doesn't know the subject.

Renamed from "にせものアーティスト" (the old name was close to a commercial game's name); the role "にせもの" is now "人狼" (werewolf). The id stays `fakeartist`.

- Humans only (3–4 people in the room; seats equal head count, no CPU; no `seats`, `minPlayers: 3`). No resigning
- At the start the seed decides the theme and subject (`THEMES`: places, jobs, actions, events, sports, daily life, school, folk tales, play, feelings, sounds, mysterious things; 12 each. Subjects are hard to capture in one picture, so even the first player has to think about what to draw. Difficulty is even across themes (nothing easy to draw like weather), since with clear-shaped subjects the first stroke would give away the subject or theme) and the werewolf (one person). At the top of the screen, non-werewolves see "subject (theme) + subject" and the werewolf sees "You're the werewolf! The theme is X" (nothing about others)
- Drawing order is seeded (the werewolf never goes first). In turn, everyone draws one line each on the same sheet. From finger down to finger up is one line. The drawn line appears dotted; "Redraw" or "This line is OK" sends it to everyone (as a list of points: integers 0–1000, up to 240 points, thinned if too many). Lines are in seat colors; the newest line is slightly thicker
- After 2 rounds (2 lines each), everyone picks "Who's the werewolf?" at once (not yourself). Others' picks are hidden until all have picked (chips show "Picked")
- If exactly one person gets the most votes and that's the werewolf, the werewolf is caught. A tie means not caught
- A caught werewolf may guess the subject: 8 words from the theme (the subject + 7 others; order by seed) are shown and they pick one. Guessing right is a comeback win for the werewolf
- Winning: if the werewolf isn't caught or guesses the subject, the werewolf alone wins. Otherwise everyone except the werewolf wins (`winners`). Result details show the subject and who voted for whom
- Auto-player (tests only) (`cpuAction`): lines between 2 random points, random votes and words (not used in real games)
- Hidden from the phones while the game runs (`view`): the word from the werewolf, and who the werewolf is from everyone else until the werewolf is caught. The guess choices reach only the caught werewolf

<a id="shiritori"></a>
## Shiritori Battle (`shiritori`)

- Turn-based, a shedding game with word cards. Uses the shiritori word list (`SHIRITORI_WORDS` in `src/platform/kit/words.ts`: `WORDS` plus more everyday words; words ending in ん are not used)
- Everyone gets 5 word cards (seeded deal); only your own hand is shown. One card from the deck is the first word
- On your turn play a card whose first character is in the same gojūon row (行: か・き・く・け・こ) or the same vowel column (段: い・き・し・ち…) as the current word's last character. Dakuten and handakuten are ignored (が = か, ば = ぱ = は)
- Exactly the same character (ぴったり) lets you play one more card right away, or "End" the turn
- With no card to play, draw one (hand limit 10). If the drawn card fits you may play it (or "End"); otherwise the turn ends. When everyone in a row couldn't play, a new word is turned up from the deck
- When someone empties their hand, play continues to the last seat of that round (so playing first is no advantage); everyone with an empty hand wins. If not over after 25 rounds (or the deck is out and nobody can play), fewest cards wins
- Screen: the last action, the current word (last character in red), the characters that connect (the exact one highlighted), your hand in a fixed 2×5 grid (playable cards highlighted, exact ones darker), and "Draw 1" / "End"
- Auto-player (tests only): plays an exact card first (to play again), otherwise the card whose last character's row the others are least likely to have; ends when it has nothing more to play

<a id="wordwolf"></a>
## Word Werewolf (`wordwolf`)

- Humans only, 3–4 (no CPU; `cpuAction` is for tests). Players talk face to face or on a call
- Everyone gets a word from a pair of similar words (e.g. ramen / udon); one random player (the werewolf, shown as 「人狼」) gets the other word. Nobody is told whether they are the wolf
- Talk about the word without saying it. A 3-minute talk guide is shown (only a guide, not a rule). Then everyone votes at once for the wolf (hidden until all have voted). If the single most-voted player is the wolf, the wolf is caught (a tie means not caught)
- A caught wolf can still win by picking everyone's word from 5 choices. Otherwise the others win; an uncaught wolf wins
- Screen: "<name>'s word" card, the talk timer line (space always kept), vote buttons for the other players, then the wolf's guess buttons
- Hidden from the phones while the game runs (`view`): each phone gets only its own word (in `word`); who the wolf is stays hidden until caught (the wolf doesn't know either). The caught wolf gets only their own word and the guess choices

<a id="drawquiz"></a>
## Drawing Quiz (`drawquiz`, 3–4 players)

- Own rules (`defineRules`, simultaneous via `getActors`). The drawer rotates by seat; 6 rounds with 3 players (two laps), 4 with 4 (one lap)
- Each round has a word (from 60 drawable words in `src/games/drawquiz/rules.ts`, order seeded) and 6 choices (the word and 5 others, seeded). Only the drawer sees the word: a guesser's phone doesn't get it (nor which choice is right) until they have answered, and nobody's phone gets the others' answers until the round ends
- The drawer draws on a square paper; each finished line is an action (`{ type: "stroke", points }`, up to 60 lines). The line being drawn is shown to the others live via `useGhosts`
- The others pick one of the 6 choices (`{ type: "answer", choice, ms }`); `ms` is measured on each phone from the round's start there, so network delay doesn't matter. A wrong pick ends your answering for the round; after 60 s an empty answer is sent for you
- When everyone has answered: correct answers by speed get 3, 2, 1 points; the drawer gets 1 point per correct answer. The word, the finished picture and who got it are shown for 3.2 s, then the next round starts
- Most points wins
- Auto-player (tests only): the drawer draws short lines; guessers are right about 60% of the time
