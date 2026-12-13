# Card games spec

Spec for the 2–4 player "cards" category; Go Fish, Card Golf, Sevens, Daifugo, Doubt, Hearts, Scopa and Seven Bridge are in the "Classic" category (Card Shedding: [cards.md](cards.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

- Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. Turn order is randomized at the start
- Doubt, Daifugo, Hearts, Auction, Color Collecting and Pass and Pick are for 3–4 people since with 2 there's no interplay (`partyRules(3)`; pick-at-once games `minSeats: 3`)
- Cards come from the shared tools (`src/platform/kit/cards.ts`): 4 suits (star, drop, flower, leaf, each with its color) × numbers. Decks are shuffled by seed
- Card pictures are the shared `PlayingCard`/`CardRow` (a hand is sized to the screen width: up to 5 cards in one row, 6+ in two rows, each card as wide as one row allows up to a maximum; 17+ shown small and slightly overlapped). Only your own hand is shown face up
- The screen uses the shared `GameFrame`. Other players' chips show notes like hand size

<a id="gofish"></a>
## Go Fish (`gofish`)

- Cards: 4 suits × 1–10. Deal 5 each (7 with 2 players)
- The current player picks someone to ask and a number in their own hand. If that player has any, you get all of them and go again. If not, draw one from the deck; if it's the asked number, go again
- 4 of a number make a set (removed into your sets). A player with an empty hand draws one (skips if the deck is empty)
- Ends when all 10 sets are made. Most sets wins
- Auto-player (tests only): 75% of the time asks for a number another player asked for earlier (they hold it). Otherwise a number it holds most of, to a random player

<a id="tricks"></a>
## Hearts (`tricks`, ハーツ, "Classic")

- 3–4 players. 52 cards all dealt (3 players: the ●2 is removed, 17 each). ✿ is the heart suit; the ♣12 stands for the queen of spades
- After each deal everyone picks 3 cards at once (`getActors`) and passes them: 1st deal to the next seat ("left"), 2nd to the seat before (4 players: across), 3rd 4 players to the right / 3 players no passing
- Whoever holds the ★2 leads it. Players must follow the led suit if they can. Highest card of the led suit wins the trick (2 lowest, then 3 … 13, 1 highest) and leads next
- Hearts can't be led until a heart has been played (unless only hearts are left). On the first trick of a deal, point cards can't be played unless there is no other choice
- Points: each heart 1, ♣12 13. Shooting the moon (all 26 in one deal): that player 0, everyone else 26
- 3 deals. Lowest total wins. Chips show the total including the current deal; while passing they show who has chosen
- Screen: deal number and whether hearts are broken, the current (or previous) trick, a "pass" button (space always kept), your hand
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

- Cards: 4 suits × 1–13. Each player lays 6 cards face down (2 rows × 3 columns) and starts with 2 face up. A card's number is its points, 13 is 0. A column whose top and bottom match scores 0
- The current player draws from the deck or the discard pile, then swaps it with one of their cards (the swapped card goes face up to the discard pile). A card drawn from the deck may instead be discarded and one face-down card turned up
- When someone's 6 cards are all face up, everyone else gets one more turn (also ends after 12 turns each). All cards are revealed; lowest total wins
- When the deck runs out, the discard pile (except its top) becomes the deck
- Screen: others' 6 cards small on top, deck / discard / drawn card in the middle, your 6 cards at the bottom
- Auto-player (tests only): counts face-down cards as 6 and swaps where the resulting points are lowest. Draws from the discard pile if it improves by 3 or more

<a id="sumcapture"></a>
## Scopa (`sumcapture`, スコパ, "Classic")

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

<a id="draft"></a>
## Pass and Pick (`draft`)

- Everyone picks at once. Each player holds 6 cards (apple, star, cake, flower pictures; seeded). Each round take one and pass the rest to the neighbor (next seat number)
- Points: 2 apples 5 / 1 star 2 / 3 cakes 10 / flowers: 6 to whoever has the most (3 each on a tie). Counted as soon as collected (the increase is that round's points)
- 6 rounds; most points wins
- Auto-player (tests only): the card that raises its score most; slightly favors sets in progress

<a id="auction"></a>
## Auction (`auction`)

- Everyone picks at once. Each player has 15 coins. Treasures (8 of them: 1–7 and 9 points; order by seed) appear one at a time, and everyone simultaneously picks how many coins to bid (0–8, up to what they have)
- The highest bidder gets the treasure and pays. If two or more tie for highest (or all bid 0), nobody gets it or pays
- At the end, every 2 remaining coins are worth 1 point. Highest total wins
- Auto-player (tests only): about 80% of the treasure's value (with some spread)

<a id="colors"></a>
## Color Collecting (`colors`)

- The deck has 8 cards each of 5 colors plus 5 ★ (seeded shuffle). The table has one row per player (up to 3 cards per row)
- On your turn "Flip" or "Take a row". A flipped card goes onto any untaken row. Taking a row gives you its cards and you sit out the rest of that round
- When everyone has taken a row, the next round starts (rows empty; the last taker starts). If you can't flip and no row can be taken, remaining players take an empty row
- Points: your 2 most collected colors score 1, 3, 6, 10, 15, 21 by count (up to 6 cards). Other colors −1 per card. ★ 2 each. Ends in the round the deck runs out
- Screen: your collected cards are shown as a count per color (one small card and "×n" for each of the 5 colors and ★), so the panel never grows
- Auto-player (tests only): takes a row (2+ cards) that raises its score well. Places flipped cards on rows that raise its score

<a id="rummy"></a>
## Seven Bridge (`rummy`, セブンブリッジ, "Classic")

- 52 cards, 7-card hands. On your turn, draw one card from the deck or the discard pile (top)
- Melds: 3+ of the same number, 3+ consecutive numbers of the same suit (12-13-1 counts; 13-1-2 doesn't), or any number of 7s (even one). Lay down any number of melds
- After laying down at least one meld, you may add single cards to anyone's melds (select a card, tap a meld). A meld of 7s also takes the 6 or 8 of the same suit (and then grows as a run)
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
