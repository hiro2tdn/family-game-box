# Paint Territory spec

Pick colors to expand your territory (2–4 players). Shared spec: [../spec.md](../spec.md).

- Module: `src/games/paint/` (id: `paint`)
- Test: `tests/paint.test.ts`

## 1. Rules

- The board is a grid of colored cells. Size start option: small (7 × 9), medium (9 × 12; default), large (11 × 15), all portrait
- 6 colors (red, yellow, yellow-green, light blue, purple, brown). Cell colors are decided by the seed
- Everyone starts in a corner (seat 0 bottom left, 1 top right, 2 top left, 3 bottom right). Start cells all have different colors. From the beginning, same-colored cells connected to the start belong to that territory
- On your turn pick one of the 6 colors. Your territory becomes that color, and unowned cells of that color adjacent to it join (as far as they connect)
- You can't pick your own current color or another player's current color. Others' territory can't be taken
- End: when no unowned cells remain, when nobody can catch the leader (even taking all remaining cells), or when "players × 3" turns in a row expand nobody's territory
- Most territory cells wins (shared `rankResult`). With 2 players, the second player gets bonus cells (about 1/30 of the board: small 2, medium 4, large 6) added to their count (and to the "can anyone catch up" check), to offset the first player's advantage

## Players and CPU

- 2–4 seats (`seats: { min: 2, max: 4 }`); 1–4 people in the room can play. The "CPU" field in game select sets how many CPU join (platform feature; [../spec/module.md](../spec/module.md) 2.1, [../spec/flow.md](../spec/flow.md) 2.4)
- Turn order (seats) is randomized at start; play goes from seat 0
- Player names are used as seat names (`usesNames`). Unnamed and CPU seats use the seat color name: seat 0 "Orange", 1 "Blue", 2 "Pink", 3 "Green"
- Other players' chips in one row above the board, your area (turn guide, score, resign) below it: shared `PlayerPanel`
- Resigning is handled by the platform

## 2. Data

- Start options: `{ size: "small" | "medium" | "large" }`
- State: layout (cols, rows), color per cell, owner per cell, current color per seat, start cell per seat, turn, consecutive non-expanding turns, last action, ended
- Action: `{ type: "paint", color }` only

## 3. Screen

- Territory cells get a white stripe overlay, with navy lines at territory borders. Start cells show a seat-color circle with the first character of the seat name
- 6 color buttons below the board. Choosable colors show how many cells that color would add. Buttons for other players' current colors show that player's seat-color circle and initial and are disabled

## 4. CPU

- The color that expands the most. On ties, the color most common next to its territory; then by seed
