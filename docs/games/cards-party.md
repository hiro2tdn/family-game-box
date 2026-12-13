# Card games spec

Spec for the 2–4 player "cards" category; Go Fish and Card Golf are in the "Classic" category (Card Shedding: [cards.md](cards.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

- Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. Turn order is randomized at the start
- Cheat, Climbing, Auction, Color Collecting and Pass and Pick are for 3–4 people since with 2 there's no interplay (`partyRules(3)`; pick-at-once games `minSeats: 3`)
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
## Trick Taking (`tricks`)

- Cards: 4 suits × 1–10. Deal 8 each
- Each trick, players play one card in turn order. The leader plays anything; others must follow the led suit if they can
- Highest card of the led suit wins, but "star" is trump and beats every suit. The winner leads the next trick
- 8 tricks. Most tricks wins. The screen shows cards in the current trick (or the previous trick and its winner)
- Auto-player (tests only): when leading, a high non-trump card. Otherwise the weakest card that wins, or the weakest card if it can't win

<a id="sevens"></a>
## Sevens (`sevens`)

- Cards: 4 suits × 1–13. The 7s start on the table; the rest are dealt
- The current player plays one card extending a row on the table (the adjacent number). Pass if none. Passing while able to play is allowed up to 3 times per player
- First to empty their hand wins; others ranked by cards left
- Screen: a row of 1–13 per suit; played cards are marked
- Auto-player (tests only): plays toward directions where it holds the next cards first. If playing doesn't help it, passes 30% of the time (if passes remain)

<a id="climb"></a>
## Climbing (`climb`)

- Cards: 4 suits × 1–13 (higher is stronger). Deal 10 each
- On an empty table, play 1–4 cards of the same number. Otherwise play the same count of a higher number, or pass
- When everyone but the last player passes, the table clears and that player leads freely
- First to empty their hand wins; others ranked by cards left
- Screen: tap cards to select (selecting a different number restarts the selection), "Play", "Pass"
- Auto-player (tests only): on an empty table plays all of its lowest number. Otherwise the lowest number it can play without breaking a group (may break groups at 11+). Else pass

<a id="cardgolf"></a>
## Card Golf (`cardgolf`)

- Cards: 4 suits × 1–13. Each player lays 6 cards face down (2 rows × 3 columns) and starts with 2 face up. A card's number is its points, 13 is 0. A column whose top and bottom match scores 0
- The current player draws from the deck or the discard pile, then swaps it with one of their cards (the swapped card goes face up to the discard pile). A card drawn from the deck may instead be discarded and one face-down card turned up
- When someone's 6 cards are all face up, everyone else gets one more turn (also ends after 12 turns each). All cards are revealed; lowest total wins
- When the deck runs out, the discard pile (except its top) becomes the deck
- Screen: others' 6 cards small on top, deck / discard / drawn card in the middle, your 6 cards at the bottom
- Auto-player (tests only): counts face-down cards as 6 and swaps where the resulting points are lowest. Draws from the discard pile if it improves by 3 or more

<a id="sumcapture"></a>
## Sum Capture (`sumcapture`)

- Cards: 4 suits × 1–10. 4 on the table, 3 in each hand
- The current player plays a card and takes table cards with the same number, or several summing to it (the played card is also theirs). If nothing is taken, it stays on the table
- Taking leaves the table empty: a "sweep" worth 3 points
- When all hands are empty, deal 3 each. Ends when the deck is also empty. Cards left on the table go to the last player to take
- Score = cards taken + sweeps × 3. Highest wins
- Auto-player (tests only): the move taking the most cards (sweeps valued highly). Otherwise places its lowest card

<a id="cheat"></a>
## Cheat (`cheat`)

- Cards: 4 suits × 1–7. Deal all. The called number starts at 1; after each play it is the number after the one just claimed (after 7 comes 1)
- The current player chooses to claim the called number, one less or one more (1's "one less" is 7), and plays 1–4 cards face down as that number (they may be other numbers). The next player says "Liar!" or "Believe"
- Why the choice and the 1–7 deck: with a fixed number and 1–10, a hand rarely ran out (the last card has to match exactly, and it is always doubted), so about 85% of games ended at the play limit. With them, about 90% (3 players) to 98% (4 players) end by someone emptying their hand
- On "Liar!" the cards are revealed: if even one differs, the player takes the whole pile; if all are true, the caller takes it. On "Believe" the pile stays
- The decider plays next. Whoever plays out their hand without being caught wins. If not over after 15 plays each, fewest cards wins (ranked by hand size)
- Screen: three buttons choose the number to claim (the called one is preselected), then "Play n as「x」"
- Auto-player (tests only): claims the allowed number it holds most of and plays all those true cards; with none, one card far from the upcoming numbers as the called number (a lie). Calls "Liar!" when its own cards plus the claim make 5 or more, or on a last card (80%); otherwise sometimes depending on count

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
## Rummy (`rummy`)

- 7-card hands. On your turn, draw one card from the deck or the discard pile (top)
- If you have a meld (3+ of the same number, or 3+ consecutive numbers of the same suit), you may lay it down (any number of melds)
- Discard one card to end the turn (you can't discard the card just drawn from the discard pile). First to empty their hand wins. If the deck runs out, fewest cards wins
- Auto-player (tests only): draws from the discard pile if it completes a meld. Lays down melds it has. Discards the card least connected to others (higher on ties)

<a id="cakecut"></a>
## Cake Split (`cakecut`)

- Cards: 4 suits × 1–12 (shuffled by seed). The cutter rotates each round; everyone cuts twice
- The cutter turns up (players + 2) cards and splits them into as many piles as there are players (empty piles allowed)
- Starting from the player after the cutter, everyone takes one pile in turn. The cutter gets the last pile left
- Score = sum of the numbers taken, plus +8 for each suit to the player with the most cards of it (no bonus on a tie)
- Screen: when cutting, tap a card and then a pile to put it there, then "Cut like this". When choosing, tap a pile. Chips show each player's count per suit
- Auto-player (tests only): cuts so the piles are as equal as possible by its own value; takes the pile worth most to it (bonus counted a little lighter)
