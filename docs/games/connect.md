# Connect 4 spec

Drop pieces from the top and line up 4 (2–4 players). Shared spec: [../spec.md](../spec.md).

- Module: `src/games/connect/` (id: `connect`)
- Test: `tests/connect.test.ts`

## 1. Rules

- Board: 7 columns × 8 rows (portrait). Pieces stack from the bottom
- On your turn, choose a column and drop one piece. Full columns can't be chosen
- The very first piece of the game can't go in the center column (opening in the center is the strongest first move, so this offsets the first player's advantage)
- Whoever lines up 4 of their pieces vertically, horizontally or diagonally wins
- If the board fills with no line, it's a draw
- No start options

## Players and CPU

- 2–4 seats (`seats: { min: 2, max: 4 }`); 1–4 people in the room can play. The "CPU" field in game select sets how many CPU join (platform feature; [../spec/module.md](../spec/module.md) 2.1, [../spec/flow.md](../spec/flow.md) 2.4)
- Turn order (seats) is randomized at start; play goes from seat 0
- Player names are used as seat names (`usesNames`). Unnamed and CPU seats use the seat color name: seat 0 "Orange", 1 "Blue", 2 "Pink", 3 "Green"
- Other players' chips in one row above the board, your area (turn guide, score, resign) below it: shared `PlayerPanel`
- Resigning is handled by the platform

## 2. Data

- State: owner seat per cell, turn, last placed cell, end (winning seat and the lined-up cells; -1 for a draw)
- Action: `{ type: "drop", col }` only

## 3. Screen

- Navy board with round holes. Pieces in seat colors; a placed piece falls from the top. The winning 4 glow with a white rim
- Tapping anywhere in a column drops into that column

## 4. CPU

1. Drop where it can win
2. Block a column where another player could win next (next player first)
3. Avoid columns where dropping lets another player win on top of it
4. Otherwise a column near the center that extends its own (and others') lines, with slight seeded variation
