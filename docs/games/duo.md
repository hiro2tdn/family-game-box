# 2-player games spec

Spec for 2-player games. Dog & Cat Shogi, Stack-Over Tic-Tac-Toe, Ultimate Tic-Tac-Toe and Who Is It? are in the category "2-player"; the traditional ones are in "Classic" (定番: Hasami Shogi, Checkers, Chess, Gomoku, Gunjin Shogi and Reversi) or "World Games" (世界の遊び: Nine Men's Morris, Dou Shou Qi, Hex, Wolf and Sheep, Nim and Kalah). Rules of the ones with their own spec (rules: [inuneko.md](inuneko.md), [reversi.md](reversi.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts` (two CPUs play each to the end).

- Shared settings: `duoRules()` in `src/platform/kit/duo.ts`: 1–2 people in the room, 2 seats (alone, you play against the CPU; its strength is chosen in game select: weak / normal / strong). Names are used as seat names; which seat you get (who moves first) is randomized at the start
- Seat colors are the colors chosen by each seat's person ([../spec/flow.md](../spec/flow.md) 2.4). Pieces and stones use seat colors
- Games whose board has an orientation (Hasami Shogi, Checkers, Dou Shou Qi, Chess) rotate the board 180° for seat 1 so your own pieces are nearest (bottom)
- The screen is the shared `GameFrame` (opponent's chip above the board, your area below it). Pieces are moved by "select, then tap the destination". Reachable cells show a dot; the last move has a red frame
- CPU uses `levelSearch` (`searchBest`: minimax with alpha-beta; searches a few plies and picks the move with the highest state score, ties by seed), with plies per strength written below as weak / normal / strong. Weak also plays a random move 35% of the time (`slips`). Gomoku and Gunjin Shogi use their own one-move heuristics (below). Number Guess Battle picks among numbers consistent with the answers so far; Who Is It? asks the question that splits its candidates most evenly
- Games that can drag on without a result end at a move limit (decided by score at that point; equal is a draw)

<a id="kabuse"></a>
## Stack-Over Tic-Tac-Toe (`kabuse`)

- 3×3 board. Each player has 2 each of large, medium and small pieces (in hand)
- On your turn, place a piece from hand or move one of your topmost pieces on the board to another cell. Any piece can cover a smaller piece (either player's). It can't go on a same-size or larger piece
- Three in a row (vertical, horizontal, diagonal) with your piece on top wins. If moving a piece reveals the opponent's line underneath, the opponent wins (if your own line forms at the same time, you win)
- Draw if undecided after 60 moves or if the opponent can't move
- Screen: pieces in hand on each player's own side (the opponent's above the board, yours below it; remaining count per size). The side to move has its hand area filled with its seat color; the waiting side is dimmed. Then your area (turn guide and resign); no chips on top (`hideChips`). Cells with covered pieces show the stack count small
- CPU: 1 / 3 / 4 plies. Counts potential lines and large pieces in hand

<a id="hasami"></a>
## Hasami Shogi (`hasami`)

- 9×9 board. 9 pieces each on the nearest row
- On your turn move one piece any distance straight vertically or horizontally (no jumping over pieces)
- After moving, opponent pieces (any number in a line) sandwiched vertically or horizontally between yours are captured. An opponent piece in a corner is captured by blocking its 2 neighbors. Moving into a gap between opponent pieces doesn't get you captured
- First to capture 5 wins. Also win if the opponent can't move. Undecided after 200 moves: more captures wins (equal is a draw)
- CPU: 1 / 2 / 3 plies. Looks at the capture difference

<a id="checkers"></a>
## Checkers (`checkers`)

- Only the dark squares of an 8×8 board. 12 pieces each on the nearest 3 rows
- Pieces move one step diagonally forward. Jump over a diagonally adjacent opponent piece to the empty square beyond to capture. Capturing is mandatory (trying to move when a capture exists shows "You must capture when you can")
- If the same piece can capture again, it continues (the turn doesn't pass; other pieces can't move)
- A piece reaching the far row becomes a king (★) (becoming a king ends the turn). A king moves and captures one step diagonally, forward or backward (the usual checkers rules)
- Capture all opponent pieces or leave them unable to move to win. Draw by the 40-move rule: 40 moves each (80 in all) with no capture and no move of an uncrowned piece
- CPU: 1 / 4 / 6 plies. Looks at piece count and advancement

<a id="mill"></a>
## Nine Men's Morris (`mill`)

- Nine Men's Morris. 24 points on three nested squares joined by lines. 9 pieces each (in hand)
- While you have pieces in hand, place one per turn on an empty point. Then move your piece along a line to an adjacent empty point. With only 3 pieces left you may fly to any empty point
- Three of your pieces on a line (16 lines) lets you remove one opponent piece (same turn; pieces in a mill can be removed only if no others can)
- Reduce the opponent (including pieces in hand) to 2 pieces or leave them unable to move to win. Undecided after 200 moves: more pieces wins
- CPU: 1 / 2 / 3 plies. Looks at piece count and lines one piece from complete

<a id="jungle"></a>
## Dou Shou Qi (`jungle`)

- Dou Shou Qi. 7×9 board. 8 animals (strength: rat 1, cat 2, dog 3, wolf 4, leopard 5, tiger 6, lion 7, elephant 8). Pieces show strength and name
- Two rivers in the middle (3×2 cells each). The center of your near edge is your den (★); the 3 cells around it are traps
- Animals move one cell vertically or horizontally. Moving onto an opponent captures it, only if equal or weaker. The rat can capture the elephant; the elephant can't capture the rat
- Only the rat can enter rivers. No captures between in-river and out-of-river. Lion and tiger can jump straight across a river (not if a rat is in the river along the way)
- An opponent in your trap can be captured by any strength. You can't enter your own den
- Entering the opponent's den wins. Also win if the opponent can't move. Undecided after 200 moves: higher total strength of remaining animals wins
- CPU: 1 / 3 / 4 plies. Looks at remaining animals and closeness to the opponent's den

<a id="hex"></a>
## Hex (`hex`)

- Hex. Hexagonal cells in a 7×7 rhombus (displayed upright)
- On your turn place one stone on an empty cell
- Swap rule (the usual way to offset the first player's advantage): right after the first stone, the second player may press "Swap" (入れかえる) instead of placing. The first stone becomes theirs, moved to its mirror cell across the long diagonal (so it serves their edges the same way), and the first player moves next. The button keeps its space when hidden
- Seat 0 owns the top-right and bottom-left edges, seat 1 the top-left and bottom-right (edge lines in seat colors). Connecting your two edges with adjacent stones wins. No draws. The connecting stones change color
- Chips and your area show how many more stones are needed to connect (opponent stones count as impassable)
- CPU: 1 / 2 / 3 plies, maximizing "opponent's stones needed − own stones needed"

<a id="chess"></a>
## Chess (`chess`)

- 8×8 board. King, queen, rook, bishop, knight, pawn in the standard setup. Original piece pictures (seat colors). Seat 0 (board bottom) moves first
- Standard moves, including castling (king and rook unmoved, squares between empty, king not in check and not passing through attacked squares) and en passant. A pawn reaching the far rank becomes a queen, rook, bishop or knight of the player's choice (the 4 choices appear stacked in that file from the far rank; tapping any other square cancels)
- Moves leaving your king attacked are illegal (trying shows "You can't move: your king would be attacked"). In check, the king's square turns red and "Check!" appears
- Checkmate wins. Draws: stalemate (no legal move while not in check), insufficient material (kings alone, a king with one bishop or knight, or only bishops all on one square color), the 50-move rule (50 moves each with no pawn move and no capture) and threefold repetition (the same position with the same side to move, castling rights and en passant square for the 3rd time)
- Chips and your area show remaining material. Reachable squares show a dot; capturable opponent pieces a round frame
- CPU: 1 / 3 / 4 plies. Looks at material, center control and pawn advancement (when promoting it considers only queen and knight)

<a id="wolf"></a>
## Wolf and Sheep (`wolf`)

- Only the dark squares of an 8×8 board. Seat 0 is the sheep (4, bottom row), seat 1 the wolf (1, top row). Which you get is random. The wolf moves first
- Sheep move one step diagonally forward (up) only; the wolf one step diagonally in any direction. No capturing or jumping. Sheep and wolf are original pictures (on seat-color circles)
- The wolf wins by reaching the bottom row. The sheep win if the wolf can't move on its turn. The wolf wins if the sheep can't move on their turn (being stuck during the other side's turn doesn't count: that side's move may open a way)
- The board isn't rotated (sheep at the bottom). The wolf player just taps the destination without selecting
- CPU: sheep 2 / 6 / 7 plies, wolf 2 / 5 / 6. Looks at how close the wolf is to the bottom and its number of moves

<a id="ultimate"></a>
## Ultimate Tic-Tac-Toe (`ultimate`)

- A big 3×3 board with a small 3×3 tic-tac-toe in each cell. Seat 0 is ○, seat 1 is × (seat colors)
- Three in a row in a small board takes that cell (a big ○ or × overlays it). A full small board without a line belongs to nobody
- The position you play within a small board decides the small board the next player must play in (highlighted). If it's already decided, they may play anywhere undecided
- The very first move of the game can't be in the center small board (to offset the first player's advantage)
- Three in a row on the big board wins. If all are decided without a line, more cells wins (equal is a draw)
- CPU: 1 / 2–3 / 4–5 plies (fewer when the next move may go anywhere). Looks at potential lines on big and small boards; avoids moves that let the opponent play anywhere

<a id="whoisit"></a>
## Who Is It? (`whoisit`)

- A guess-who style deduction game. 20 animal characters (original pictures): 5 animals (dog, cat, rabbit, bear, pig; 4 each) × shirt color (red, blue, yellow, green) × item (hat, glasses, ribbon, none). Which 20 and their order are seeded; no two look the same
- First both players simultaneously choose their own character (hidden; the opponent's chip shows "Choosing" / "Chosen")
- Then, from seat 0, take turns. Either ask one question about the opponent's character (one of the 12: each animal, each shirt color, each item) — the answer (yes/no) is worked out automatically and characters that don't match are greyed out on the asker's screen — or pick a remaining character and "This one!"
- A wrong guess loses at once. If seat 0 guesses right, seat 1 gets one last turn: guessing right too is a draw, anything else and seat 0 wins
- Screen: your character (small picture + description) on top, the last question and answer, the 5×4 characters (greyed out when ruled out; tap one to select it for a guess), the 12 question buttons (asked ones disabled with ○ / ✕), and "This one!". Chips show how many candidates each player has left
- Result details show both characters
- CPU: chooses at random; asks the question that splits its remaining candidates most evenly (normal with a little randomness, strong always the best split, weak any question that splits at all); guesses when one is left, when the opponent has already guessed right, or when two are left and the opponent has two or fewer (strong also gambles with three left when the opponent has one)
- Hidden from the phones while the game runs (`view`): the opponent's chosen character (only whether they have chosen)

<a id="nim"></a>
## Nim (`nim`)

- Nim. 4 piles of 1–7 candies (seeded). Half of the games start from a position where the first player can force a win, half from one where the second can (nim-sum ≠ 0 / = 0), so neither seat is favored
- On your turn pick one pile and take any number (1 or more) from it. Taking the very last candy wins
- Screen: piles are candy stacked vertically; tapping a candy takes from the top down to it
- Data: state is count per pile, turn, winner, last move. Action `{ type: "take", pile, n }`
- CPU: plays the winning move (making the nim-sum 0) with probability 25% / 60% / 100%; otherwise takes 1–2 from some pile

<a id="mancala"></a>
## Kalah (`mancala`)

- Kalah (6 pits per side, 4 seeds each, a store at each end)
- On your turn pick one of your pits, take all its seeds and sow one per pit counterclockwise, including your own store and skipping the opponent's store
- If the last seed lands in your store, go again. If it lands in an empty pit of your own and the opposite pit has seeds, both go to your store
- Ends when either side's pits are all empty; the remaining seeds go to the store of their side's owner. More seeds in store wins (equal is a draw)
- Screen: your pits are the bottom row (left to right) with your store at the right end; the opponent's pits are the top row (right to left) with their store at the left end. The last sown pit and the ending pit are marked
- Data: `cells` (seat × 7: 6 pits then the store), turn, last move. Action `{ type: "sow", pit }`
- CPU: 1 / 3 / 6 plies, maximizing own store − opponent's store

<a id="gomoku"></a>
## Gomoku (`gomoku`)

- 五目並べ on a 15×15 board (the usual size). Stones go inside the cells
- Take turns placing one stone on an empty cell. Five or more in a row (vertical, horizontal, diagonal) wins; a full board is a draw. No forbidden moves (the first player has the usual advantage; who goes first is random)
- CPU: scores each empty cell within 2 cells of a stone by the lines it makes for itself and blocks for the opponent (weak: blocks less and plays randomly 35 % of the time; normal blocks most; strong fully)

<a id="gunjin"></a>
## Gunjin Shogi (`gunjin`)

- 軍人将棋, with the game as referee. 6×8 board, each side's camp is its 4 rows; the HQ (司令部) is 2 cells used as one (the right cell is blocked) in the middle of the back row
- 23 pieces each: 大将, 中将, 少将, 大佐, 中佐, 少佐, 大尉×2, 中尉×2, 少尉×2, 飛行機×2, タンク×2, 騎兵, 工兵×2, スパイ, 地雷×2, 軍旗. Only your own pieces are shown (all are revealed at the end)
- Setup: pieces start in a seeded arrangement (軍旗 in the back 2 rows); tapping two of your pieces swaps them. When both press "Done arranging" (並べ終わった) the game starts
- A river runs between the two camps. It can be crossed only at the 2 gates (突入口, bridges on the 2nd and 5th columns); the 飛行機 flies over it anywhere
- Moves: 1 cell orthogonally. タンク and 騎兵 up to 2 forward; 工兵 any distance in a straight line (not jumping); 飛行機 any distance vertically, flying over pieces. 地雷 and 軍旗 never move
- Moving onto an opponent piece is a battle (the common battle table): 大将 > 中将 > 少将 > 大佐 > 中佐 > 少佐 > 大尉 > 中尉 > 少尉 > 騎兵 > 工兵 > スパイ. 飛行機 loses only to the generals (大将, 中将, 少将). タンク loses to the generals, 飛行機 and 工兵 and beats everything else. Equal pieces both go. スパイ beats 大将 only when attacking. 地雷 beats any attacker except 飛行機 and 工兵. 軍旗 fights with the strength of the friendly piece right behind it (none: it loses). The message says only win / lose / both, naming your own piece
- Win by moving 大将–少佐 into the enemy HQ, or when the opponent has no movable piece. 300 moves: draw
- CPU: weak moves randomly 35 % of the time; normal heads for the enemy HQ and attacks with mid pieces; strong also knows the battle outcome before attacking (it peeks)
- Hidden from the phones while the game runs (`view`): the kind of the opponent's pieces, and of the opponent's piece in a battle (the referee tells only who won)

<a id="goodbad"></a>
## Good Kid, Bad Kid (`goodbad`, いい子わるい子)

- 6×6 board. Each side has 4 "good" and 4 "bad" pieces that look the same to the opponent; each player sees only their own. They start in the middle 4 columns of the 2 back rows, arranged by the seed
- On your turn move one piece one cell up, down, left or right. Moving onto an opponent's piece takes it; taken pieces are shown with what they were
- Win by taking all 4 of the opponent's good pieces, by having all 4 of your bad pieces taken, or by moving a good piece off the board from one of the opponent's two back corners (a good piece on such a corner can use its move to go off; the "いい子を外へ出す" button)
- After 200 moves without a result, more good pieces taken wins (equal is a draw)
- Screen: the board faces you (seat 1 sees it turned 180°); your pieces show a halo (good) or horns (bad), the opponent's show a plain face until the game ends. Corners you can leave from are green, the opponent's are red. Taken pieces in a row above (taken by the opponent) and below (taken by you)
- Data: `board` (seat and good/bad per cell), `taken` per seat, turn, last move. Action `{ type: "move", from, to }` (`to = -1` leaves the board)
- CPU: does not look at the opponent's hidden pieces (it only knows how many of each are left). Leaves when it can, takes a piece standing on its own exit corner, moves good pieces toward the exits and keeps them away from the opponent, sends bad pieces toward the opponent; more random when weaker

<a id="backgammon"></a>
## Backgammon (`backgammon`, バックギャモン, "World Games")

- Standard backgammon without the doubling cube: 15 checkers each in the usual start (seat 0 moves from point 24 to 1, seat 1 the other way). The first player is the one with the higher die in an opening roll (re-rolled while equal), and that roll is their first move
- Each turn's two dice come from the seed and the turn number; doubles give 4 moves. Checkers can't land on a point with 2+ opponent checkers; landing on a single opponent checker sends it to the bar, and a checker on the bar must enter in the opponent's home first
- Once all your checkers are home you bear off: an exact die, or a higher die from your farthest point. You must use as many dice as possible (if only one can be used, the higher one). A turn with no legal move is skipped automatically (shown as a message)
- First to bear off all 15 wins; the result names a gammon (the loser bore off none) or backgammon (and still has a checker on the bar or in the winner's home)
- Screen: one SVG board that faces you (your home is bottom right), the bar in the middle, your borne-off checkers at the right edge. Tap a point (or the bar) with a checker that can move, then a highlighted point or the goal. The rolled dice are shown below, used ones faded
- Action `{ type: "move", from, die }` (`from = 24` is the bar). Data: `points` (+ seat 0, − seat 1), `bar`, `off`, `dice`, `turnNo`
- CPU: tries every move sequence for the roll and scores the result by pip count, opponent checkers on the bar, made points and exposed single checkers; more random when weaker

<a id="koikoi"></a>
## Koi-Koi (`koikoi`, 花札こいこい, "Classic")

- Hanafuda, 48 cards (12 months × 4: lights, animals "タネ", ribbons, plain "カス"). Each round deals 8 to each hand and 8 face up to the field; the rest is the draw pile. The dealer starts and the dealer alternates each round. 4 rounds; the higher total wins
- On your turn play a hand card: if a field card has the same month, take both (if two match, you choose which; if three match, take all four); otherwise it stays on the field. Then the top draw card is turned and handled the same way (with two matches the more valuable card is taken)
- Combinations (役): 五光 10, 四光 8, 雨四光 7, 三光 5 (without the rain man), 花見で一杯 5, 月見で一杯 5, 猪鹿蝶 5, 赤短 5, 青短 5, タネ 5 cards 1 / 短冊 5 cards 1 / カス 10 cards 1 (+1 per extra card)
- When your points rise (a new or bigger combination), choose "あがり" (stop: score your points, the round ends) or "こいこい" (go on; you are asked again only when your points rise further). Stopping after the opponent called koi-koi doubles the points. If both hands run out with no stop, the round scores 0. Calling koi-koi with an empty hand counts as stopping
- Between rounds both players press "次へ" (shared `ready`, like `onecard`)
- Cards are original SVG (`art.tsx`): month number top left, a simple plant for each month, and a mark for the kind (a "光" disc, a ribbon in red/red with writing/blue, a tag plate "タネ" or 盃・猪・鹿・蝶)
- Screen: the opponent's taken cards as counts and current combinations, the last move (played and turned card as small cards), the field (fixed 2-row area, scrolls if it ever overflows), your taken cards, your hand (8 fixed slots). Picking a hand card highlights its matches on the field; with two matches tap the one to take, otherwise "出す". Two fixed button slots ("出す" / "あがり"・"こいこい" / "次へ")
- CPU: picks the play that raises its points most, then the most valuable capture; deciding, it calls koi-koi only with few points, several cards left and a weak opponent (the weak CPU often plays a random card and decides at random)
