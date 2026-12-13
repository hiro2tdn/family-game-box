# Board/territory games spec

Spec for the 2–4 player "board/territory" category (Dots and Boxes, Paint Territory and Four in a Row have their own specs; Dots and Boxes and Four in a Row are in the "Classic" category). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All are turn-based. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. Turn order is randomized at the start.
The screen is the shared `GameFrame` (others' chips above the board, your area and resign button below it).

<a id="nim"></a>
## Candy Piles (`nim`)

- There are "players + 2" candy piles (4–10 each; seeded)
- On your turn take 1–3 from one pile. Taking a pile's last candy earns a star
- Ends when all piles are gone. Most stars wins
- Screen: piles are candy stacked vertically. Up to the top 3 light up; tapping takes down to that one (counting from the top)
- Data: state is count per pile, stars, turn, last move. Action `{ type: "take", pile, n }`
- Auto-player (tests only): takes the last one if it can. Avoids leaving 1–3 so the next player can take the last

<a id="mancala"></a>
## Seed Ring (`mancala`)

- Each seat has "4 pits + a store" in sequence, forming a ring of everyone's (4 seeds per pit at the start)
- Sown seeds flow to later seats' pits, so earlier seats start with seeds in their store (2 players: 2, 0; 3: 5, 3, 0; 4: 7, 7, 2, 0)
- On your turn pick one of your pits, take all its seeds and sow one per pit from the next. Your own store gets seeds; others' stores are skipped
- If the last seed lands in your store, go again
- If the last seed makes another player's pit 2 or 3, capture it into your store. If the pit before it (also another player's) is 2 or 3, capture it too, and so on
- Ends when the current player's pits are all empty, or after 160 moves. Seeds left in pits go to their owner's store. Most seeds in store wins
- Screen: one row per seat (name, 4 pits, store). Seeds go from upper rows to lower, and from the bottom row back to the top. The last sown pit and the ending pit are marked
- Auto-player (tests only): the move adding the most to its store (go-again moves rated slightly higher)

Grid boards use the shared `GridBoard` (`src/platform/ui/GridBoard.tsx`; square cells fitting the remaining width and height).

<a id="snake"></a>
## Snake Territory (`snake`)

