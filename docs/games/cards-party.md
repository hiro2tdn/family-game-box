# Card games spec

Spec for the 2–4 player "cards" category; Go Fish, Old Maid, Page One, Blackjack, Sevens, Daifugo, Doubt, Hearts and Seven Bridge are in the "Classic" category and Card Golf and Scopa in "World Games" (Card Shedding: [cards.md](cards.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

- Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. Turn order is randomized at the start
- Doubt, Daifugo and Hearts are for 3–4 people since with 2 there's no interplay (`partyRules(3)`; pick-at-once games `minSeats: 3`)
- Cards come from the shared tools (`src/platform/kit/cards.ts`): 4 suits (star, drop, flower, leaf, each with its color) × numbers. Decks are shuffled by seed
- Card pictures are the shared `PlayingCard`/`CardRow` (a hand is sized to the screen width: up to 5 cards in one row, 6+ in two rows, each card as wide as one row allows up to a maximum; 17+ shown small and slightly overlapped). Only your own hand is shown face up
- The screen uses the shared `GameFrame`. Other players' chips show notes like hand size

<a id="gofish"></a>
## Go Fish (`gofish`)

- Cards: 52 (4 suits × 1–13). Deal 5 each (7 with 2 players)
- The current player picks someone to ask and a number in their own hand. If that player has any, you get all of them and go again. If not, draw one from the deck; if it's the asked number, go again
- 4 of a number make a set (removed into your sets). A player with an empty hand draws one (skips if the deck is empty)
- Ends when all 13 sets are made. Most sets wins
- Auto-player (tests only): 75% of the time asks for a number another player asked for earlier (they hold it). Otherwise a number it holds most of, to a random player

<a id="tricks"></a>
## Hearts (`tricks`, ハーツ, "Classic")

- 3–4 players. 52 cards all dealt (3 players: the ●2 is removed, 17 each). ✿ is the heart suit; the ♣12 stands for the queen of spades
- After each deal everyone picks 3 cards at once (`getActors`) and passes them, in the usual cycle: 4 players left (the next seat), right, across, no passing; 3 players left, right, no passing
- Whoever holds the ★2 leads it. Players must follow the led suit if they can. Highest card of the led suit wins the trick (2 lowest, then 3 … 13, 1 highest) and leads next
- Hearts can't be led until a heart has been played (unless only hearts are left). On the first trick of a deal, point cards can't be played unless there is no other choice
- Points: each heart 1, ♣12 13. Shooting the moon (all 26 in one deal): that player 0, everyone else 26
- Deals continue until someone's total reaches 100 or more (checked after each deal). Lowest total wins. Chips show the total including the current deal; while passing they show who has chosen
- Screen: deal number (with "ends at 100") and whether hearts are broken, the current (or previous) trick, a "pass" button (space always kept), your hand
- Auto-player (tests only): passes its highest point/strong cards. Leads its weakest card. Follows with the strongest card that still loses (dumping points), else its weakest

<a id="sevens"></a>
## Sevens (`sevens`, 七並べ, "Classic")

- Cards: 4 suits × 1–13. The 7s start on the table; the rest are dealt
- The current player plays one card next to a card of the same suit on the table (one number below or above). Each player may pass 3 times in all, whether or not they could play (holding back cards others need)
- A player who can't play and has no passes left is out: their whole hand is laid on the table in place (cards may then be played next to those cards too)
- Players who empty their hand finish in order. Ends when at most one player is left. Ranking: finish order, then the player still in, then those out (the later out ranks higher)
- Screen: a row of 1–13 per suit; played cards are marked. The pass button shows the passes left ("Pass (n left)" / "No more passes" / "Out (lay down your hand)"), fixed width
- Auto-player (tests only): plays toward directions where it holds the next cards first. If playing doesn't help it, passes 30% of the time (while 2+ passes remain)

<a id="climb"></a>
## Daifugo (`climb`, 大富豪, "Classic")

- 3–4 players. 52 cards (4 suits × 1–13) and 1 joker, all dealt. Strength: 3 < 4 < … < 13 < 1 < 2 < joker
- On an empty table, play any number of cards of the same number (the joker stands in for any number). Otherwise play the same count of a stronger number, or pass. When everyone else still in has passed, the table clears and the last player to play leads (if they have finished, the next player still in)
- 8-cut: playing 8s clears the table at once and the same player leads again
- Revolution: playing 4 cards (the joker may be one of them) reverses the strength of numbers until the next revolution. A single joker is always strongest
- Players finish in order: 大富豪, 富豪, 貧民, 大貧民 (3 players: 大富豪, 平民, 大貧民). A round ends when one player is left. Points per round: 3 / 2 / 1 / 0 (3 players: 2 / 1 / 0)
- 3 rounds. Round 1 starts with whoever holds the ★3. From round 2 the cards are exchanged automatically before play: 大貧民 gives their 2 strongest cards to 大富豪, 大富豪 gives their 2 weakest to 大貧民 (4 players: 貧民 and 富豪 swap 1 the same way). 大貧民 leads. Highest total wins
- Screen: round and a "revolution" note (space always kept), the cards on the table, "Play" / "Pass", your hand sorted weakest first. After an exchange the message shows the cards you received. Chips show hand size and points (finished players show their title)
- Auto-player (tests only): on an empty table plays its weakest number (whole group, keeping the joker). Otherwise the weakest playable number without breaking a group (may break strong ones). Else pass

<a id="cardgolf"></a>
## Card Golf (`cardgolf`)

- Cards: 4 suits × 1–13. Each player lays 6 cards face down (2 rows × 3 columns) and starts with 2 face up. A card's number is its points, except 11 and 12 (the face cards J and Q) score 10 and 13 (K) scores 0. A column whose top and bottom match scores 0
- The current player draws from the deck or the discard pile, then swaps it with one of their cards (the swapped card goes face up to the discard pile). A card drawn from the deck may instead be discarded and one face-down card turned up
- When someone's 6 cards are all face up, everyone else gets one more turn (also ends after 12 turns each). All cards are revealed; lowest total wins
- When the deck runs out, the discard pile (except its top) becomes the deck
- Screen: others' 6 cards small on top, deck / discard / drawn card in the middle, your 6 cards at the bottom
- Auto-player (tests only): counts face-down cards as 6 and swaps where the resulting points are lowest. Draws from the discard pile if it improves by 3 or more

<a id="sumcapture"></a>
## Scopa (`sumcapture`, スコパ, "World Games")

- 40 cards: 4 suits × 1–10. 4 on the table, 3 in each hand; when all hands are empty, 3 more each until the deck is used
- The current player plays a card. If the table has a card of the same number, it must take one of those (not a sum). Otherwise it may take a group summing to the number. A card that can take must take; otherwise it stays on the table
- Taking leaves the table empty: a "scopa", 1 point (not on the very last card of a deal)
- End of a deal: cards left on the table go to the last player to take. 1 point each for most cards, most ★ cards (★ are the coins), the ★7 (settebello) and best primiera (best card per suit: 7=21, 6=18, 1=16, 5=15, 4=14, 3=13, 2=12, 8–10=10; a missing suit gives 0); ties give no point. Plus scopas
- Deal again (the first player moves one seat each deal) until someone has 11+ and the unique lead, or after 5 deals. Highest total wins
- Screen: last move (right after a new deal, the points each player got), the table (fixed height), "Take" / "Put on table" (only the allowed one is enabled), your hand. Chips show cards taken and scopas
- Auto-player (tests only): prefers a scopa, the ★7, then the most cards and ★ cards. Otherwise places its lowest card (never the ★7)

<a id="cheat"></a>
## Doubt (`cheat`, ダウト, "Classic")

- 3–4 players. 52 cards (4 suits × 1–13), all dealt. The number to play goes 1, 2, … 13, 1, …
- The current player plays 1–4 cards face down as the current number (they may be other numbers)
- Everyone else answers at once (`getActors`), "ダウト!" or "Pass". If anyone said ダウト, the cards are revealed: if even one differs, the player takes the whole pile; if all are true, the caller takes it (with several callers, the one nearest after the player in seat order). If all pass, the pile stays
- Next is the seat after the player. Whoever plays out their hand without being caught wins. If not over after 20 plays each, fewest cards wins (ranked by hand size)
- With these classic rules the automatic players in the tests often reach the play limit (the last card has to be the exact number and is usually doubted); the limit keeps a game from running too long
- Screen: the number to play, "Play n as「x」". While answering, chips show who is still thinking
- Auto-player (tests only): plays all its true cards of the number; with none, one card far from the upcoming numbers (a lie). Says ダウト when its own cards plus the claim make 5 or more, or on a last card (80%); otherwise sometimes depending on count

<a id="babanuki"></a>
## Old Maid (`babanuki`)

- ババ抜き. 52 cards + 1 joker, all dealt (seeded). Pairs of the same number are discarded automatically, at the deal and whenever one forms
- On your turn draw one card face down from the previous active player (the one before you in turn order). Then the turn goes to the next active player (who draws from you)
- Hands are kept in random order (a drawn card is inserted at a seeded random place), so the face-down row shows nothing. A hand never holds more than 14 cards (one per number plus the joker)
- Empty hand = out; finishing order is the ranking. Whoever holds the joker last loses (last place)
- Screen: the hand you draw from is a fixed area of face-down small cards (2 rows of 7); your hand face up, sorted by number. The message tells the drawer which card they got and the drawn-from player which card they lost
- Auto-player (tests only): a random card

<a id="pageone"></a>
## Page One (`pageone`)

- ページワン, the Japanese trick-style shedding game. 52 cards, 7 each; the rest is the stock (seeded)
- The lead plays any card. The others in turn play one card of the lead's suit; without one, draw one at a time from the stock until you can ("Draw" is only allowed then). If the stock is empty the played cards are shuffled into a new stock (seeded); if there is nothing to draw at all, any card may be played (it can't win)
- When everyone has played once, the highest card of the lead's suit (2 < 3 < … < 13 < 1) wins and leads next. The played cards are discarded
- A play that leaves you with 1 card must be made with the "Page One!" button; with the plain "Play" button you draw 5 penalty cards. Both buttons are always shown
- First to empty their hand wins at once; the others are ranked by fewest cards
- Auto-player (tests only): leads low, follows high half the time, says "Page One!" 90 % of the time

<a id="blackjack"></a>
## Blackjack (`blackjack`)

- Everyone plays at once against the dealer (the computer). 5 hands; a fresh 52-card deck each hand (seeded), shared by everyone
- Two cards each; the dealer shows one of two. 11–13 count 10, 1 counts 11 unless that busts. "Hit" draws, "Stand" stops; reaching 21 or busting stops automatically
- When everyone has stopped, the dealer draws to 17 or more (not if everyone busted). Win +2, blackjack (21 with the first two) +3, push 0, lose −2. Dealer blackjack beats everything but a player blackjack
- After each hand everyone presses "Next" (results stay on screen until then). Highest total after 5 hands wins
- Screen: dealer's cards on the table, your cards below, chips show each player's total and state. Cards are small and overlap, so rows keep their size
- Auto-player (tests only): hits below 17 (below 12 when the dealer shows 2–6)

<a id="rummy"></a>
## Seven Bridge (`rummy`, セブンブリッジ, "Classic")

- 52 cards, 7-card hands. On your turn, draw one card from the deck or the discard pile (top)
- Melds: 3+ of the same number, 3+ consecutive numbers of the same suit (12-13-1 counts; 13-1-2 doesn't), or any number of 7s (even one). Lay down any number of melds
- After laying down at least one meld, you may add single cards to anyone's melds (select a card, tap a meld). A meld of 7s also takes the 6 or 8 of the same suit (and then grows as a run)
- Screen: each player's melds are a row of fixed-width buttons, written short so adding cards never widens them: a run as its suit and both ends (`♣6〜9`, `♣12〜1`), same numbers as number × count (`7×3`; a single 7 is `7`)
- Discard one card to end the turn (not the card just drawn from the discard pile)
- Pon: after a discard, players holding 2 of that number answer at once (`getActors`) "Pon" or "No". The nearest after the discarder takes it, lays the three down, and continues with a meld/discard; play continues from them
- First to empty their hand wins. If the deck runs out the game ends. Others rank by points left in hand (1–10 face value, 11–13 count 10)
- Auto-player (tests only): always pons. Draws from the discard pile if it completes a meld. Lays down melds, then lays off cards. Discards the card least connected to others (higher on ties)

<a id="cakecut"></a>
## Cake Split (`cakecut`)

- Cards: 4 suits × 1–12 (shuffled by seed). The cutter rotates each round; everyone cuts twice
- The cutter turns up (players + 2) cards and splits them into as many piles as there are players (empty piles allowed)
- Starting from the player after the cutter, everyone takes one pile in turn. The cutter gets the last pile left
- Score = sum of the numbers taken, plus +8 for each suit to the player with the most cards of it (no bonus on a tie)
- Screen: when cutting, tap a card and then a pile to put it there, then "Cut like this". When choosing, tap a pile. Chips show each player's count per suit
- Auto-player (tests only): cuts so the piles are as equal as possible by its own value; takes the pile worth most to it (bonus counted a little lighter)

<a id="rowcards"></a>
## Row Cards (`rowcards`)

- Pick-at-once (`roundsRules`). Number cards 1–60, shuffled by the seed: 4 start the 4 rows, 8 go to each player
- Everyone plays one card at once. Cards are placed from lowest to highest: each goes after the row whose last card is the highest one below it. The 6th card in a row takes the 5 cards (penalty) and starts the row anew. A card lower than every row's end takes the row with the fewest penalty points (first such row on a tie)
- Penalty per card: 1; multiples of 5: 2; multiples of 10: 3; 11, 22, 33, 44: 5; 55: 7. Lowest penalty total after 8 rounds wins
- Screen: the 4 rows with 5 slots each (cards just placed are outlined); cards show their number and penalty dots
- Auto-player (tests only): plays the card that takes the least penalty and follows a row closely

<a id="sushi"></a>
## Conveyor Sushi (`sushi`)

- Pick-at-once (`roundsRules`). A deck of 88 cards (egg 8, salmon 10, tuna 6, shrimp 14, salmon roe 14, rolls ×1 6 / ×2 12 / ×3 8, pudding 10), shuffled by the seed. 3 dishes; each dish deals a new hand (2 players 10, 3 players 9, 4 players 7 cards)
- Everyone takes one card from their hand onto their plate at once, then the rest of every hand passes to the next seat. When hands run out the dish is scored
- Egg 1, salmon 2, tuna 3; shrimp 5 per pair; salmon roe 10 per three. Rolls: most roll icons on the plate 6 (ties split, rounded down), second 3 (3+ players, only without a tie for first). Pudding is kept to the end: after dish 3 the most gets +6, and with 3+ players the fewest gets −6 (not when everyone has the same)
- Screen: everyone's plate this dish (fixed slots), your own hand on a wooden tray; the buttons are the kinds in your hand. Pictures are original SVG (`src/games/sushi/art.tsx`)
- Auto-player (tests only): favors high points and completing sets

<a id="poker"></a>
## Poker (`poker`, ポーカー, "Classic")

- Five-card draw with chips, 2–4 players. Everyone starts with 20 chips; 6 hands. Each hand: ante 1, deal 5 (seeded), first betting round, everyone exchanges 0–5 cards at once, second betting round, showdown
- Betting goes round the table (the first bettor moves one seat each hand): check, bet 2, call, raise +2 (at most 2 raises per round) or fold. A round ends when everyone still in has acted since the last bet/raise and put in the same amount
- No side pots: bets in a hand never go above what the shortest stack still in the hand can pay
- Showdown: the best hand among those still in takes the pot (ties split, the odd chip to the first winner); if everyone else folds, the last one takes it without showing. Everyone presses "次へ" to deal the next hand. Players without chips sit out
- Hands (low to high): high card, one pair, two pair, three of a kind, straight (A-2-3-4-5 counts), flush, full house, four of a kind, straight flush. 1 (A) is the highest rank
- Ends after 6 hands or when only one player has chips; most chips wins
- Screen: the pot and the other players' 5 cards (face down until the showdown, then their hand name), your hand with its name, and the buttons for the current step
- Auto-player (tests only): bets and raises by hand strength (with some noise), keeps pairs and better when exchanging

<a id="quickshed"></a>
## Quick Shed (`quickshed`, 早出し)

- Real-time, 2–4 players, no turns. Two piles in the middle; each player has 4 face-up cards and their own stock (52 cards: 12 set aside for the piles and the spare stack, the rest split evenly)
- Play one of your face-up cards onto a pile whose top is one higher or lower (13 and 1 connect); then your empty slot refills from your stock. The action names the pile top it was aimed at (`{ type: "play", card, pile, top }`), so if someone else changed that pile first the play is rejected (first come wins)
- Whenever nobody can play, two new pile cards are turned from the spare stack (automatically, as part of the rules). If the spare stack runs out, the game ends
- First to play out all their cards wins; otherwise fewest cards left
- Screen: the others' face-up cards small at the top, the two big piles, your 4 cards below. Tap a card: if it fits only one pile it goes there, otherwise tap the pile
- Auto-player (tests only): plays a random playable card

<a id="onecard"></a>
## Secret Card (`onecard`, ひみつの1枚)

- 2–4 players. A 16-card deck: 1 detective ×5, 2 spyglass ×2, 3 compare ×2, 4 charm ×2, 5 whirlwind ×2, 6 swap ×1, 7 wand ×1, 8 treasure chest ×1 (original names and pictures in `src/games/onecard/art.tsx`)
- Each round: one card is set aside face down (with 2 players also 3 face up), everyone gets 1 card. On your turn draw 1 and play 1 of your 2:
  - 1: pick another player and guess their card (2–8); if right, they are out
  - 2: look at another player's card (only you see the number)
  - 3: compare cards with another player (only the two of you see them); the lower is out
  - 4: you are protected until your next turn (can't be picked)
  - 5: pick anyone (yourself too): they discard their card and draw a new one (the set-aside card if the deck is empty); discarding the 8 puts them out
  - 6: swap cards with another player
  - 7: no effect, but must be played if your other card is 5 or 6
  - 8: playing or discarding it puts you out
- If every other player is protected the card is played without effect. The round ends when one player is left, or when the deck is empty (highest card wins; a tie goes to the higher discard total, still tied both win). The winner starts the next round; everyone presses "次へ" between rounds
- First to 3 round wins (4 players: 2) wins the game
- Auto-player (tests only): plays the lower card more often, never the 8 by choice, guesses among cards not yet seen
