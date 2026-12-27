# Speed/action games spec

Spec for 2–4 player speed and action games (in game select: "Quick Tap & Action"; see [README.md](README.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games (challenge style etc.): [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All games here use the "everyone takes a challenge at once" style (`challengeRules`): everyone tackles the same task (seeded) on their own screen,
ranked by the total over a fixed number of rounds. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests.

<a id="takenoko"></a>
## Takenoko Nyokki (`takenoko`)

- After the chant "たけのこたけのこ ニョッキッキ！" (1.8 s), everyone may press "ニョッキ！" once, any time. Presses count up in order: 1 nyokki, 2 nyokki…
- Two presses within 0.4 s of each other (neighbors in time order) both lose; whoever is left as the only one not pressed is "last" and loses too (the round ends as soon as all but one have pressed). Not pressing within 10 s also counts as last. Each loss counts 1
- Times are measured on each phone from the start signal (`{ type: "nyokki", ms }`), so network delay doesn't matter. 5 rounds with 2 players, otherwise 6. Fewest losses wins
- Screen: one field per player where a bamboo shoot (original SVG) pops up with its number; the round's result is shown for 2.6 s before the next chant

<a id="stopwatch"></a>
## Exactly 10 Seconds (`stopwatch`)

- After starting, the clock runs and after 3 seconds the digits become "??.??". Press "Stop" when you think exactly 10 seconds have passed
- The difference from 10 seconds (2 decimals) is the score; lowest total over 3 rounds wins. Not pressing by 20 seconds stops there
- After each round everyone's stopped time is shown side by side, on a scale from early to late around 10 seconds
- While playing, a small table above the clock shows everyone's results of the past rounds and the totals (`history: true`)
- Auto-player (tests only): off by about 0–0.7 seconds

<a id="mole"></a>
## Whack-a-Mole (`mole`)

- First-come race (race kit, `docs/spec/module.md`): 15 times something pops out of the 3×3 holes, the same on every screen (seeded): a mole alone, a mole and a cat (about 45%), or a cat alone (about 15%). The first to whack the mole gets 1 point; whacking a cat loses 1 point. When only a cat shows, not whacking is right
- Each pop shows for 1.5 seconds

<a id="rensa"></a>
## Chain Drop (`rensa`)

- A falling-drop matching battle (original drops: rounded squares; 7 columns × 10 rows). Everyone plays on their own board at the same time; the others' boards are shown small at the top
- Single drops (4 colors, each with its own white mark) fall one at a time from the middle column. "◀" / "▶" move, "▼" drops at once (no rotating). Arrow keys work on a computer. A faint mark shows where the drop will land. Drops fall one row every 0.6s, a little faster with each drop (down to 0.25s). Only the column each drop lands in is part of the history (the falling is shown on each screen)
- 3 or more of the same color connected vertically/horizontally pop; floating drops fall and may pop again (a chain). Points = popped count × 10 × chain number; points ÷ 30 junk drops (gray, with an ×) are sent to every other player still in. Junk you were sent is cancelled first by what you send
- Junk never pops by itself; it disappears when a drop next to it pops. Junk waiting for you (shown on the right as "じゃま") falls after your next drop that pops nothing, at most one row (7) at a time, in seeded columns
- When the spawn cell (top of the middle column) is filled, that player is out. The last player left wins; the rest are ranked by the order they went out. After 60 drops, each of your drops also adds 1 junk to your own board, so the game always ends (and it stops after 200 drops each, ranking those left by free cells)
- Color order is seeded, the same for everyone (the first 4 drops use only 3 colors). Each phone gets only its own next colors (the current drop and the 3 shown), not the whole order

<a id="daruma"></a>
## Red Light, Green Light (`daruma`)

- Category "Quick Tap & Action" (早押し・アクション). Everyone acts at once (`getActors`: all), 2–4 players. One player is the "it" (oni); the it changes every round (round k: seat k), everyone is it once
- Runners hold "Go" (押して進む): while held the screen sends small steps (every 0.15 s, at most 5 per step; 100 to reach the it)
- The it presses "Daruma-san-ga-koronda!" any time (at least 1.2 s after facing away): the it starts turning ("ころんだ！", 0.6 s grace for network delay), then looks ("見てる！"). A step that arrives while the it looks means that runner moved: caught, back to the start, and the it gets 1 point (once per runner per look). The it faces away again after 3 s
- The first runner to reach the it gets 3 points and the round ends. Highest total after everyone was it wins
- Auto-player (tests only): the it sometimes turns; runners step when not seen

<a id="isutori"></a>
## Musical Chairs (`isutori`)

- 3–4 players around a ring of chairs, one fewer chair than players still in. While the "music" plays (seeded 3–8 s, the same for everyone) the players circle and the chairs can't be taken
- When it stops, tap a chair within 3 s (`{ type: "sit", chair, ms }`, ms measured on each phone from the stop). Once everyone still in has answered, they sit in time order: a chair already taken, or no tap, means out. Which chair the others tapped is not sent to the phones until everyone has answered
- Last one left wins; the others rank by the round they went out. The seating is shown for 2.8 s before the next round

<a id="tataite"></a>
## Hit, Cover, Rock-Paper-Scissors (`tataite`)

- Bouts of two: everyone against everyone once (2 players: 5 bouts). The others watch
- Both pick rock, scissors or paper. A draw repeats. Then the winner must press "たたく" (hit, toy hammer) and the loser "かぶる" (cover, helmet), as fast as possible (times measured on each phone from the reveal, 2.5 s limit)
- The winner scores 1 if they hit before the loser covers (or the loser didn't cover). Covering first is "safe": back to rock-paper-scissors. The loser pressing "hit" is a foul: 1 point to the winner. After 6 tries without a point the bout is a draw. Most points wins

<a id="karuta"></a>
## Picture Karuta (`karuta`)

- Everyone fights over the same field of cards (not a challenge: one shared game state; `rules.ts` with `defineRules`, screen `Board.tsx`). 12 picture cards are laid out (3 columns × 4 rows, seeded). 10 of them are read in a seeded order; 2 are never read
- Each read shows a name at the top ("dog" etc.). Tap that picture's card. The fastest correct tap takes the card. A wrong card is "お手つき": no card this read. Most cards after 10 reads wins
- Fairness: each phone measures its own time from showing the name to the tap (ms) and sends it with the tap (`{ type: "tap", card, ms }`). The read is decided when everyone has sent a tap or a pass, by the smallest time among correct taps (a tie is broken by the seed). Network delay only delays the decision, not the winner
- A phone sends a pass when 8 seconds pass, or as soon as someone else's correct tap has a smaller time than its own elapsed time (it can no longer win), so a read ends right after it is taken. Others' taps (card and time) are hidden until the read is decided; the phone only gets `best`, the time of the fastest correct tap so far
- Nobody correct: the card leaves the field ("流れ"). Taken cards disappear (the space stays). After each read everyone sees for 1.6 s who took it, the time and who made お手つき; the taken card shows in the taker's color. The game starts with the shared 3, 2, 1
- Pictures are the shared small pictures (`src/platform/ui/Pictures.tsx`)
- Auto-player (tests only): mostly correct taps of 0.6–3 seconds, sometimes a wrong card or a pass
- Hidden from the phones while the game runs (`view`): the cards still to be read (the order up to the current read is sent)

<a id="pancake"></a>
## Pancake Tower (`pancake`)

- Everyone takes a challenge at once (`challengeGame`, with a round lineup `Shot`), 2–4 players, 2 rounds (replaced the turn-based Stacking Tower). Each round 30 pancakes fall from the top one after another (position, width 26–40 and speed seeded, the same for everyone; later ones come faster, closer together and thinner)
- Tilt the phone left and right to move the plate (width 44 of 100): the plate's position follows the tilt (level: center; 25° to either side: the edge), smoothed a little. Tilt input: `useTilt` (`src/platform/sensor.ts`); without a sensor, dragging on the field counts as tilting (0.2° per px). iPhone asks permission when "Ready" is pressed (`prepare: askSensor`). The plate is drawn held in two hands (arms reaching up from the bottom edge, thumbs on the rim). The stack moves with the plate. When a pancake reaches the top of the stack it lands if its center is over the top pancake (or the plate), at the offset where it lands; otherwise it falls off
- Balance: every level must hold the center of mass of everything above it (width = weight). If a level doesn't, everything from that level up topples off toward the leaning side
- A pancake falling off or a topple is one miss. The round ends after 3 misses or when all 30 have fallen; the pancakes left on the plate are the score. Highest total wins
- When the stack gets high the view scrolls up so the top stays in the middle; marks every 10 pancakes show the height. The others' current counts are shown live above the field (`useGhosts`). The lineup shows each player's stack
- The motion runs only on each screen; only the score (and the stack picture) is sent. Auto-player (tests only): a random score of 6–25

<a id="kingyo"></a>
## Goldfish Scooping (`kingyo`)

- Everyone scoops from the same pond at the same time. 14 goldfish (10 red, 3 black, 1 fast gold) swim on seeded paths; the movement follows each screen's own clock from the start
- Tapping near a goldfish scoops it: the first scoop in the history takes it (red 1 point, black 3, gold 5) and it disappears from every screen. Each paper scoop tears after 10 uses (misses, and goldfish already taken by someone else, count too)
- Ends after 40 seconds (each screen then sends "stop"), when every scoop has torn, or when no goldfish are left. Most points wins

<a id="curling"></a>
## Curling (`curling`)

- Turn-based (`turnRules`), 2–4 players (replaced the solo Bowling). Top view of a sheet; the house (rings of radius 30, 20, 10, 4) is at the far end, the hog line (red) before it. On screen the sheet is on the left; the message, the upright power gauge and the button are in a column on its right
- On your turn tap to stop a swinging arrow (direction), then tap to stop a moving gauge (power), and the stone slides. Stones slow down evenly and stop; they hit each other (equal mass, slightly less bouncy) and can knock others out. Stones over the side or back edge, and stones that stop before the hog line, are removed
- The motion is a fixed-step simulation using only + − × ÷ and square root (no trig), so every screen gets the same result; positions are rounded to 0.01 after each throw. Everyone's screen replays the last throw's motion
- An end is over when everyone has thrown (2 players: 3 stones each; 3–4 players: 2 each). The player with the stone closest to the center scores one point for each of their stones closer than every other player's closest (stones in the house only). The first thrower changes every end
- 2 ends with 2 players, otherwise as many ends as players. Highest total wins. Others see the aiming arrow and gauge live (`useGhosts`)
- Auto-player (tests only): tries a grid of throws and picks the best, with error by strength

<a id="juice"></a>
## Juice Pour (`juice`)

- The "surface tension" game. 2–4 players pour at the same time, each into their own empty cup (the same cup for everyone: rim = 200 mL). The cup shape is seeded from 5 (`src/games/juice/shapes.ts`: tumbler, flared glass, mug, round stemmed glass, narrowing glass); the level is drawn from the shape's width profile, so the juice rises at different speeds, but every shape holds 200 mL to the rim
- The pitcher stands on the left or the right of the cup (seeded, the same for everyone; on the right the whole picture is mirrored). Hold the phone level and lower the side away from the pitcher, toward the cup, to pour (nothing below 6°, full at 30°: 200 mL per second, so a full-power pour fills the cup in about 1 s). The pitcher is bigger than the cup and pours straight down into it. Then press "Done" (おしまい): the flow lags 0.12 s behind the tilt, so juice already flowing keeps pouring in until it stops. After 10 s "Done" is pressed for you. Starts with the shared 3, 2, 1
- Over the rim the juice bulges up in a dome instead of spilling: a flat top with rounded shoulders that reach slightly past the rim on both sides (up to 1.4 px per mL over). How far it holds is hidden (seeded, 204–215 mL, the same for everyone); near the limit the dome trembles. Going over spills, and that player loses
- Only the final amount is part of the history (`{ type: "done", amount }`). Whoever poured the most without spilling wins; spilled cups rank last ("あふれた")
- Screen: the others' cups small at the top (the same picture, live while they pour via `useGhosts`: level, flow, pitcher tilt, spilled; their amount once everyone is done), your own cup and pitcher big in the middle. Each person's juice is their seat color, and the pitcher carries a matching drink mark (orange: orange juice, blue: soda, pink: strawberry milk, green: melon soda, purple: grape, teal: mint soda, red: apple, brown: cocoa), found by reading which `--color<n>` the seat uses. Tilt input: `useTilt` (`src/platform/sensor.ts`); without a sensor, dragging on your cup toward the cup's side counts as tilting. iPhone asks permission when "Ready" is pressed (`prepare: askSensor`)

<a id="hata"></a>
## Flag Up, Flag Down (`hata`)

- Category "Quick Tap & Action" (早押し・アクション). Slap race (race kit), 2–4 players, 14 calls, 3 seconds each. A call appears: "赤上げて", "白下げて", a "don't" call ("赤上げないで") or a trick call ("白下げないで、赤上げて"; only the second part counts)
- Four buttons with flag pictures: red up, white up, red down, white down. The first correct press gets 1 point; a wrong press loses 1. For a "don't" call alone the right answer is not pressing
- Auto-player (tests only): right 80% of the time

<a id="tower"></a>
## Tower Battle (`tower`, タワーバトル)

- Real-time tower defense battle for 2–4 players. Everyone defends their own field (7 × 7 cells, one winding road from the top edge to the castle) and sends enemies to everyone else's. The last player left wins; the rest are ranked by how long they lasted. About 6–8 minutes
- The road is one of 3 maps, picked by the seed, the same for everyone and all of the same length. Nothing else is random
- **Time**: the game's clock is `tick` in the state (10 a second). The server has no timer: every action carries the phone's time (`at`), and the rules first move the whole game on to that time (`advance`, at most 3 s per action; time never goes back; a late action happens now). When nobody does anything the phones send `{ type: "tick", at }` about once a second (the first seat still in; the next seats only step in a little later if it doesn't arrive). `advance` depends only on the state, so each phone shows the time in between by the same calculation (`useTowerClock.ts`) and corrects itself when the server's state arrives; it never runs more than 2.8 s ahead, so the game pauses when the connection does
- **Coins**: start with 200. Income (starts at 25) comes in every 5 s; beating an enemy gives a few coins
- **Towers** (tap an empty cell beside the road, then choose): bow 弓 50 (fast), cannon 大砲 90 (hits a small area), ice 氷 70 (slows a small area), lightning 雷 130 (strong, long range). They aim at the enemy nearest the castle (ice prefers one not yet slowed). Tap a tower to make it stronger (twice; damage ×2.2, then ×4.6 of the first) or sell it (70% of the coins back)
- **Sending** (the 4 buttons under the field; enemies go to every other player still in, and raise your income for good): 2 slimes スライム 25 (+1), 4 bees ハチ 45 (+2, fast), turtle カメ 70 (+3, tough), golem ゴーレム 260 (+11, very tough, costs 6 hearts). Each kind has a short wait before it can be sent again; at most 40 enemies wait at one entrance. With 3 or 4 players sent enemies have 62% / 46% of the health, because they come from more people. A dot in the sender's color marks sent enemies
- **Waves**: the same enemies come to everyone every 15 s, tougher each time, and much tougher after 5 minutes. An enemy reaching the castle takes hearts (1, 1, 2, 6); at 0 of 20 you are out. After 8 minutes the game ends and those left are ranked by hearts
- Balance (checked with automatic players spending different shares on sending): only defending loses to mixing both, and spending most coins on sending loses early. Keep it so when changing the numbers
- Screen: hearts, coins, income and time left at the top left, the others' small fields beside it (tap one to watch it large, again to go back), your field in the middle, 4 buttons at the bottom (sending; building when a cell is chosen; stronger / sell / close when a tower is chosen). A second tap on the same spot within 0.35 s of closing the building buttons doesn't send enemies (other buttons work at once). Starts with 3, 2, 1
- Auto-player (tests only): spends about a third on sending, the rest on towers near many road cells
