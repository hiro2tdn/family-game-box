# Dog & Cat Sugoroku spec

A race moving along squares by rolling a die (2–4 players). Shared spec: [../spec.md](../spec.md).

- Module: `src/games/sugoroku/` (id: `sugoroku`)
- Test: `tests/sugoroku.test.ts`

## 1. Rules

- Course start option: short (24 squares, 4 wide × 6 high; default) or long (40 squares, 5 × 8). Start at the bottom left, zigzagging up row by row; the goal is on the top row (Mugio waits there)
- On your turn press "Roll" and move by the number rolled. Rolls are determined by the game seed and the roll index (shared `dieRoll`)
- Reaching the goal counts even without an exact roll. First to arrive wins
- To offset the first roller's advantage, later seats start a little ahead (2 players: squares 0, 2; 3: 0, 1, 2; 4: 0, 1, 2, 3)
- Special squares (only when you stop on them; specials at the square you are moved to are not applied)
  - "Forward 2", "Forward 3": move further
  - "Back 2", "Back 3": move back (never before the start)
  - "Skip a turn": your next turn is skipped
  - "Roll again": roll once more right away
- Special square positions are decided by the seed (differ each game): about 1/5 of the squares, none near the start or goal, none adjacent to each other
- The result details are ordered by fewest squares left to the goal

## Players and CPU

- 2–4 seats (`seats: { min: 2, max: 4 }`); 1–4 people in the room can play. The "CPU" field in game select sets how many CPU join (platform feature; [../spec/module.md](../spec/module.md) 2.1, [../spec/flow.md](../spec/flow.md) 2.4)
- Turn order (seats) is randomized at start; play goes from seat 0
- Player names are used as seat names (`usesNames`). Unnamed and CPU seats use the seat color name: seat 0 "Orange", 1 "Blue", 2 "Pink", 3 "Green"
- Other players' chips in one row above the board, your area (turn guide, score, resign) below it: shared `PlayerPanel`
- Resigning is handled by the platform
- The CPU only rolls

## 2. Data

- Start options: `{ course: "short" | "long" }`
- State: layout (cols, rows), square count, special per square, seed, roll count, square per seat, skip per seat, turn, last result (roll, from/to, special, skipped player), finished seat
- Action: `{ type: "roll" }` only

## 3. Screen

- Squares zigzag across a lawn. Special squares are marked by color and text ("Forward 2" etc.)
- Pieces are seat-color circles with the first character of the seat name, slightly offset when sharing a square, sliding when they move
- Below the board: the shared die picture (`Die`), a line about the last result, and the "Roll" button