- 9×11 board. Everyone's snake starts near a corner facing inward
- Everyone simultaneously picks a direction (up, right, down, left; not backward) (`getActors`; players who are out don't pick). Once all have picked, all move one cell together. Cells passed become permanent walls
- Leaving the board, entering anyone's trail, entering the same cell, or heads swapping is out
- Ends when 1 or fewer remain, or after 99 steps. Ranked by steps moved without going out (the last survivor tops)
- Auto-player (tests only): the direction leaving the most room to move. Avoids cells next to other snakes' heads

<a id="surround"></a>
## Surround (`surround`)

- 7×7 board. The current player places a stone on an empty cell, or passes
- After placing, an adjacent group of another player's stones (orthogonally connected) with no empty neighbors is captured
- You can't place where your own group would have no empty neighbors (allowed if it captures and creates space)
- Ends after 14 turns each (passes count), when everyone passes in a row, or when the board fills. Most stones on board + captured wins
- Auto-player (tests only): moves that capture many stones, increase its liberties, or press others' endangered groups. Avoids moves leaving a single liberty

<a id="mines"></a>
## Ghost Hunt (`mines`)

- 8×10 board with 13 hidden ghosts (seeded)
- The current player opens one cell. Numbers show ghosts among the 8 neighbors. 0 opens connected zeros and their bordering numbers automatically
- Score: the number on the cell you opened (a 0 cell is 1 point). Cells opened automatically around a 0 score for nobody (so opening a big empty area is not a big lead; reading cells next to ghosts scores more). Opening a ghost is −5 (the ghost stays visible)
- Ends when all non-ghost cells are open. Most points wins. Cells a player opened are tinted with their color; automatically opened cells are plain
- Auto-player (tests only): opens a cell proven safe by the numbers if any (preferring ones touching more known ghosts); otherwise random, avoiding proven ghosts

<a id="neighbors"></a>
## Neighbor Capture (`neighbors`)

- 6×7 board. Cells hold numbers 1–9 (small numbers more common; seeded)
- One seeded cell is the start (value 0, shown with the red frame). The current player takes an empty cell adjacent (orthogonally) to the cell the previous player took (the first player: adjacent to the start). If all neighbors are taken, anywhere. The start cell itself can be taken later (0 points)
- Highest total of taken numbers wins. To offset the first player's advantage, later players start with points (2 players: 0, 3; 3: 0, 2, 3; 4: 0, 2, 4, 4)
- Auto-player (tests only): the cell maximizing "taken number − 0.8 × the largest number the next player can take"

<a id="halma"></a>
## Hop Moving (`halma`)

- 8×8 board. Everyone has 6 pieces in their corner's 6 cells (a 3-2-1 triangle). The destination is the opposite corner (seat 0 ⇔ 1, 2 ⇔ 3)
- The current player moves one piece one step to an adjacent (incl. diagonal) empty cell, or jumps over an adjacent piece to the empty cell beyond (jumps may chain)
- First to fill their destination with all 6 wins. If not over after 45 turns each, ranked by pieces in the destination
- Screen: selecting a piece shows dots on reachable cells
- Auto-player (tests only): the move advancing most toward the destination corner (avoids moving pieces already in it)

<a id="stacks"></a>
## Stack Capture (`stacks`)

- 6×6 board. The middle 4×4 starts with one piece per cell: a 2×2 pattern turned 90° per quadrant, with the seat shifted by one each turn, so every seat has the same shape (2 players: seats 0+2 and 1+3 merged; 3 players: the 4th seat's cells are empty)
- A stack belongs to whoever's piece is on top. On your turn lift the top k pieces (1 ≤ k ≤ height) of one of your stacks and move them exactly k cells straight (vertical/horizontal) onto that cell (empty or a stack). Or instead place one reserve piece on any cell
- Stacks hold up to 3. Pieces pushed out at the bottom are taken: other players' pieces count as taken, your own go to your reserve
- Players who can't move (no stack on top and no reserve) are skipped
- Ends after 12 turns each, or when only one player can move. Score: pieces you hold (all pieces in stacks you top + reserve). Most wins. This is a points game on purpose: careful play rarely wipes anyone out, so the end is a fixed count, and the lead changes with almost every move
- Balance: checked with a 2-ply CPU. 2–3 players come out even. With 4, later seats win a little more often (about 27% vs 19%); giving early seats a reserve piece over-corrects (the first seat then wins 35%), so there is no head start
- Screen: selecting a stack lights the cells it can reach, each labelled with how many pieces it lifts. "Place a reserve piece" switches to placing (fixed-width button)
- Auto-player (tests only): the move that raises its own count and lowers others' most, preferring captures

<a id="gems"></a>
## Gem Dash (`gems`)

- Everyone picks at once (`roundsRules`). 7×7 board; everyone starts together on the center cell
- 16 gems (1, 1, 2, 3 points, four of each): 4 are placed in the top-left 3×4 block (seeded, not next to the center) and copied by rotating 90° around the center, so every direction is the same. Moving at the same time from the same cell means turn order gives no advantage
- Each round everyone picks one of up to 5 cells: stay, or one step vertically/horizontally (tap a highlighted cell; your pick is outlined in red until everyone has picked)
- After moving, a gem cell with exactly one player on it is theirs (its points). If 2 or more are on the same gem cell, nobody gets it ("bumped") and the gem stays
- Ends when no gems remain or after 16 rounds. Most points wins
- Gems are original SVG (color by points); pieces are seat-color circles (several on one cell are shown side by side)
- Auto-player (tests only): moves toward the gem with the best "points ÷ (distance + 1)". Partly avoids gem cells another player could also reach this round

<a id="battleship"></a>
## Battleship (`battleship`)

- Each player's sea (6×6) has 3 ships (3, 2, 2 cells). At the start everyone places their own ships at once, hidden from the others (`getActors`; no overlap, inside the sea). Shooting starts when everyone has placed
- Placing screen: a random layout to start from. Pick a ship (button, or tap one of its cells) and tap a cell to move it there (pushed back inside the sea if it would stick out; refused if it would overlap). "Turn" switches vertical/horizontal, "Random" lays all out again, "Done" sends it. Others' chips show "Placing" / "Placed"
- The current player picks a target (someone with ships left) and a cell. A hit goes again. A player whose ships all sink is out
- Last player with ships wins. Ranked by remaining cells, then hits
- Screen: the opponent's sea on top (buttons to switch target), your own sea small at the bottom (your ships and where you've been shot)
- Auto-player (tests only): places ships randomly. Shoots next to a hit but unsunk ship (along the line when 2 are hit). Otherwise checkerboard cells of the sea of the player with the most remaining

<a id="walls"></a>
## Wall Race (`walls`)

- 7×7 board. Everyone starts at the middle of an edge; the opposite edge is the goal
- The current player moves one step (vertical/horizontal; may jump an adjacent piece) or places a wall on an empty cell (up to 4 each; with 2 players 8 for the first player and 9 for the second, to offset moving first). Walls that cut off anyone's path to their goal aren't allowed. "Wait" only when you can neither move nor place a wall
- First to reach their goal edge wins. If not over after 40 turns each, fewest steps left wins
- Auto-player (tests only): advances if it's closest. If someone is closer (or within 2 steps), places the wall that forces that player the longest detour

<a id="quarto"></a>
## Attribute Line-up (`quarto`)

- 16 pieces, every combination of "color (red/blue)", "height (tall/short)", "shape (round/square)", "hole (yes/no)". 4×4 board
- On your turn place the piece the previous player chose for you on an empty cell, then choose a piece from the rest for the next player (the first player only chooses). The 16 pieces to choose from stay in fixed places (used pieces leave an empty space)
- A line of 4 (vertical, horizontal, diagonal) sharing any one attribute wins for whoever placed it (regardless of who placed the others). Full board is a draw
- Auto-player (tests only): completes a line if it can. When choosing, gives a piece the next player can't complete with

<a id="ice"></a>
## Ice Breaking (`ice`)

- Penguins start in corners of 6×7 ice. 2–4 tiles are broken from the start (seeded)
- On your turn step to one of the 8 surrounding (incl. diagonal) ice tiles, then break one unoccupied tile
- If you can't move on your turn, you lose (drop out). The last one remaining wins
- Auto-player (tests only): moves where it has the most moves afterward. Breaks the tile that most reduces others' moves

<a id="artillery"></a>
## Snowball Fight (`artillery`)

- Everyone stands on a wide hill (seeded). On your turn choose direction (left/right), angle (20, 35, 50, 65°) and power (1–6) and throw a snowball
- Wind changes each turn (seeded; 0–8 left or right). The snowball's path is computed deterministically, the same on every screen
- Landing near someone (within 5 horizontally and vertically) costs them one heart (yourself included). 3 hearts; at 0 you're out and your turns are skipped
- The last one remaining wins. If it ends after 10 rounds, most hearts wins
- Auto-player (tests only): simulates throws and picks one landing near the nearest other player; sometimes power is off by 1

<a id="vector"></a>
## Momentum Race (`vector`)

- A course on graph paper (portrait; start at the bottom, goal at the top; avoid islands). Cars try to move the same amount as the previous turn (momentum)
- On your turn change momentum by up to 1 vertically and horizontally, choosing the destination among 9 points
- If the path leaves the course, you stop (stay put, momentum 0). Cars don't block each other (cars on the same point are drawn slightly apart). Whether a path leaves the course is checked the same way on the left and right (rounded from the course's center), so both sides are equally fast
- Reaching the goal row wins. When someone reaches it, the round still continues to the last seat (so moving first is no advantage). If several reach it in that round, the faster one (momentum) wins; equal speed is a shared win. If it ends after 30 rounds, closest to the goal wins
- Auto-player (tests only): looks 2 moves ahead for moves approaching the goal without crashing

