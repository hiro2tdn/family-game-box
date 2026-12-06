# Dice Combos spec

Make combinations with 5 dice and compete on points (2–4 players). Shared spec: [../spec.md](../spec.md).

- Module: `src/games/yacht/` (id: `yacht`)
- Test: `tests/yacht.test.ts`

## 1. Rules

- On your turn roll 5 dice, up to 3 times per turn: first all, then choose dice to keep and reroll the rest. Values come from the shared `dieRoll` (seed and number of dice rolled so far)
- After rolling, choose one unused category and score it (0 if it doesn't fit). Then the next player
- Categories (12):
  - Ones–Sixes: sum of that face
  - Choice: sum of all dice
  - Four of a kind: if 4+ are the same, sum of all dice
  - Full house: three of one and two of another (five of a kind counts), sum of all dice
  - Small straight: 4 in a row scores 15
  - Large straight: 5 in a row scores 30
  - Yacht (five of a kind): 50
- Bonus 35 if Ones–Sixes total 63 or more
- Ends when everyone's sheet is full. Highest total wins (shared `rankResult`)
- No start options

## Players and CPU

- 2–4 seats (`seats: { min: 2, max: 4 }`); 1–4 people in the room can play. The "CPU" field in game select sets how many CPU join (platform feature; [../spec/module.md](../spec/module.md) 2.1, [../spec/flow.md](../spec/flow.md) 2.4)
- Turn order (seats) is randomized at start; play goes from seat 0
- Player names are used as seat names (`usesNames`). Unnamed and CPU seats use the seat color name: seat 0 "Orange", 1 "Blue", 2 "Pink", 3 "Green"
- Other players' chips in one row above the board, your area (turn guide, score, resign) below it: shared `PlayerPanel`
- Resigning is handled by the platform (the number on chips and your area is the total score)

## 2. Data

- State: seed, dice rolled so far, current dice, rolls left this turn, score sheet (seat × category), turn, last action
- Actions: `{ type: "roll", hold? }` (dice with hold[i] true are kept) and `{ type: "score", cat }`

## 3. Screen

- Score sheet in the middle (categories × players; your column on the left). The current player's column has a line under its header. The bonus row shows "current total/63" until reached
- After you roll, empty cells in your column faintly show the score you'd get; one tap scores that category. On others' turns, their possible scores are shown faintly
- 5 dice at the bottom (shared `Die`) and "Roll (N left)". Tap a die to "keep" it (yellow)

## 4. CPU

- Roll if it hasn't yet
- If it has a good combination (always when no rolls are left), score the best category. The upper six are judged against "three of a kind"
- Otherwise keep a 4-run if it has one, else the most common face, and reroll
