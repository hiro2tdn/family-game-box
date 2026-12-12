# Dog & Cat Shogi spec

Family Game Box's first game. Shared spec (rooms, connection, screen flow): [../spec.md](../spec.md).

- Module: `src/games/inuneko/` (id: `inuneko`)
- Test: `tests/inuneko.test.ts`

## 1. Basic rules

- 3×4 board (3 columns × 4 rows)
- Each player starts with 4 pieces. Setup: on your first row from the left, diagonal piece, king, straight piece; the pup in front of the king (center of row 2) (mirrored for the opponent)
- On your turn, move one of your pieces or drop a piece in hand onto an empty cell
- Moving onto an opponent's piece captures it into your hand
- Captured pieces are dropped unpromoted. They may be dropped on the opponent's first row and don't promote (even if they can't move)
- A pup moving into the opponent's first row always promotes to a grown piece (also when capturing)
- Two ways to win
  - Capture the opponent's king (catch)
  - Move your king to the opponent's first row and not have it captured on the opponent's next turn (try)
- Before the game (game select), choose who moves first: dog first / cat first / random. Default random
- If the same position (piece placement, pieces in hand and turn all identical) occurs 3 times, it's a draw (screen: "The same position appeared 3 times")
- No illegal-move rules: two pups in one column are allowed, the king may move into capture (and loses if captured), etc.

## 2. Piece definitions (data-driven)

Pieces aren't hard-coded; they're defined in a config file (JSON) and the engine only reads the definitions.
Adding or changing pieces must take only editing the config file.

Definition file: `src/games/inuneko/pieces.json`. Fields:
- id (identifier, the role: king / diagonal / straight / pup / grown)
- looks (per-team look, in [dog, cat] order: name (display name) and icon (picture name; a key of `PIECE_ART` in `src/games/inuneko/art.ts`))
- isKing (whether it's the king; target of catch and try)
- moves (list of movable directions relative to the piece's facing: N/NE/E/SE/S/SW/W/NW; N is forward)
- promotesTo (id of the promoted piece, or null)

Team names are also in the file (teams). The theme is "dogs vs cats". Seat 0 is the dog team, seat 1 the cat team; pieces of the same role are drawn as different dog and cat breeds. Who is on which team and who moves first are chosen in game select.
A captured piece changes to the capturing team's look when it goes into hand (its role is unchanged).

| Role (id) | Moves | Dog | Cat |
|---|---|---|---|
| King (king) | 1 step in all 8 directions | Mugio (apricot Maltipoo; our dog) | Maine Coon |
| Diagonal (diagonal) | 1 step in the 4 diagonals | Poodle | Siamese |
| Straight (straight) | 1 step in the 4 orthogonals | Dachshund | Bombay |
| Pup (pup) | 1 step forward; becomes grown on the opponent's first row | Shiba puppy | Munchkin |
| Grown (grown) | 1 step in 6 directions (not diagonally back) | Shiba Inu | Ragdoll |

Piece display:
- Rounded squares. Opponent pieces are shown upside down (the text direction shows whose piece it is)
- Rim color shows the team (dog amber, cat blue)
- Movable directions are shown as outward triangles on the rim (drawn from `moves`)
- Shows the breed picture and name. All pictures are original (Mugio, Shiba puppy, Munchkin are the family characters in `src/characters/`; others in `src/games/inuneko/art/`). Grown pieces have their name in vermilion
- On-screen side names are "Dog"/"Cat", not "first/second" (module playerNames)
- Movable cells show a gray dot (also on cells with an opponent's piece)
- The selected piece's cell turns yellow and the piece gets a yellow ring (piece size unchanged)

Board and screen:
- Tatami cells (all the same color) with a navy rim
- Shown with your own team nearest. Opponent pieces and pieces in hand are drawn upside down. Turn and resign appear in each side's hand area

## 3. Playing alone (CPU)

- With 1 person in the room, the CPU takes the other team (module `seats: 2` and `cpuAction`; CPU in `src/games/inuneko/cpu.ts`)
- Your team and the first player are chosen in game select, as with 2 people
- CPU strength: chosen in game select (weak / normal / strong; `LIMITS` in `cpu.ts`). Strong is the strongest reasonable for a simple game, capped at 40,000 positions searched per move (an instant to under 1s per move on a phone). Normal searches at most 3 plies (4,000 positions). Weak looks only 1 ply ahead and plays a random move 35% of the time. The cap is a position count, not time, so the same position gives the same move regardless of device speed
- CPU thinking: the shared search (`src/platform/search.ts`; iterative-deepening alpha-beta up to the cap). Positions already searched are remembered (transposition table), and if a capture exchange is in progress at the search horizon it keeps searching until quiet (quiescence search). Reaches about 6–10 plies
- When a win or loss is proven, it picks the fastest win (or, if losing, the longest delay). Threefold-repetition draws are included in the search
- Evaluation: value of pieces on board and in hand, king advancement, and number of reachable cells. Piece values: straight 50, diagonal 30, grown 40, pup 10 (pieces in hand 80% of that)
- For speed, the CPU searches on a lightweight board (an array of numbers). Tests confirm its rules match the engine
- Among equally good moves, it chooses by seed (made from the game seed and move count)

## Screen

- Pieces in hand are shown on each player's own side: the opponent's above the board (pieces facing them), yours right below the board (tap to drop). The side to move has its pieces-in-hand area filled with its team color; the waiting side is dimmed. Under that, your area (`PlayerInfo`: turn guide and resign). No chips on top (the opponent's hand area is their info). The result appears in the same frame
