# Plan: every game is a real match

Decided with the user (2026-12). Games where everyone plays alone and only the scores are compared (the `challengeGame` style) are boring. Each of the 32 such games is either remade so players affect each other, or removed and replaced by a new head-to-head game. The count stays at 100. Work goes out in several PRs; tick each line when its PR is merged.

## A. Remake as a match (16)

- [x] `hitblow` Hit and Blow: one shared answer, everyone guesses in turn and sees all results; first to hit wins (as in Switch "Clubhouse Games")
- [x] `juice` Juice Pour: one cup each, everyone pours at once and sees the others' cups; surface tension lets it bulge over the rim; most poured without spilling wins (changed after a user request)
- [x] `tower` Stacking Tower: one shared tower, stack in turn; whoever makes it fall loses
- [x] `balance` Balance Scale: one shared scale, place weights in turn; whoever tips it loses
- [x] `stopwatch` Exactly 10 Seconds: kept as is, but everyone's past results are shown while playing
- [x] `bowling` → Curling: slide stones in turn; stones can knock others out
- [x] `simon` Remember the Order: add one step each turn; whoever gets it wrong is out
- [x] `daruma` Red Light, Green Light: one player is the "it" who turns around, the others creep closer (it rotates)
- [x] `fukuwarai` Fukuwarai: one player places parts blind, the others guide with up/down/left/right buttons (rotates)
- [x] `mole` Whack-a-Mole: the same moles on every screen; first to whack takes it
- [x] `kingyo` Goldfish Scooping: everyone scoops from the same pond
- [x] `calc` Math Battle: same question for all, first correct answer gets the point
- [x] `stroop` Color Words: cards flip one by one; slap first when the word and its color match (wrong slap loses a point)
- [x] `wordsearch` Word Search: same grid; first to find a word takes it
- [x] `anagram` Anagram: same letters; first to make a word takes it
- [x] `rensa` Chain Drop: chains drop junk blocks on the other players' boards

## B. Remove and replace (16)

Removed: `renda` (balloon), `rhythm`, `angle`, `runner`, `iraira`, `carry`, `twister`, `breakout`, `slide`, `hanoi`, `lights`, `robot`, `safe`, `shell`, `maze`, `order`.

New games (checked as not similar to the remaining games):

- [x] Takenoko Nyokki: press "1 nyokki", "2 nyokki"… any time; pressing at the same time as someone, or being last, loses (2–4)
- [x] Hit, Cover, Rock-Paper-Scissors (たたいてかぶってジャンケンポン): win RPS → hit, lose → cover; faster one wins (2–4, round robin)
- [x] Musical Chairs: when the music stops grab a free chair; one fewer each time (3–4)
- [x] Tug of War: two sides mash to pull the rope (2–4)
- [x] Poker: bet chips, folding is a tactic (2–4)
- [ ] Koi-Koi (hanafuda): take cards to make combinations; "koi-koi" to go on or stop (2, CPU)
- [x] Backgammon: move by dice, hit the other side's pieces (2, CPU)
- [x] Good Kid, Bad Kid: identical-looking good and bad pieces, identities hidden (2, CPU)
- [x] Number Auction: everyone plays a number card at once; highest takes the prize card, ties cancel (3–4)
- [x] Conveyor Sushi: take one card from your hand and pass the rest; score sets of plates (2–4)
- [x] Row Cards: everyone plays a card at once, placed into rows in order; the 6th card takes the row (2–4)
- [x] Cave Explore: go deeper card by card, decide "go back / go on" at once; leavers split the treasure; a second trap loses everything (3–4)
- [x] Quick Shed: everyone races to play matching cards on shared piles; first with an empty hand wins (2–4)
- [x] Drawing Quiz: one draws, the others race to pick the answer from choices (draws rotate) (3–4)
- [x] Block Territory: place shaped blocks touching your own only at corners; most placed wins (2–4)
- [x] One-Card Guess: hand of one card; draw one, play one; card effects (guess a hand, peek, compare…); last one standing wins (2–4)
