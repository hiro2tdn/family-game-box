# Board/territory games spec

Spec for 2–4 player board games (Dots and Boxes and Four in a Row have their own specs; each game's category in game select is in [README.md](README.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All are turn-based. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. Turn order is randomized at the start.
The screen is the shared `GameFrame` (others' chips above the board, your area and resign button below it).

Grid boards use the shared `GridBoard` (`src/platform/ui/GridBoard.tsx`; square cells fitting the remaining width and height).

<a id="mines"></a>
## Ghost Hunt (`mines`)

- 8×10 board with 13 hidden ghosts (seeded)
- The current player opens one cell. Numbers show ghosts among the 8 neighbors. 0 opens connected zeros and their bordering numbers automatically
- Score: the number on the cell you opened (a 0 cell is 1 point). Cells opened automatically around a 0 score for nobody (so opening a big empty area is not a big lead; reading cells next to ghosts scores more). Opening a ghost is −5 (the ghost stays visible)
- Ends when all non-ghost cells are open. Most points wins. Cells a player opened are tinted with their color; automatically opened cells are plain
- Auto-player (tests only): opens a cell proven safe by the numbers if any (preferring ones touching more known ghosts); otherwise random, avoiding proven ghosts
- Hidden from the phones while the game runs (`view`): ghosts and numbers of unopened cells. The numbers are kept in the state (`nums`), so the board shows them without the ghosts

<a id="halma"></a>
## Hop Moving (`halma`)

- 8×8 board. Everyone has 6 pieces in their corner's 6 cells (a 3-2-1 triangle). The destination is the opposite corner (seat 0 ⇔ 1, 2 ⇔ 3)
- The current player moves one piece one step to an adjacent (incl. diagonal) empty cell, or jumps over an adjacent piece to the empty cell beyond (jumps may chain)
- First to fill their destination with all 6 wins. If not over after 45 turns each, ranked by pieces in the destination
- Screen: the board is turned 180° for the seats whose corner is at the top (`startsFar`), so everyone's own pieces start at the near side. Selecting a piece shows dots on reachable cells. The score next to each name is the number of pieces already in the goal corner (unit 個ゴール)
- Auto-player (tests only): the move advancing most toward the destination corner (avoids moving pieces already in it)

<a id="battleship"></a>
## Ship Hunt (`battleship`)

- Each player's sea (6×6) has 3 ships (3, 2, 2 cells). At the start everyone places their own ships at once, hidden from the others (`getActors`; no overlap, inside the sea). Shooting starts when everyone has placed
- Placing screen: a random layout to start from. Pick a ship (button, or tap one of its cells) and tap a cell to move it there (pushed back inside the sea if it would stick out; refused if it would overlap). "Turn" switches vertical/horizontal, "Random" lays all out again, "Done" sends it. Others' chips show "Placing" / "Placed"
- The current player picks a target (someone with ships left) and a cell. A hit goes again. A player whose ships all sink is out
- Last player with ships wins. Ranked by remaining cells, then hits
- Screen: the opponent's sea on top (buttons to switch target), your own sea small at the bottom (your ships and where you've been shot)
- Auto-player (tests only): places ships randomly. Shoots next to a hit but unsunk ship (along the line when 2 are hit). Otherwise checkerboard cells of the sea of the player with the most remaining
- Hidden from the phones while the game runs (`view`): the unshot cells of others' seas (sent as -1, like water). Cells left and sunk ships are counted from the shot cells only, so they read the same from a view

<a id="artillery"></a>
## Snowball Fight (`artillery`)

- Everyone stands on a wide hill (seeded). On your turn choose direction (left/right), angle (20, 35, 50, 65°) and power (1–6) and throw a snowball
- Wind changes each turn (seeded; 0–8 left or right). The snowball's path is computed deterministically, the same on every screen
- Landing near someone (within 5 horizontally and vertically) costs them one heart (yourself included). 3 hearts; at 0 you're out and your turns are skipped
- The last one remaining wins. If it ends after 10 rounds, most hearts wins
- Screen (played with the phone sideways, `landscape`): the hill on the left, the direction, angle, power and throw buttons on the right
- Auto-player (tests only): simulates throws and picks one landing near the nearest other player; sometimes power is off by 1

<a id="thief"></a>
## Catch the Thief (`thief`)

- 3–4 seats. At the start one player (seeded) becomes the thief; the others are police and win or lose together
- A 7×7 town with 9 buildings (can't be entered). Police start at the bottom, the thief near the top
- Only the thief's own screen shows where the thief is. Everyone sees it at the start and after the thief's 3rd, 6th, 9th and 12th moves (a faded mark shows the last place seen)
- Order: thief, then the police in seat order. Everyone moves 1 cell vertically or horizontally. The thief must move and can't enter a police cell (stays only when it can't move). Police may stay ("Stay")
- Police screens light up the cells where the thief could be (worked out from the last sighting and the moves since)
- A police officer entering the thief's cell catches it: the police win. The thief wins after 14 moves (2 police) or 10 moves (3 police)
- Auto-player (tests only): thief moves away from the nearest police (prefers cells with more ways out); police move toward the cells where the thief could be, keeping a little apart
- Hidden from the police phones while the game runs (`view`): the thief's place and the thief's last move (the last place seen is in `seen`)
- Screen: the board on top; under it one row with the goal and turns left (left) and "止まる" (stay, right)

<a id="blocks"></a>
## Block Territory (`blocks`)

- Turn-based, 2–4 players. Board 12×12 (2 players), 13×13 (3) or 14×14 (4); each seat owns one corner (2 players: opposite corners). Everyone has the same 12 pieces (sizes 1, 2, 3, 3, 4, 4, 4, 4, 4, 5, 5, 5)
- On your turn place one piece (rotated or flipped as you like). The first must cover your corner cell; later ones must touch one of your own pieces at a corner and never along an edge (touching other players' pieces is fine)
- A player who can't place any piece is out (skipped automatically). When everyone is out, most cells covered wins
- Screen: the board (turned 180° for the seats whose corner is at the top, `startsFar`, so your own corner is always at the near side; the pictures of your pieces are turned too), then "回す" (rotate), "裏返す" (flip), "置く" (place), then your 12 pieces (used ones hidden). Pick a piece, tap a cell (the preview is yellow when it fits, red when not), adjust, then "置く"
- Action `{ type: "place", piece, o, at }` (orientation 0–7, `at` = the cell under the piece's middle cell)
- Auto-player (tests only): prefers big pieces placed toward the middle
