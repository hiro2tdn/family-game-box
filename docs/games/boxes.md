# Boxes spec

Family Game Box's fourth game. 2–4 players take turns. Shared spec (rooms, connection, screen flow): [../spec.md](../spec.md).

- Module: `src/games/boxes/` (id: `boxes`)
- Test: `tests/boxes.test.ts`

## 1. Basic rules

- The board is a grid of dots; lines can be drawn between adjacent dots (vertical/horizontal). All boards are portrait to fit a phone. Size start option: small (3 × 4, 12 boxes), medium (4 × 6, 24 boxes), large (5 × 7, 35 boxes) (default medium)
- Players take turns drawing one undrawn line
- When a line completes all 4 sides of a box, the drawer takes it. Completing 2 boxes with one line takes both
- Taking at least one box means the same player draws again; otherwise the turn passes
- Ends when all boxes are taken. Most boxes wins
  - A single leader wins
  - Tied leaders all win (`winners`)
  - All equal is a draw
- The end reason is "box counts (24 in total)". Details (`details`) list rank, name and box count, one player per line
- Resigning is handled by the platform (with 2 the opponent wins; with 3+ everyone but the resigner wins)

## 2. Players and CPU

- 2–4 seats (`seats: { min: 2, max: 4 }`); 1–4 people in the room can play
- The "CPU" field in game select sets how many CPU join (platform feature; [../spec/module.md](../spec/module.md) 2.1, [../spec/flow.md](../spec/flow.md) 2.4). People + CPU = seats. Alone, at least 1 CPU
- Turn order (seats) is randomized at start (people and CPU may get any seat). Lines are drawn from seat 0 in order
- Player names are used as seat names (`usesNames`). Unnamed and CPU seats use the seat color name (`playerNames`): seat 0 "Orange", 1 "Blue", 2 "Pink", 3 "Green"

## 3. Data

- Start options: `{ size: "small" | "medium" | "large" }` (boxes across/down per size: `GRIDS` in `engine.ts`). Unknown values (e.g. numeric sizes from an older version) become medium
- State: board size (cols, rows), seat count, name per seat, drawer seat per line (-1 if undrawn), owner seat per box (-1 if untaken), next seat, last action (line drawn, drawer, boxes taken)
- Line numbering: horizontal lines first (row × cols + col), then vertical lines (horizontal count + row × (cols + 1) + col)
- Action: `{ type: "line", line }` only. The module rejects moves out of turn, already drawn lines and nonexistent lines
- No randomness (turn order comes from the seed when the platform assigns seats)

## 4. Screen

- Small chips of other players on top (in turn order starting after you; name and box count; the current player framed), the board in the middle, your area at the bottom ("Your turn" or "X's turn", box count, resign button). Chips and area are the shared `src/platform/ui/PlayerPanel.tsx`
- Navy dots on white paper. The board keeps its aspect ratio at the largest size fitting the remaining width and height. Undrawn lines are faint dotted lines; drawn lines use the drawer's seat color (shared `--seat0`–`--seat3`)
- Taken boxes are filled with the taker's seat color and show the first character of their name (recognizable by text, not just color)
- On your turn, a single tap on a line draws it (your area says "Tap the line to draw"). Near dots, both ends of each tap area are shortened slightly so vertical and horizontal tap areas don't overlap
- The last drawn line and boxes it took get a short animation

## 5. CPU

- CPU in `src/games/boxes/cpu.ts` (module `cpuAction`)
- 1. Draw a line that closes a box if any
- 2. Otherwise choose among lines that don't make a third side (don't hand a box to the next player)
- 3. Otherwise choose the line that lets the next player take the fewest boxes in a row
- Among equally good lines, choose by seed (made from the game seed and move count)
