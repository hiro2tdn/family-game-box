# 2-player games spec

Spec for 2-player games. Each game's category in game select is in [README.md](README.md). Rules of the ones with their own spec (rules: [inuneko.md](inuneko.md), [reversi.md](reversi.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts` (two CPUs play each to the end).

- Shared settings: `duoRules()` in `src/platform/kit/duo.ts`: 1–2 people in the room, 2 seats (alone, you play against the CPU; its strength is chosen in game select: weak / normal / strong). Names are used as seat names; which seat you get (who moves first) is randomized at the start
- Seat colors are the colors chosen by each seat's person ([../spec/flow.md](../spec/flow.md) 2.4). Pieces and stones use seat colors
- Games whose board has an orientation (Hasami Shogi, Checkers, Chess) rotate the board 180° for seat 1 so your own pieces are nearest (bottom)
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
- Chips and your area show the number captured (unit 個取った)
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

<a id="hex"></a>
## Hex (`hex`)

- Hex. Hexagonal cells in a 7×7 rhombus (displayed upright, using the full height; the goal text and "Swap" sit in the empty left corners)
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
- Chips and your area show remaining material (points: queen 9, rook 5, bishop 3, knight 3, pawn 1; explained in How to play). Reachable squares show a dot; capturable opponent pieces a round frame
- CPU: 1 / 3 / 4 plies. Looks at material, center control and pawn advancement (when promoting it considers only queen and knight)

<a id="whoisit"></a>
## Who Is It? (`whoisit`)

- A guess-who style deduction game. 20 animal characters (original pictures): 4 animals (dog, cat, rabbit, bear; 5 each) × 4 shirt colors (red, blue, yellow, green) × 4 items (hat, glasses, ribbon, scarf; everyone has one). Which 20 and their order are seeded; no two look the same
- First both players simultaneously choose their own character (hidden; the room server keeps the first pick until both have picked, `secretChoices`)
- Then both play at the same time, round by round (no turns, so neither seat has an advantage). Each round each player either asks one question about the opponent's character (one of the 12: 4 animals, 4 shirt colors, 4 items, one row of buttons each; a question can be asked only once) or picks a remaining character and "This one!". Picks are hidden until both have picked (`secretChoices`; actions carry the `round`)
- When both have picked: answers (yes/no) are worked out automatically and characters that don't match are greyed out on the asker's screen. A right guess wins. A wrong guess doesn't lose: that character just drops out of the guesser's candidates (`missed`), so it only costs the round. Both right in the same round is a draw
- Screen (no chips on top, `hideChips`): on top, side by side, your own character (picture + description) and the opponent's deduction — a small 5×4 map of the characters still left from the opponent's point of view (your character marked), "N left", and a tag "Thinking" / "Picked". Below, last round's question and answer for both players (two lines, always reserved), the 5×4 characters (greyed out when ruled out; tap one to select it for a guess), the 12 question buttons (asked ones disabled with ○ / ✕; the one you picked this round highlighted), and "This one!"
- Result details show both characters
- CPU: chooses at random; asks a question not yet asked that splits its remaining candidates most evenly (normal with a little randomness, strong always the best split, weak any question that splits at all); guesses when one or two are left, when the opponent is down to one (normal and strong), and strong also gambles with three left when the opponent has two or fewer
- Hidden from the phones while the game runs (`view`): the opponent's chosen character and this round's pick (only whether they have chosen)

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

<a id="bamboo"></a>
## Bamboo Mahjong (`bamboo`, バンブー麻雀)

