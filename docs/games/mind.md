# Mind games spec

Spec for 2–4 player mind games (in game select mostly "Mind Games"; see [README.md](README.md) for each game's category). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

Most games here use the "everyone picks at once" style (`roundsRules`): each round everyone picks one thing simultaneously, and points are decided once all have picked.
Others' picks are hidden until everyone has picked. The previous round's result (who picked what, how many points) is shown at the top.
Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. However, Share or Steal? and Ladder Lottery are for 3–4 people since with 2 there's no mind game (`minSeats: 3`, `partyRules(3)`).

<a id="yubisuma"></a>
## Thumbs Up Call (`yubisuma`)

- Not `roundsRules`, but the same "everyone at once" feel (own rules with `getActors`; hidden until everyone has shown). The classic "Isse-no!" finger game
- Everyone has 2 hands. Each round everyone simultaneously chooses how many thumbs to raise (0 up to the number of hands they still have). The caller (rotating one seat each round) also calls the total number of raised thumbs (0 to the sum of everyone's remaining hands)
- If the total equals the call, the caller lowers one hand (can raise one fewer thumb from then on)
- Whoever lowers both hands wins. To keep the number of calls equal, the game ends only at the end of a cycle (when everyone has called the same number of times); everyone who lowered both hands in that cycle wins. After 15 cycles with no one done, ranking is by hands lowered
- Screen: the previous round's thumbs for each seat (hand pictures; lowered hands dashed), the caller marked; below, the thumb count buttons, the call buttons (shown only to the caller; space always kept) and "Isse-no!"
- Auto-player (tests only): random thumbs; as caller, calls its own thumbs plus about half of the others' hands

<a id="rpscards"></a>
## Rock-Paper-Scissors Cards (`rpscards`)

- Everyone has 3 cards each of rock, scissors and paper. Everyone's remaining cards are always shown (a table: seat × hand)
- 9 rounds; each round a prize appears (★1, 1, 1, 2, 2, 2, 3, 3, 3; order by seed). Everyone plays one card at once
- If exactly 2 different hands were played, everyone who played the winning hand gets the prize. Otherwise (all the same, or all 3 hands) it's a tie and the prize is added to the next one; a tie in the last round goes to nobody
- Used cards don't come back, so counting the others' remaining cards matters (the last rounds can be read exactly with 2 players)
- Most ★ wins
- Auto-player (tests only): from the others' remaining cards, the hand most likely to win (slightly prefers hands it has more of; some randomness)

<a id="trust"></a>
## Share or Steal? (`trust`)

- Everyone simultaneously picks "share" or "steal"
- All share: everyone 3 points. Exactly one stealer: they get 6, others 0. Two or more stealers: stealers −1, sharers 1
- 8 rounds; most points wins
- Auto-player (tests only): usually shares; more likely to steal if someone stole last round

<a id="bingo"></a>
## Pick Bingo (`bingo`)

- Everyone picks at once. Each player has a different card (4×4; 16 of 1–25, by seed). Others' cards are shown small
- Each round pick a number not yet called; it opens on everyone's cards
- 1 point per completed line (vertical, horizontal, diagonal). 6 rounds; most points wins
- Auto-player (tests only): numbers on its card that are close to completing a line; slightly avoids numbers on others' cards

<a id="silent"></a>
## Silent Line-up (`silent`)

- Cooperative: everyone is one team. Humans only, 2–4 people in the room (no CPU; no `seats`, `minPlayers: 2`; `cpuAction` is for tests). No resigning
- 5 rounds. Each round cards 1–100 are dealt (seeded): cards per person by round — 2 players 2, 3, 4, 5, 6; 3 players 2, 3, 3, 4, 4; 4 players 1, 2, 2, 3, 3. Only your own hand is shown
- No "Ready" button (everyone already pressed it in game select). At the start of each round every screen shows the shared 3, 2, 1 (`docs/spec/module.md` 2.1.2; on that screen only; not when opened mid-round; the note shows the round and cards per person), then there are no turns: anyone may play their lowest card at any time (`getActors`: everyone with cards). No talking or signals — only timing
- If anyone holds a card lower than the one just played, it's a miss: those lower cards are shown in the message and discarded
- Played cards count as "good". After 5 rounds, the team clears (everyone wins, `winners`) with at least 80% of all cards good; otherwise nobody wins. Details show good/miss totals and each round
- Screen: round, good and miss counts, the last event (who played what, or who held which lower cards), the card on the table (large), your hand (lowest highlighted) and one big button ("Play N"; disabled during the countdown)

<a id="amida"></a>
## Ladder Lottery (`amida`)

- An amidakuji with 5 vertical lines (8 levels). Players' starts at the top (2 players: lines 2 and 4; 3: lines 1, 3, 5; 4: lines 1, 2, 4, 5), rewards at the bottom (10, 6, 3, 1, −3; order by seed)
- Take turns adding one horizontal rung each (3 per player). A rung can't connect to an adjacent rung on the same level
- Current paths are always shown. After all rungs are added, the reward you reach is your score. Most points wins
- Auto-player (tests only): the rung maximizing "own score − average of others' scores" after adding it

<a id="hoi"></a>
## Look That Way (`hoi`)

- あっち向いてホイ, everyone at once (category "Quick Tap", pick-at-once). Each round one player is the pointer, in seat order; everyone is the pointer 3 times (rounds = players × 3)
- The pointer picks up / down / left / right; everyone else picks a direction to face. The pointer scores 1 for each player facing the same way
- Highest total wins
- Auto-player (tests only): a random direction

<a id="auction"></a>
## Number Auction (`auction`, 3–4 players)

- Pick-at-once (`roundsRules`, `minSeats: 3`). Everyone holds number cards 1–15. 15 point cards (−5…−1, 1…10) are shuffled by the seed; one is shown each round
- Everyone plays one number card at once. Numbers played by more than one person cancel out. Among the rest, the highest number takes a plus card and the lowest takes a minus card. If nobody is left, the card carries over and is added to the next one (a carry on the last round is lost)
- Played cards are gone; everyone's remaining numbers are shown. Highest point total after 15 rounds wins
- Auto-player (tests only): plays a number close to the prize size

<a id="cave"></a>
## Cave Explore (`cave`, 3–4 players)

- Own rules (`defineRules`, simultaneous via `getActors`). 5 expeditions. Each expedition shuffles a cave deck (seeded): 15 gem cards (1, 2, 3, 4, 5, 5, 7, 7, 9, 11, 11, 13, 14, 15, 17) and 5 kinds of trap × 3 (rockfall, snake, fireball, spider, flood)
- A card is turned over; gem cards are split evenly between the people still inside, the remainder stays on the path. Then everyone inside picks "Go on" (進む) or "Go back" (戻る) at once (`{ type: "choose", go, expedition, step }`)
- Those who go back bank what they carry, and split the gems left on the path evenly (the remainder stays). When nobody is left inside the expedition ends; otherwise the next card is turned
- The second trap of the same kind ends the expedition: everyone still inside loses what they carry, and one card of that trap leaves the deck for the rest of the game. If the deck runs out, everyone inside banks what they carry
- Most banked gems after 5 expeditions wins. Screen: the path (last 16 cards), gems left on the path, each seat's note ("inside, carrying n" or "back"); when an expedition ends its path and reason are shown for 2.8 s
- Auto-player (tests only): goes back more often the more traps are out and the more it carries

<a id="guriko"></a>
## Glico Stairs (`guriko`)

- Category "Race" (レース). Pick-at-once (`roundsRules`), 2–4 players. Everyone picks rock, scissors or paper at once
- If exactly two kinds were played, the winners climb: rock 3 steps (グ・リ・コ), scissors and paper 6 (チ・ヨ・コ・レ・イ・ト / パ・イ・ナ・ツ・プ・ル). Otherwise it's a draw and nobody moves
- First to step 30 wins (steps past the top don't count, so two can arrive together); after 40 rounds the highest step wins
- Screen: a staircase picture with each seat's piece; the buttons show the steps for each hand
- Auto-player (tests only): almost random, slightly more scissors and paper
