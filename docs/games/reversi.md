# Reversi spec

Family Game Box's second game. Shared spec (rooms, connection, screen flow): [../spec.md](../spec.md).

- Module: `src/games/reversi/` (id: `reversi`)
- Test: `tests/reversi.test.ts`

## 1. Basic rules

- 8×8 board
- Initial setup: two black and two white stones diagonally in the center 4 cells (top-left and bottom-right white, top-right and bottom-left black)
- Black moves first. Who is black is chosen with "Your color" in game select (module `seatLabel`; no start options)
- On your turn place one stone on an empty cell that sandwiches opponent stones vertically, horizontally or diagonally with your own. All sandwiched stones flip to your color (in every direction sandwiched at once)
- Cells that sandwich nothing can't be played (the module rejects them)
- A player with no legal cell passes automatically and the opponent moves again. A pass is not an action; it's recorded in the state as a result of placing a stone
- The game ends when neither can place (including a full board). More stones wins; equal is a draw
- Resigning is handled by the platform

## 2. Naming (required)

- The game is called "Reversi". "Othello" is a trademark and is not used
- Board and stones look original (green board, round black and white stones)

## 3. Data

- State: board (each cell seat 0 / seat 1 / empty), turn, end result (winner and stone counts), last move (placed cell and flipped stones), seat that just passed
- Action: `{ type: "place", to: [row, col] }` only
- Color names (`playerNames`): seat 0 "Black", seat 1 "White"
- The word "team" is not used on screen or in the spec (it's just 1-vs-1 stone colors)

## 4. Screen

- Green cells with a navy rim. The board has the same orientation for black and white (the setup is point-symmetric and it makes talking about positions easier)
- Opponent's area above the board, yours below: stone, color name (Black/White), stone count, with the side to move highlighted. Resign button only in your own area
- On your turn, legal cells are bright green with a dot; other cells can't be tapped
- The last placed cell has a yellow frame; flipped stones animate flipping
- On a pass, the passing side's area shows "No place to put a stone, so pass"
- The end reason shows stone counts (e.g. "Black 34 vs White 30")

## 5. Playing alone (CPU)

- With 1 person in the room, the CPU takes the other color (module `seats: 2` and `cpuAction`; CPU in `src/games/reversi/cpu.ts`)
- Your color is chosen with "Your color" in game select, as with 2 people
- CPU strength: chosen in game select (weak / normal / strong; `LIMITS` in `cpu.ts`). Strong is the strongest reasonable for a simple game, capped at 40,000 positions searched per move (an instant to under 1s per move on a phone). Normal searches at most 3 plies (4,000 positions). Weak looks only 1 ply ahead and plays a random move 35% of the time. The cap is a position count, not time, so the same position gives the same move regardless of device speed
- CPU thinking: the shared search (`src/platform/search.ts`; iterative-deepening alpha-beta up to the cap). About 6–7 plies in the midgame; in the endgame (about 11 or fewer empty cells) it searches to the end and picks the move with the biggest stone difference
- Evaluation: per-cell values (corners high, cells next to corners low — no longer low once that corner is taken) and mobility
- For speed, the CPU searches on a lightweight board (an array of 64 numbers). Tests confirm its rules match the engine
- Among equally good moves, it chooses by seed (made from the game seed and move count)

## Screen

- Opponent's chip above the board, your area below it (stone counts; the dots are the stone colors; "置けないのでパス" as a note when passing). The board isn't rotated. The result appears from your area