<a id="domino"></a>
## Blockade (`domino`)

- On a 5×6 grid (2–3 cells blocked from the start; seeded), players take turns placing a tile covering 2 adjacent cells
- If you can't place a tile on your turn, you lose; the last player to place wins
- On screen, choose the first cell, then the adjacent second cell
- Auto-player (tests only): picks a move leaving the next player no placement if any. Avoids moves leaving 1–2 spots

<a id="chain"></a>
## Chain Reaction (`chain`)

- 5×7 grid. On your turn place one orb on an empty cell or a cell of your color
- When a cell's orbs reach its neighbor count (corner 2, edge 3, middle 4), it explodes, sending one orb to each neighbor and turning them your color. Full neighbors explode in turn (chain). Stops once every cell is your color
- A player with no cells left after having placed at least once is out (turns skipped). The last one remaining wins. If it ends at 120 moves, most cells wins
- Auto-player (tests only): the placement leaving it the most cells. Avoids cells next to another player's cell one orb from exploding

<a id="corners"></a>
## Corner Link (`corners`)

- Players take turns placing 9 blocks each (shapes of 1–4 cells) on an 8×8 board. Blocks may be rotated and flipped
- The first block must cover your corner (bottom left, top right, top left, bottom right). Later blocks must touch your own blocks at a corner (not along an edge with your own; touching others' is fine)
- Players who can't place are skipped. Ends when nobody can place; most cells covered wins
- On screen, choose a block, "Rotate" to change orientation, and tap a cell twice to place (the first tap previews; invalid spots are red)
- Auto-player (tests only): its largest block, as close to the center as possible

<a id="garden"></a>
## Garden Building (`garden`)

- From a bag of tiles (14 each of 4 flower colors and 8 ponds; seeded shuffle), 4 are laid out in the middle. On your turn take one and place it on an empty cell of your garden (3×4). The bag refills the taken one
- Orthogonally connected groups of same-colored flowers score 2 for 2, 4 for 3, 7 for 4, 10 for 5 (+3 per additional). A pond scores 2 per adjacent flower color
- Ends when gardens are full. Most points wins. Others' gardens are shown small
- Auto-player (tests only): the tile and spot that raise its score most

<a id="thief"></a>
## Catch the Thief (`thief`)

- 3–4 seats. At the start one player (seeded) becomes the thief; the others are police and win or lose together
- A 7×7 town with 9 buildings (can't be entered). Police start at the bottom, the thief near the top
- Only the thief's own screen shows where the thief is. Everyone sees it at the start and after the thief's 3rd, 6th, 9th and 12th moves (a faded mark shows the last place seen)
- Order: thief, then the police in seat order. Everyone moves 1 cell vertically or horizontally. The thief must move and can't enter a police cell (stays only when it can't move). Police may stay ("Stay")
- Police screens light up the cells where the thief could be (worked out from the last sighting and the moves since)
- A police officer entering the thief's cell catches it: the police win. The thief wins after 14 moves (2 police) or 10 moves (3 police)
- Auto-player (tests only): thief moves away from the nearest police (prefers cells with more ways out); police move toward the cells where the thief could be, keeping a little apart