- 2-player mahjong with only the 36 bamboo tiles (1–9, 4 of each), so every win is a full flush (清一色). 13 tiles each, 10 left in the wall: each player draws at most 5 times per round
- On your turn you draw a tile, then discard one or win by ツモ. When the opponent's discard completes your hand you choose ロン or 見送る (pass). No calls (ポン・チー・カン), no dora, no riichi sticks, no payment for テンパイ in a drawn round
- Winning shapes: 4 melds + a pair, or 七対子 (7 different pairs)
- リーチ: discard a tile that leaves you テンパイ, with at least 2 tiles left in the wall. After it you can only discard the tile you drew
- フリテン: no ロン while one of your waits is among your own discards, or after passing on a winning tile (until your next discard; for the rest of the round if in リーチ). ツモ is still allowed
- Scoring (`hand.ts`; the best way to split the hand is used): 清一色 6, plus リーチ 1 / ダブルリーチ 2 (on your first discard), 一発, ツモ, 海底 / 河底, タンヤオ, 平和, 一盃口 1 each, 一気通貫, 対々和, 三暗刻, 七対子 2 each, 二盃口, 純全帯么九 3 each. 役満: 天和 / 地和 (ツモ on the first draw), 九蓮宝燈, 緑一色 (only 2, 3, 4, 6, 8), 四暗刻; several at once still count as one
- Points: 6–7 翻 12000, 8–10 16000, 11–12 24000, 13+ or 役満 32000; ×1.5 for the dealer. The loser pays all of it, for ロン and ツモ alike
- 100000 points each at the start. 6 rounds, the dealer (who draws first) changes every round. More points wins; the game ends early when someone has 0 or less
- Start option `hints` (待ちのヒント, on at first, the same for both players): on, tiles whose discard leaves you テンパイ have a yellow dot and a line shows the waits (and フリテン). Off, neither is shown. The ロン and ツモ buttons light up only when you can win in both cases
- Screen (played with the phone sideways, `landscape`): the opponent's hand face down, the discards in two rows (the opponent's at the far side, yours at the near side; a リーチ tile lies sideways, the latest discard has a yellow frame), リーチ / 捨てる / ツモ (見送る / ロン when you can ロン) on the right, and your hand in one row at the bottom with the drawn tile last. Tap a tile to pick it, tap it again or press 捨てる to discard. After each round the winning hand and its 役 (or both hands, if drawn, the opponent's on top) cover the board until both players press "次の局へ". Scores are shown with the last 3 digits small
- Data: `wall`, `hands`, `drawn`, `discards`, `riichi`, `missed`, `phase` (`discard` / `ron` / `end`), `end`, `points`. Actions `discard` (`tile`, `riichi`), `tsumo`, `ron`, `pass`, `next`
- Hidden from the phones while the game runs (`view`): the seed, the wall, the opponent's hand and drawn tile, that the opponent passed, and that the opponent is deciding on a ロン (it looks as if they drew a tile). Hands are shown at the end of a round
- CPU: always wins when it can. Discards for the widest wait, or the best chance of one, counting only the tiles it can see. Weak discards at random 35% of the time and calls リーチ half the time; normal discards at random 15% of the time; strong never does, also weighs the points of each wait, avoids フリテン and plays safe tiles against リーチ when not テンパイ

<a id="village"></a>
## Village Raid (`village`, 村攻めバトル)

- Each player builds a village, then both attack each other's at the same time. Whoever breaks more wins. One round, about 4–5 minutes. Replaced the 2–4 player tower defense game Tower Battle (`tower`) in 2026-12 at the user's request
- **1. Build** (150 s, `phase: "build"`): an 8 × 8 cell village. Everyone gets the same pieces (`count` in `ITEMS`) and only decides where they go; there is no cost. The opponent can't see it (`view`). It starts filled in at random, so just pressing "完成" (Done) is fine; "おまかせ" (auto) makes another random one each time, and everything can be changed afterwards. Drag a placed defense or the castle to move it (it swaps with whatever is there); a tap without moving replaces a defense with the chosen piece. Starting anywhere else, drag a finger to place the chosen piece in a row. "完成" needs all defenses placed (walls may be left over)
- "保存した村" (saved villages): the last finished village (kept automatically) and up to 5 favorites, chosen by picture; erasing takes two taps. Kept only on that phone (`saved.ts`, localStorage), because the village must stay hidden and the server keeps nothing per person. If the numbers of pieces grow later, a saved village opens without them and the player places the missing ones

| Piece | Number | What it does |
|---|---|---|
| Castle 城 | 1 | 40% of the score |
| Cannon 大砲 | 2 | Heavy shots with a small blast (0.9 cells), good against golems; ground only |
| Bow tower 弓やぐら | 2 | Ground and air; weak against golems (armor) |
| Mortar 迫撃砲 | 2 | Long range, hits a wide area (1.7 cells), and each shot is stronger the more units it hits (+10 for each one after the first, `crowd`): the answer to a bunch kept alive by heals; ground only, can't hit anything close to it |
| Anti-air gun 対空砲 | 1 | Very strong, hits an area (1.3 cells), also stronger the more it hits (+5 each), air only |
| Wall 壁 | 25 | Has to be broken to pass. Units rather walk around than break one (`WALL_COST`: how many cells of detour), so a gap left on purpose leads them where you want |

  Rivers, rocks and forests were tried and taken out at the user's request (too many things to place)
- **2. Choose the attack** (60 s, `phase: "army"`): look at the opponent's village and choose freely within two separate limits: units up to cost 22 (`UNIT_ROOM`) and spells up to cost 8 (`SPELL_ROOM`). What does best against that village has its name in red (`goodUnits`: the 2 units that do best when each kind really fights alone, with 2 heals and 1 ice, once from each of the 4 sides (`trialArmy`), and the bomb when 3 or more defenses fit in 3 × 3 cells). The opponent's choice stays hidden until the battle

| Unit / spell | Cost | What it does |
|---|---|---|
| Swordsman 剣士 | 2 | Cheap, many; breaks walls 4 times as fast |
| Archer 弓使い | 3 | Shoots 2.4 cells, also over walls; frail |
| Golem ゴーレム | 7 | Very tough (every hit is 8 weaker); goes for defenses first; slow |
| Mole モグラ | 4 | Goes under walls and can't be hit while moving |
| Bat コウモリ | 4 | Flies over everything; goes for defenses first; only bow towers and anti-air guns can hit it |
| Bomb 爆弾 | 4 | Spell: one big hit on every defense and wall in 3 × 3 cells (not the castle). Punishes defenses packed together |
| Heal 回復 | 3 | Spell: heals the units inside 3 × 3 cells for 5 s. At most 2 fit: with 4 (cost 2), healing one bunch over and over was the clear best |
| Ice 氷 | 2 | Spell: stops the defenses inside 3 × 3 cells for 8 s |

- **3. Battle** (90 s, `phase: "battle"`): choose a unit and tap around the village to send it in from the nearest edge cell; it then walks to the nearest building it can reach and fights by itself. Spells are dropped on any cell inside the village and work 0.6 s later. A dashed frame shows where the chosen one can go. The small picture at the top right is your own village being attacked (tap to watch it large)
- Score: castle 40%, the other 60% split evenly between the defenses (castle 100% if there are none). Equal: if both broke everything, the faster one wins; otherwise more damage. Ends early when both sides are finished (everything broken, or no units and no usable bombs left)
- When the time of 1 or 2 runs out, the phone sends what is there (nothing picked: an automatic pick). Unfinished work is sent now and then (`done: false`), so it survives a reload
- **Time in the battle**: the game's clock is `tick` in the state (10 a second). The server has no timer: every action carries the phone's time (`at`), and the rules first move the battle on to that time (`advance`, at most 3 s per action; time never goes back; a late action happens now). When nobody does anything, the phones send `{ type: "tick", at }` about once a second (seat 0; seat 1 only steps in a little later if it doesn't arrive). `advance` depends only on the state, so each phone shows the time in between by the same calculation (`useBattleClock.ts`) and corrects itself when the server's state arrives; it never runs more than 2.8 s ahead, so the battle pauses when the connection does
- **No luck in the battle** (the user's request): the same village attacked with the same units and spells at the same places and times always ends the same. Only the auto buttons, the first village and the CPU's choices are random
- **Balance** (the user's requests: everything has a use, prices match the effect, and a good attack on a good village just about reaches 100% while a careless one doesn't). Measured with many thousands of automatic battles on villages improved step by step to defend well; measure again when changing numbers:
  - Of these good villages, 95% could be fully broken by an attack improved step by step; random armies broke 41% on average and everything in about 4% of attacks
  - What 1 more cost of each kind adds to an attack (before the later changes to heal, golem, mole and `crowd`): 1.2–1.7 points for the units, 1.5 for the bomb, 1.9 for heal and 1.1 for ice
  - What each piece takes off an attack: 15–20 points for each defense, 13 for 10 walls
  - Sending everyone in at one spot should not be the clear best. The same army broke 21% on average from one spot, 18% from two sides and 17% from all around (34%, 22% and 20% before most defenses hit an area)
  - Heal rewards bunching, which is natural (the user agrees); strong defenses against a bunch balance it (the user's request): `crowd` on the mortar and the anti-air gun, with a weaker shot against a single unit so that spreading out doesn't get harder. From one / two / four spots: 2 heals and 1 ice break 42% / 38% / 34% (48% / 38% / 32% before `crowd`), 2 bombs 31% / 35% / 35%. Swordsmen and archers got more health so that they stay useful. Heal costs 3 (at most 2 fit), because 4 of them were the clear best
  - The mole was the strongest unit when used without much thought, so its hits are weaker now. One kind alone from one spot, with spells: mole 41% (was 54%), bat 35%, golem 32%, archer 32%, swordsman 20% (31% from three spots)
  - The red names include the unit that really does best in 77% of villages and the worst in 12%. Measure this again too when changing numbers: a cost that lets one more unit fit can make the same name red every time
- **Tips** (`tips`: 守りのコツ / 攻めのコツ, at the user's request, because it was hard to see which layout is strong against what). Only things measured with automatic battles on random villages of each layout; average broken:
  - Defenses packed around the castle: 4–12% for each single unit kind (20–49% for the usual spread layout), but 64% with 2 bombs (46%). All at the rim: golem and mole up to 57%
  - Written as what to put in the middle first, not as tips for corners (the user's point: everyone wants the middle, and only what matters least ends up outside). Corners and the rim have no advantage except against bombs
  - One kind in the middle / at the rim, the rest anywhere, all attacks: mortar 26% / 39%, anti-air gun 30% / 34%, bow tower 30% / 34%, cannon 32% / 33%. Everything in the middle 15%; then only the mortars at the rim 31%, bow towers 24%, anti-air gun 22%, cannons 22%
  - Mortars at the rim: swordsman from three spots 40% (19% in the middle). Anti-air gun at the rim: bats 32% (23%). Bats sent from near the anti-air gun 18%, from the far side 35%
  - Walls around the castle / only along the outside / none: all attacks 36% / 42% / 47%; archers 26% / 29% / 37%; bats the same with or without
  - One spot / three spots: swordsman 20% / 38%, golem 38% / 49%, archer 32% / 24%, mole 47% / 41%, bat 31% / 22%
- Matchups are tested in `tests/village.test.ts`
- CPU: tries armies by actually fighting them against your village and takes the best of 1 / 4 / 14; its own village is the best of 1 / 3 / 8 automatic ones. It sends units in from one side, golems first, and drops spells where they do the most
- Screen: no chips on top (`hideChips`); the opponent's face, name and what they are doing are in the top row
