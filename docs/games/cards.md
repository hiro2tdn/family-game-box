# Card Shedding spec

Play cards matching color or number and be first to empty your hand (2–4 players). Shared spec: [../spec.md](../spec.md).

- Module: `src/games/cards/` (id: `cards`)
- Test: `tests/cards.test.ts`

## 1. Rules

- Cards: 4 colors (red, blue, yellow, green) × 1–9, two each (72), plus 4 "any" cards. Shuffled by the seed (shared `shuffled`)
- Deal 7 each. Flip one card from the deck to the pile (not an "any" card)
- On your turn, play one card matching the "current color" or the number of the top card. "Any" cards can always be played, and the player picks the next color
- If you can't (or don't want to) play, draw one card from the deck and the turn passes
- When the deck runs out, shuffle the pile (except the top card) into a new deck. If still nothing can be drawn, pass. If everyone passes in a row, the game ends (ranked by fewest cards)
- First to play out their whole hand wins
- No start options
- Your hand is shown only on your own screen (others show only a card count; it's family play, so the network data itself isn't hidden)

## Players and CPU

- 2–4 seats (`seats: { min: 2, max: 4 }`); 1–4 people in the room can play. The "CPU" field in game select sets how many CPU join (platform feature; [../spec/module.md](../spec/module.md) 2.1, [../spec/flow.md](../spec/flow.md) 2.4)
- Turn order (seats) is randomized at start; play goes from seat 0
- Player names are used as seat names (`usesNames`). Unnamed and CPU seats use the seat color name: seat 0 "Orange", 1 "Blue", 2 "Pink", 3 "Green"
- Other players' chips in one row above the board, your area (turn guide, score, resign) below it: shared `PlayerPanel`
- Resigning is handled by the platform (the number on chips and your area is the hand size)

## 2. Data

- State: seed, deck, hand per seat, pile, current color, turn, reshuffle count, consecutive passes, last action, winning seat, whether it ended because nothing could be drawn
- Actions: `{ type: "play", card, suit? }` (an "any" card needs suit) and `{ type: "draw" }`

## 3. Screen

- Green table with the deck ("Draw" on your turn), the top pile card, the current color, and a line about the last action
- Your hand at the bottom (sorted by color and number). Playable cards rise slightly; tap to play. For an "any" card, choose a color first ("Cancel" goes back)

## 4. CPU

- If it has a playable ordinary card, play one of the color it holds most
- Otherwise play an "any" card and choose the color it holds most
- If it can't play, draw one
